import { writeFileSync } from 'fs';
import { join } from 'path';
import { beforeAll, describe, expect, it } from '@jest/globals';
import { ruleset as legacyRuleset, testColors as legacyColors } from 'ruleset-v104';
import { ruleset } from '../../src/data/tests-metadata';
import { testColors } from '../../src/data/test-colors';
import { fixtureFiles, loadFixture } from '../support/load-fixtures';
import { compare, Difference, FIELDS, summary } from '../support/parity/compare';
import { ParityCase, randomCases, singleRuleCases } from '../support/parity/inputs';

const realCases = (): ParityCase[] => fixtureFiles.map((file) => ({ name: `real ${file}`, report: loadFixture(file) }));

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
