import { ruleset } from '../../../src/data/tests-metadata';
import { runAccessMonitor } from '../engines/accessmonitor-engine';
import { runLegacy } from '../engines/legacy-engine';
import { EngineResult } from '../engines/types';
import { ACCEPTED } from './accepted';
import { ParityCase } from './inputs';

export const FIELDS = ['rules', 'occurrences', 'elements', 'conformance', 'score', 'ruleScores', 'ruleScoresFormat'] as const;
export type Field = (typeof FIELDS)[number];

export interface Difference {
  field: Field;
  key: string;
  cases: number;
  example: { case: string; legacy: unknown; current: unknown };
}

function entries(field: Field, result: EngineResult): Record<string, unknown> {
  if (field === 'rules') return Object.fromEntries(result.rules.map((r) => [r, 'detected']));
  if (field === 'conformance' || field === 'score') return { [field]: result[field] };
  // ruleScores compares values only; ruleScoresFormat compares the raw text of equal values
  if (field === 'ruleScores') return mapValues(result.ruleScores, scoreValue);
  if (field === 'ruleScoresFormat') return result.ruleScores;
  return result[field];
}

const mapValues = (values: Record<string, string>, map: (value: string) => string) =>
  Object.fromEntries(Object.entries(values).map(([key, value]) => [key, map(value)]));

/** "3@9.719999999999999" and "3@9.72" are the same value; a rule left out of the score has no "@" */
function scoreValue(text: string): string {
  const [score, contribution] = text.split('@');
  return contribution === undefined ? 'not scored' : `${score}@${Number(contribution).toFixed(2)}`;
}

// Removed tests are skipped on both sides and listed apart
const REMOVED_COUNTERS = new Set(['ariaControlsIdFound', 'ariaControlsIdNotFound']); // aria_10, aria_09

function isRemoved(field: Field, key: string): boolean {
  if (field === 'elements') return REMOVED_COUNTERS.has(key);
  if (field === 'conformance' || field === 'score') return false;
  return !(key in ruleset);
}

export async function compare(cases: ParityCase[], ignored: Set<string>, accepted: Set<string>): Promise<Difference[]> {
  const found = new Map<string, Difference>();

  for (const { name, report } of cases) {
    const legacy = runLegacy(report);
    const current = await runAccessMonitor(report);

    for (const field of FIELDS) {
      const a = entries(field, legacy);
      const b = entries(field, current);
      for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
        if (isRemoved(field, key)) {
          ignored.add(key);
          continue;
        }
        // Object.is: NaN equals NaN; a key holding undefined equals a missing key
        if (Object.is(a[key], b[key])) continue;
        if (field === 'ruleScoresFormat' && scoreValue(String(a[key])) !== scoreValue(String(b[key]))) continue;
        const rule = ACCEPTED.find((r) => r.matches(field, key, a[key], b[key], { legacy, current }));
        if (rule) {
          accepted.add(rule.reason);
          continue;
        }
        const id = `${field}:${key}`;
        const difference = found.get(id) ?? { field, key, cases: 0, example: { case: name, legacy: a[key], current: b[key] } };
        difference.cases++;
        found.set(id, difference);
      }
    }
  }
  return [...found.values()];
}

export const summary = (differences: Difference[], field: Field) =>
  differences
    .filter((d) => d.field === field)
    .sort((x, y) => x.key.localeCompare(y.key))
    .map((d) => `${d.key} (${d.cases} cases) e.g. [${d.example.case}] legacy=${d.example.legacy} new=${d.example.current}`);
