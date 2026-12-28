// Usage: npm run capture:fixtures -- [url ...]. Saves one gzipped report per page in ../fixtures.
// Uses the QualWeb versions of the root package.json.
const { writeFileSync } = require('fs');
const { join } = require('path');
const { gzipSync } = require('zlib');
const { GenericContainer, Wait } = require('testcontainers');
const { QualWeb, PuppeteerFingerprintDriver } = require('@qualweb/core');
const { ACTRules } = require('@qualweb/act-rules');
const { WCAGTechniques } = require('@qualweb/wcag-techniques');
const { BestPractices } = require('@qualweb/best-practices');
const { Counter } = require('@qualweb/counter');

const VERSIONS = Object.fromEntries(
  Object.keys(require('../../../package.json').devDependencies)
    .filter((name) => name.startsWith('@qualweb/'))
    .map((name) => [name, require(join(__dirname, '../../../node_modules', name, 'package.json')).version]),
);

const URLS = [
  'https://www.w3.org/WAI/demos/bad/before/home.html',
  'https://www.w3.org/WAI/demos/bad/after/home.html',
  'https://www.gov.pt/',
  'https://www.acessibilidade.gov.pt/',
  'https://diariodarepublica.pt/dr/home',
  'https://www.ulisboa.pt/',
  'https://ciencias.ulisboa.pt/',
  'https://www.publico.pt/',
  'https://www.sapo.pt/',
  'https://www.rtp.pt/',
  'https://pt.wikipedia.org/wiki/Acessibilidade_web',
  'https://example.com/',
];

const USER_AGENT =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36';
const ARGS = ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', `--user-agent=${USER_AGENT}`, '--lang=pt-pt,pt'];

async function capture(url, browserWSEndpoint) {
  const driver = new PuppeteerFingerprintDriver({ launchOptions: { headless: true, args: ARGS } });
  const qualweb = new QualWeb(undefined, driver);
  try {
    await qualweb.start({ maxConcurrency: 1, timeout: 120000, mode: 'single' }, { headless: true, args: ARGS, browserWSEndpoint });
    const reports = await qualweb.evaluate({
      url,
      modules: [new ACTRules({ exclude: [] }), new WCAGTechniques(), new BestPractices(), new Counter()],
      waitUntil: ['load', 'networkidle2'],
      log: { file: false },
    });
    const report = Object.values(reports ?? {})[0];
    if (!report) throw new Error('empty report');
    return report;
  } finally {
    await qualweb.stop().catch(() => {});
  }
}

(async () => {
  // Reused between runs and never stopped here
  const browser = await new GenericContainer('browserless/chrome:latest')
    .withExposedPorts(3000)
    .withEnvironment({ CONNECTION_TIMEOUT: '180000' })
    .withWaitStrategy(Wait.forHttp('/pressure', 3000))
    .withReuse()
    .start();
  const endpoint = `ws://${browser.getHost()}:${browser.getMappedPort(3000)}`;

  for (const url of process.argv.length > 2 ? process.argv.slice(2) : URLS) {
    const name = url.replace(/^https?:\/\//, '').replace(/[^a-z0-9]+/gi, '-').replace(/-$/, '');
    try {
      const report = await capture(url, endpoint);
      writeFileSync(join(__dirname, '..', 'fixtures', `${name}.json.gz`), gzipSync(JSON.stringify({ ...report, fixtureVersions: VERSIONS })));
      console.log(`OK   ${url} (${report.system.page.dom.html.length} chars of HTML)`);
    } catch (error) {
      console.log(`FAIL ${url}: ${error.message}`);
    }
  }
  process.exit(0);
})();
