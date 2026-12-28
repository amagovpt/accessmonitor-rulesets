import { existsSync, readdirSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { gunzipSync } from 'zlib';
import { ruleset as legacyRuleset, testColors as legacyColors } from 'ruleset-v104';
import { ruleset } from '../../src/data/tests-metadata';
import { testColors } from '../../src/data/test-colors';
import { beforeAll, describe, expect, it } from '@jest/globals';
import { runLegacy } from './legacy-engine';
import { runAccessMonitor } from './accessmonitor-engine';
import { ParityCase, randomCases, singleRuleCases } from './inputs';
import { EngineResult } from './types';

const FIELDS = ['rules', 'occurrences', 'elements', 'conformance', 'score', 'ruleScores', 'ruleScoresFormat'] as const;
type Field = (typeof FIELDS)[number];

interface Difference {
  field: Field;
  key: string;
  cases: number;
  example: { case: string; legacy: unknown; current: unknown };
}

const FIXTURES = join(__dirname, 'fixtures');

function realCases(): ParityCase[] {
  if (!existsSync(FIXTURES)) return [];
  return readdirSync(FIXTURES)
    .filter((file) => file.endsWith('.json.gz'))
    .map((file) => ({ name: `real ${file}`, report: JSON.parse(gunzipSync(readFileSync(join(FIXTURES, file))).toString('utf-8')) }));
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

// Anything outside these exact shapes still fails

/** Counters that only the new engine stores as 1 (presence marks) */
const BINARY_COUNTERS = new Set([
  'areaAltYes', 'audioAvoidsAutoPlay', 'formSubmit', 'hxNone', 'imgAlt', 'inpImgAltYes',
  'inputLabel', 'layoutElemNo', 'notDescList', 'notDescListElement',
]);

interface FullResults {
  legacy: any;
  current: any;
}

interface Accepted {
  reason: string;
  matches: (field: Field, key: string, legacy: unknown, current: unknown, full: FullResults) => boolean;
}

const ACCEPTED: Accepted[] = [
  {
    // The legacy gives both the total of the shared "metaRefresh" counter
    reason: 'meta_01/meta_03: counted apart',
    matches: (field, key, legacy, _current, full) =>
      field === 'occurrences' &&
      (key === 'meta_01' || key === 'meta_03') &&
      legacy === (full.current.occurrences.meta_01 ?? 0) + (full.current.occurrences.meta_03 ?? 0),
  },
  {
    // "Main h1 missing" is 1; the legacy gives the number of h1
    reason: 'hx_01c: 1 instead of the number of h1',
    matches: (field, key, legacy, current, full) =>
      field === 'occurrences' && key === 'hx_01c' && current === 1 && legacy === full.legacy.elements.h1,
  },
  {
    // "No links" is 1; the legacy counts the role="link" elements that QW-ACT-R12 also finds
    reason: 'a_04: 1 instead of the number of links',
    matches: (field, key, legacy, current) =>
      field === 'occurrences' && key === 'a_04' && Number(legacy) > 1 && current === 1,
  },
  {
    reason: 'no rule to score: "NaN" -> "10.0"',
    matches: (field, _key, legacy, current) => field === 'score' && legacy === 'NaN' && current === '10.0',
  },
  {
    // Text only: the values are compared by "ruleScores"
    reason: 'ruleScores text format',
    matches: (field, _key, legacy, current) =>
      field === 'ruleScoresFormat' &&
      ((legacy === 'something' && current === '') || (String(legacy).includes('@') && String(current).includes('@'))),
  },
  {
    reason: 'binary counter stored as 1',
    matches: (field, key, legacy, current) =>
      field === 'elements' &&
      current === 1 &&
      BINARY_COUNTERS.has(key) &&
      legacy === undefined,
  },
  {
    reason: 'lang_02: "lang" -> number',
    matches: (field, key, legacy, current) =>
      ((field === 'occurrences' && key === 'lang_02') || (field === 'elements' && key === 'langCodeNo')) &&
      String(legacy).startsWith('lang') &&
      typeof current === 'number',
  },
];

async function compare(cases: ParityCase[], ignored: Set<string>, accepted: Set<string>): Promise<Difference[]> {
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

const summary = (differences: Difference[], field: Field) =>
  differences
    .filter((d) => d.field === field)
    .sort((x, y) => x.key.localeCompare(y.key))
    .map((d) => `${d.key} (${d.cases} cases) e.g. [${d.example.case}] legacy=${d.example.legacy} new=${d.example.current}`);

describe('Parity: metadata', () => {
  // The legacy engine scores with 1.0.4: this is only valid while it equals the current values
  it('has the same scoring values in 1.0.4 and in the current ruleset', () => {
    const fields = ['type', 'elem', 'test', 'score', 'trust', 'dis', 'top', 'steps', 'level', 'result'];
    const pick = (set: any) =>
      Object.fromEntries(Object.keys(set).sort().map((k) => [k, fields.map((f) => String(set[k][f]))]));

    expect(pick(ruleset)).toEqual(pick(legacyRuleset));
    expect(testColors).toEqual(legacyColors);
  });
});

describe('Parity: fixtures', () => {
  // After updating QualWeb, capture again: npm run capture:fixtures
  it('were captured with the QualWeb versions of package.json', () => {
    const { devDependencies } = require('../../package.json');
    const expected = Object.fromEntries(Object.entries(devDependencies).filter(([name]) => name.startsWith('@qualweb/')));
    const outdated = realCases()
      .filter(({ report }) => JSON.stringify(sorted(report.fixtureVersions)) !== JSON.stringify(sorted(expected)))
      .map(({ name }) => name);

    expect(outdated).toEqual([]);
  });
});

const sorted = (versions: Record<string, unknown> = {}) => Object.entries(versions).sort();

const suites: Array<[string, () => ParityCase[]]> = [
  ['single rules', singleRuleCases],
  ['random combinations', () => randomCases()],
  ['real pages', realCases],
];

for (const [title, load] of suites) {
  const cases = load();
  (cases.length ? describe : describe.skip)(`Parity: ${title} (${cases.length} reports)`, () => {
    let differences: Difference[] = [];

    beforeAll(async () => {
      const ignored = new Set<string>();
      const accepted = new Set<string>();
      differences = await compare(cases, ignored, accepted);
      if (accepted.size) {
        process.stdout.write(`Accepted in ${title}: ${[...accepted].sort().join('; ')}\n`);
      }
      if (ignored.size) {
        process.stdout.write(`Ignored in ${title} (not in the current ruleset): ${[...ignored].sort().join(', ')}\n`);
      }
      // Set PARITY_REPORT=<dir> to keep the full list as JSON
      if (process.env.PARITY_REPORT) {
        const file = `parity-${title.replace(/ /g, '-')}.json`;
        writeFileSync(join(process.env.PARITY_REPORT, file), JSON.stringify(differences, null, 2));
      }
    }, 300000);

    it.each(FIELDS)('same %s', (field) => {
      expect(summary(differences, field)).toEqual([]);
    });
  });
}
