import { EvaluationAccumulator } from "./evaluation-accumulator";
import { TestKey, TestName } from "../types/rules";
import { QualWebRuleID, Assertion, TestResult, Verdict } from "../types/qualweb";

export type CustomRuleHandler = (assertion: Assertion, evaluation: EvaluationAccumulator) => void;

type ResultFilter = (result: TestResult) => boolean;
type CountedOutcome = "passed" | "failed" | "warning";

interface Step {
  test: TestKey;
  counter: TestName;
  match: ResultFilter;
  outcomes?: Verdict[];
  /** "matches" (default) does nothing without matches; an outcome name takes the number from the metadata */
  count?: "matches" | "presence" | CountedOutcome;
  evidence?: false;
}

const code = (...codes: string[]): ResultFilter => (r) => codes.includes(r.resultCode);
const verdict = (...verdicts: Verdict[]): ResultFilter => (r) => verdicts.includes(r.verdict);

function runStep(step: Step, assertion: Assertion, evaluation: EvaluationAccumulator): void {
  const { metadata, results = [] } = assertion;
  if (step.outcomes && !step.outcomes.includes(metadata.outcome)) return;

  const count = step.count ?? "matches";
  const matches = results.filter(step.match);
  if (count === "matches" && matches.length === 0) return;

  const evidence = step.evidence === false ? [] : matches;
  if (count === "presence") {
    evaluation.presence(step.test, step.counter, evidence);
  } else {
    evaluation.occurrence(step.test, step.counter, count === "matches" ? matches.length : metadata[count], evidence);
  }
}

const steps = (...list: Step[]): CustomRuleHandler => (assertion, evaluation) => {
  for (const step of list) runStep(step, assertion, evaluation);
};

const counting = (before: CustomRuleHandler, ...list: Step[]): CustomRuleHandler => (assertion, evaluation) => {
  before(assertion, evaluation);
  steps(...list)(assertion, evaluation);
};

export const CUSTOM_HANDLERS: Partial<Record<QualWebRuleID, CustomRuleHandler>> = {
  "QW-ACT-R1": steps(
    { test: "title_02", counter: "titleNo", match: code("F1"), outcomes: ["failed"], evidence: false },
    { test: "title_03", counter: "titleNull", match: code("F2"), outcomes: ["failed"] },
    { test: "title_06", counter: "titleOk", match: verdict("passed"), outcomes: ["passed"], count: "passed" },
  ),

  "QW-ACT-R4": steps(
    { test: "meta_01", counter: "metaRefresh", match: code("F1") },
    { test: "meta_02", counter: "metaRedir", match: code("F2") },
  ),

  "QW-ACT-R6": (assertion, evaluation) => {
    const { metadata, results = [] } = assertion;

    steps(
      { test: "inp_img_01a", counter: "inpImgAltYes", match: verdict("passed"), outcomes: ["passed"], count: "presence" },
      { test: "inp_img_01b", counter: "inpImgAltNo", match: verdict("failed"), outcomes: ["failed"], count: "failed" },
    )(assertion, evaluation);

    if (metadata.outcome === "failed") {
      evaluation.overrideCounter("inp_img_01b", results.filter((r) => r.verdict !== "inapplicable").length);
    }
  },

  "QW-ACT-R17": counting(
    ({ results = [] }, evaluation) => evaluation.countElements("img", results.length),
    { test: "img_01a", counter: "imgAlt", match: verdict("passed"), outcomes: ["passed"], count: "presence" },
    { test: "img_01b", counter: "imgAltNo", match: verdict("failed"), outcomes: ["failed"], count: "failed" },
    { test: "img_02", counter: "imgAltNull", match: code("P1") },
  ),

  "QW-WCAG-T1": steps(
    { test: "area_01b", counter: "areaAltNo", match: verdict("failed"), outcomes: ["failed"], count: "failed" },
    { test: "area_01a", counter: "areaAltYes", match: verdict("passed", "warning"), outcomes: ["passed", "warning"], count: "presence" },
  ),

  "QW-WCAG-T3": steps(
    { test: "field_02", counter: "fieldNoForm", match: code("W1") },
    { test: "field_01", counter: "fieldLegNo", match: code("F1", "F2") },
  ),

  "QW-WCAG-T6": steps(
    { test: "ehandler_03", counter: "ehandBoth", match: verdict("passed") },
    { test: "ehandler_02", counter: "ehandBothNo", match: verdict("failed") },
  ),

  "QW-WCAG-T9": (assertion, evaluation) => {
    const missingH1 = (assertion.results ?? []).filter(code("F3"));
    if (missingH1.length > 0) {
      // "h1" is not counted: the heading is missing, QW-BP28 counts the existing ones
      evaluation.flag("hx_01c");
      evaluation.addEvidence("h1", missingH1);
    }

    steps({ test: "hx_03", counter: "hxSkip", match: code("F1") })(assertion, evaluation);
  },

  "QW-WCAG-T17": steps(
    { test: "label_02", counter: "labelPosNo", match: verdict("failed") },
    { test: "label_02b", counter: "labelPosWarn", match: verdict("warning") },
  ),

  "QW-WCAG-T20": steps({ test: "a_05", counter: "aTitleMatch", match: code("F2") }),

  "QW-WCAG-T25": steps({ test: "scope_01", counter: "scopeNo", match: code("F2", "F3") }),

  "QW-BP1": steps(
    { test: "hx_01a", counter: "hxNone", match: verdict("failed"), outcomes: ["failed"], count: "presence" },
    { test: "hx_01b", counter: "hx", match: verdict("warning"), outcomes: ["warning"], count: "warning" },
  ),

  "QW-BP9": (assertion, evaluation) => {
    if (assertion.metadata.passed > 0) {
      steps({ test: "table_01", counter: "tableLayoutCaption", match: verdict("passed"), count: "passed" })(assertion, evaluation);
    }
  },

  "QW-BP10": steps(
    { test: "layout_01b", counter: "layoutElem", match: verdict("failed"), outcomes: ["failed"], count: "failed" },
    { test: "layout_01a", counter: "layoutElemNo", match: verdict("passed"), outcomes: ["passed"], count: "presence", evidence: false },
  ),

  "QW-BP17": (assertion, evaluation) => {
    const { metadata, results } = assertion;

    evaluation.countElements("a", results.length);

    if (metadata.outcome === "failed") {
      evaluation.flag("a_04");
      evaluation.addEvidence("a");
      evaluation.occurrence("a_02a", "aSkipNo", metadata.failed, results.filter(verdict("failed")));
      return;
    }

    evaluation.addEvidence("a", results);
    steps({ test: "a_02b", counter: "aSkip", match: verdict("warning"), outcomes: ["warning"], count: "warning" })(assertion, evaluation);
  },

  "QW-BP28": (assertion, evaluation) => {
    const { metadata, results = [] } = assertion;

    if (metadata.outcome === "passed") {
      evaluation.countElements("h1", metadata.passed);
      evaluation.occurrence("heading_03", "onlyOneh1", metadata.passed, results.filter(verdict("passed")));
      return;
    }
    if (metadata.outcome !== "failed") return;

    if (results.some(code("F1"))) {
      evaluation.countElements("h1", 0);
      evaluation.countElements("notOneh1", 0);
      evaluation.flag("heading_04");
    }

    const multipleH1 = results.filter(code("F2"));
    if (multipleH1.length > 0) {
      evaluation.countElements("h1", metadata.passed + metadata.failed);
      evaluation.countElements("notOneh1", metadata.failed);
      evaluation.flag("heading_04");
      // Legacy counts the failing h1 (notOneh1), not the rule
      evaluation.overrideOccurrences("heading_04", metadata.failed);
      evaluation.addEvidence("notOneh1", multipleH1);
    }
  },
};
