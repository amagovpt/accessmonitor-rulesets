import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { gunzipSync } from 'zlib';
import { describe, expect, it, jest } from '@jest/globals';
import xxhash from 'xxhash-wasm';
import { contentHash } from '../src/pipeline/content-hash';
import { processEvaluation } from '../src/pipeline/evaluation-processor';

const FIXTURES = join(__dirname, 'parity', 'fixtures');
const load = (file: string) => JSON.parse(gunzipSync(readFileSync(join(FIXTURES, file))).toString('utf-8'));
const files = readdirSync(FIXTURES).filter((file) => file.endsWith('.json.gz'));

describe('Content hash', () => {
  it('is the XXH64 of the text', async () => {
    expect(await contentHash('')).toBe('ef46db3751d8e999');
  });

  it('is empty when WebAssembly is blocked', async () => {
    let blocked!: typeof contentHash;
    jest.isolateModules(() => {
      jest.doMock('xxhash-wasm', () => ({
        __esModule: true,
        default: () => Promise.reject(new Error('blocked by CSP')),
      }));
      blocked = require('../src/pipeline/content-hash').contentHash;
    });
    jest.dontMock('xxhash-wasm');

    expect(await blocked('text')).toBe('');
  });

  // Computed here, not stored: it changes when the fixtures are captured again
  it.each(files)('returns the hash of the pagecode of %s', async (file) => {
    const report = load(file);
    const pagecode: string = report.system.page.dom.html;
    const { h64ToString } = await xxhash();

    const { html } = await processEvaluation(report);

    expect(html.hash).toBe(h64ToString(pagecode));
    expect(html.html).not.toBe(pagecode);
    expect(html.hash).not.toBe(h64ToString(html.html));
  });

  it('changes with a change that the cleaning removes', async () => {
    const report = load('example-com.json.gz');
    const changed = structuredClone(report);
    changed.system.page.dom.html = report.system.page.dom.html.replace('</head>', '<script>var x = 1;</script></head>');

    const before = await processEvaluation(report);
    const after = await processEvaluation(changed);

    expect(after.html.html).toBe(before.html.html);
    expect(after.html.hash).not.toBe(before.html.hash);
  });
});
