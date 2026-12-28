/** Synthetic QualWeb reports: every rule in every outcome, then random combinations (fixed seed). */
import { DOMAIN_MAPPING } from '../../src/mappings/ruleset.mapping';

export interface ParityCase {
  name: string;
  report: any;
}

type Verdict = 'passed' | 'warning' | 'failed' | 'inapplicable';

// Also includes rules that neither engine maps, to check that both ignore them
const RULES = [
  ...Object.keys(DOMAIN_MAPPING),
  'QW-ACT-R77', // mapped by the legacy only
  'QW-WCAG-T16', 'QW-WCAG-T28', 'QW-WCAG-T32', 'QW-BP15', 'QW-BP18',
];

const CODES: Record<Verdict, string[]> = {
  passed: ['P1', 'P2'],
  warning: ['W1', 'W2'],
  failed: ['F1', 'F2', 'F3'],
  inapplicable: ['I1'],
};
const VERDICTS: Verdict[] = ['passed', 'warning', 'failed', 'inapplicable'];

const SNIPPETS = [
  '<img src="a.png" alt="a">', '<a href="#x">x</a>', '<map><area href="#"></map>',
  '<form><input type="text"><select></select><textarea></textarea></form>',
  '<div role="checkbox">c</div>', '<table><tr><td>1</td></tr></table>', '<iframe></iframe>',
  '<div onclick="f()">d</div>', '<p>text ação</p>', '<svg></svg>', '<button>b</button>',
  '<ul><li>1</li></ul>', '<h1>t</h1>', '<script>var a = "<a>";</script>', '<style>a{}</style>',
];

const HEADS = [
  '<title>t</title>',
  '<title>t</title><noscript><img src="n.png"><iframe></iframe><a href="#">n</a></noscript>',
  '<title>t</title><script>document.write("<img><form>")</script><style>a::after{content:"<table>"}</style>',
  '<title>t</title><template><img><a></a><table></table></template>',
];

const FULL_HTML = page(SNIPPETS, 'pt');
const EMPTY_HTML = '<html><head></head><body></body></html>';

function page(body: string[], lang?: string, head = '<title>t</title><script></script>'): string {
  return `<!DOCTYPE html><html${lang ? ` lang="${lang}"` : ''}>\n<head>${head}</head>\n<body>${body.join('\n')}</body></html>`;
}

function assertion(outcome: Verdict, items: Array<[Verdict, string]>) {
  const results = items.map(([verdict, resultCode], i) => ({ verdict, resultCode, description: '', pointer: `p${i}` }));
  const count = (v: Verdict) => results.filter((r) => r.verdict === v).length;
  return {
    metadata: {
      outcome,
      passed: count('passed'),
      warning: count('warning'),
      failed: count('failed'),
      inapplicable: count('inapplicable'),
    },
    results,
  };
}

function report(assertions: Record<string, unknown>, html: string) {
  const modules: Record<string, any> = {
    'act-rules': { assertions: {} },
    'wcag-techniques': { assertions: {} },
    'best-practices': { assertions: {} },
    counter: { data: { tags: { div: 3, a: 1 }, roles: {} } },
  };
  for (const [id, value] of Object.entries(assertions)) {
    const module = id.startsWith('QW-ACT') ? 'act-rules' : id.startsWith('QW-WCAG') ? 'wcag-techniques' : 'best-practices';
    modules[module].assertions[id] = value;
  }
  return {
    system: {
      date: '2026-01-01T00:00:00Z',
      url: { completeUrl: 'http://example.test/' },
      page: { dom: { title: 't', html, elementCount: 10 } },
    },
    modules,
  };
}

export function singleRuleCases(): ParityCase[] {
  const cases: ParityCase[] = [];
  const add = (id: string, label: string, value: unknown) => {
    for (const [htmlName, html] of [['full', FULL_HTML], ['empty', EMPTY_HTML]]) {
      cases.push({ name: `${id} ${label} html=${htmlName}`, report: report({ [id]: value }, html) });
    }
  };

  for (const id of RULES) {
    add(id, 'inapplicable', assertion('inapplicable', []));
    for (const outcome of ['passed', 'warning', 'failed'] as Verdict[]) {
      for (const code of CODES[outcome]) {
        for (const n of [1, 3]) {
          add(id, `${outcome} ${code}x${n}`, assertion(outcome, Array(n).fill([outcome, code])));
        }
      }
      add(id, `${outcome} all-codes`, assertion(outcome, CODES[outcome].map((c) => [outcome, c])));
    }
    // mixed verdicts, as real reports have (the outcome is the worst verdict)
    add(id, 'failed mixed', assertion('failed', [
      ['failed', 'F1'], ['failed', 'F2'], ['warning', 'W1'], ['passed', 'P1'], ['passed', 'P2'], ['inapplicable', 'I1'],
    ]));
    add(id, 'warning mixed', assertion('warning', [['warning', 'W1'], ['passed', 'P1'], ['passed', 'P2']]));
  }
  for (const [i, head] of HEADS.entries()) {
    const value = assertion('failed', [['failed', 'F1']]);
    cases.push({ name: `head #${i}`, report: report({ 'QW-ACT-R19': value, 'QW-WCAG-T1': value }, page([], 'pt', head)) });
  }
  return cases;
}

function mulberry32(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomCases(total = 3000, seed = 20261228): ParityCase[] {
  const random = mulberry32(seed);
  const int = (max: number) => Math.floor(random() * max);
  const pick = <T>(list: T[]): T => list[int(list.length)];
  const cases: ParityCase[] = [];

  for (let c = 0; c < total; c++) {
    const assertions: Record<string, unknown> = {};
    const ruleCount = 1 + int(30);
    for (let r = 0; r < ruleCount; r++) {
      const items: Array<[Verdict, string]> = [];
      const size = random() < 0.1 ? 10 + int(80) : int(6);
      for (let i = 0; i < size; i++) {
        const verdict = pick(VERDICTS);
        items.push([verdict, pick(CODES[verdict])]);
      }
      const has = (v: Verdict) => items.some(([verdict]) => verdict === v);
      const outcome: Verdict = has('failed') ? 'failed' : has('warning') ? 'warning' : has('passed') ? 'passed' : 'inapplicable';
      assertions[pick(RULES)] = assertion(outcome, items);
    }
    const body = Array.from({ length: int(30) }, () => pick(SNIPPETS));
    const html = page(body, pick(['pt', 'en', undefined]), pick(HEADS));
    cases.push({ name: `random #${c}`, report: report(assertions, html) });
  }
  return cases;
}
