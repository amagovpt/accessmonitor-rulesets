import { CUSTOM_HANDLERS } from '../mappings/custom-ruleset.mapping';
import { EvaluationAccumulator } from '../mappings/evaluation-accumulator';
import { DOMAIN_MAPPING, RuleConfig } from '../mappings/ruleset.mapping';
import { ModuleSectionType, QualwebReport, Assertion, QualWebRuleID } from '../types/qualweb';
import { ProcessedHtmlReport } from '../types/rules';
import { processHtmlReport } from './report-enrichment';
import { contentHash } from './content-hash';
import { generateScore } from '../scoring/scoring';
import { ExtractedEvaluationContext, extractEvaluationContext } from './report-metadata';

export interface RuleMetrics {
    passed: number;
    failed: number;
    warning: number;
    outcome: string;
}

export interface EvaluationProcessingResult {
    metadata: ExtractedEvaluationContext;
    /** hash: of the HTML before cleaning */
    html: ProcessedHtmlReport & { hash: string };
    elementCounters: Record<string, number>;
    conformanceResults: Record<string, string>;
    assertionEvidence: Record<string, Object[]>;
    rulesOccurrences: Record<string, number>;
    scoreDetails: {
      totalTests: number;
      conform: string;
      score: string;
    };
}

// Not setImmediate: it does not exist in browsers
const letPendingTasksRun = () => new Promise(resolve => setTimeout(resolve, 0));

export function processDefaultHandler(assertion: Assertion, config: RuleConfig, evaluation: EvaluationAccumulator) {
  const { metadata, results: ruleResults = [] } = assertion;
  const outcome = metadata.outcome;

  if (config.baseNode) {
    evaluation.countElements(config.baseNode, ruleResults.length);
  }

  if (outcome === 'inapplicable') return;
  const test = config[outcome];
  if (!test) return;

  const evidence = ruleResults.filter((r) => r.verdict === outcome);
  if (test.type === 'occurrence') {
    evaluation.occurrence(test.key, test.name, Number(metadata[outcome]) || 0, evidence);
  } else {
    evaluation.presence(test.key, test.name, evidence);
  }
}

export async function processEvaluation(evaluation: QualwebReport): Promise<EvaluationProcessingResult> {
  const accumulator = new EvaluationAccumulator();

  const metadata: ExtractedEvaluationContext = extractEvaluationContext(evaluation);

  const processModule = async (moduleName: ModuleSectionType) => {
    const assertions = evaluation.modules[moduleName]?.assertions || {};
    const ruleIds = Object.keys(assertions);
    const length = ruleIds.length;
    
    for (let i = 0; i < length; i++) {
      const ruleId = ruleIds[i] as QualWebRuleID;
      const assertion = assertions[ruleId];
      
      const config: RuleConfig = DOMAIN_MAPPING[ruleId];
      if (!config) continue;

      if (config.hasCustomHandler) {
        CUSTOM_HANDLERS[ruleId]?.(assertion, accumulator);
      } else {
        processDefaultHandler(assertion, config, accumulator);
      }
    }

    await letPendingTasksRun();
  };

  await processModule("act-rules");
  await processModule("wcag-techniques");
  await processModule("best-practices");
  
  const { elements, results, nodes, metrics } = accumulator;
  const rawHtml = evaluation.system.page.dom.html;
  const htmlProcessed = { ...processHtmlReport(rawHtml, elements), hash: await contentHash(rawHtml) };
  const score = generateScore(results, elements);
  
  return {
    metadata,
    html: htmlProcessed, 
    elementCounters: elements, 
    conformanceResults: results,
    assertionEvidence: nodes, 
    rulesOccurrences: metrics, 
    scoreDetails: score 
  };
}
