import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { gunzipSync } from 'zlib';
import { performance } from 'perf_hooks';
import { expect, describe, it } from '@jest/globals';
import { processEvaluation } from '../src/pipeline/evaluation-processor';

// Deterministic: reports captured from real pages (npm run capture:fixtures), no browser and no network
const FIXTURES = join(__dirname, 'parity', 'fixtures');
const load = (name: string) => JSON.parse(gunzipSync(readFileSync(join(FIXTURES, name))).toString('utf-8'));
const REFERENCE_PAGE = 'www-w3-org-WAI-demos-bad-before-home-html.json.gz';

const sizes = async (report: any) => {
  const original = JSON.stringify(report).length;
  const slim = JSON.stringify(await processEvaluation(report)).length;
  return { slim, reduction: (1 - slim / original) * 100 };
};

describe('Mapper Engine Performance & Integrity Test', () => {
  const rawData = load(REFERENCE_PAGE);

  it('Should reduce the report size by at least 70%', async () => {
    const { slim, reduction } = await sizes(rawData);

    expect(reduction).toBeGreaterThan(70);
    expect(slim).toBeLessThan(650 * 1024);
  });

  // Large pages reduce less than the reference one (62% to 99% on the captured pages)
  it.each(readdirSync(FIXTURES).filter((file) => file.endsWith('.json.gz')))(
    'Should reduce %s by at least 60%',
    async (file) => {
      expect((await sizes(load(file))).reduction).toBeGreaterThan(60);
    },
  );

  it('Should have all required properties', async () => {
    const slimResult = await processEvaluation(rawData);

    expect(slimResult).toHaveProperty('metadata');
    expect(slimResult).toHaveProperty('html');
    expect(slimResult).toHaveProperty('elementCounters');
    expect(slimResult).toHaveProperty('conformanceResults');
    expect(slimResult).toHaveProperty('assertionEvidence');
    expect(slimResult).toHaveProperty('rulesOccurrences');
    expect(slimResult).toHaveProperty('scoreDetails');
  });

  it('não deve bloquear a thread por mais de 200ms', async () => {
    const start = performance.now();

    await processEvaluation(rawData);

    expect(performance.now() - start).toBeLessThan(200);
  });
});
