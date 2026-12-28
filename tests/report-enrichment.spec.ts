import { describe, it, expect } from '@jest/globals';
import { parseDocument } from 'htmlparser2';
import { selectAll } from 'css-select';
import {
  mergeElementCounters,
  processHtmlReport,
} from '../src/pipeline/report-enrichment'; 
import { fixtureFiles, loadFixture } from './support/load-fixtures';

describe('HTML Report Processor Unit Tests', () => {
  describe('sanitizeDomTree', () => {
    it('should strip script, style, and noscript nodes while preserving valid DOM elements', () => {
      const htmlFixture = `
      <html>
        <head>
        <script>console.log("malicious or tracker");</script>
          <style>body { color: red; }</style></head>
        <body>
        <div>
          <h1>Safe Header</h1>
          
          <noscript><p>Fallback</p></noscript>
          <p>Visible Content</p>
        </div>
        </body>
      </html>
      `;
      const rawHtml = htmlFixture;
      const elems = {};
      const sanitized = processHtmlReport(rawHtml, elems);


      expect(sanitized.html).not.toContain('<script>');
      expect(sanitized.html).not.toContain('<style>');
      expect(sanitized.html).toContain('<h1>Safe Header</h1>');
      expect(sanitized.html).toContain('<p>Visible Content</p>');
    });

    it('should run idempotently on clean HTML without dropping nodes', () => {
      const htmlFixture = '<main><article><p>Hello World</p></article></main>';
      const rawHtml = htmlFixture;
      const elems = {};
      const sanitized = processHtmlReport(rawHtml, elems);

      expect(sanitized.html).toContain('<main>');
      expect(sanitized.html).toContain('<article>');
      expect(sanitized.html).toContain('<p>Hello World</p>');
    });
  });

  describe('extractDomCounters', () => {
    it('should accurately count native tags, derived table keys, ARIA roles, and inline event handlers', () => {
      const complexHtmlFixture = `
        <main>
          <img src="pic1.jpg" alt="1" />
          <img src="pic2.jpg" alt="2" />
          <map name="workmap"><area shape="rect" coords="34,44,270,350" href="#" alt="area1"></map>
          <a href="/home">Link 1</a>
          <a href="/about">Link 2</a>
          <a href="/contact">Link 3</a>
          <form id="f1"><input type="text" /></form>
          <iframe src="/embed"></iframe>
          <iframe src="/frame2"></iframe>
          <table><tr><td>Data</td></tr></table>
          
          <!-- Controls and ARIA roles for label metric -->
          <select><option>Opt</option></select>
          <textarea></textarea>
          <div role="checkbox">Custom Checkbox</div>
          <span role="slider">Custom Slider</span>

          <!-- Inline Event Handlers -->
          <button onclick="doAction()">Action</button>
          <div onmouseover="hoverAction()" onmouseout="leaveAction()">Hover Target</div>
        </main>
      `;
      const rawHtml = complexHtmlFixture;
      const elems = {};
      const sanitized = processHtmlReport(rawHtml, elems);

      expect(elems).toEqual({
        img: 2,
        area: 1,
        inpImg: 3,
        form: 1,
        iframe: 2,
        tableData: 1,
        tableLayout: 1,
        tableComplex: 1,
        label: 5,
        ehandler: 2,
      });
    });

    it('should return all metric keys as 0 on empty DOM fixtures', () => {
      const rawHtml = '';
      const elems = {
        img: 0,
        area: 0,
        inpImg: 0,
        form: 0,
        iframe: 0,
        tableData: 0,
        tableLayout: 0,
        tableComplex: 0,
        label: 0,
        ehandler: 0,
      };
      const sanitized = processHtmlReport(rawHtml, elems);

      expect(elems).toEqual({
        img: 0,
        area: 0,
        inpImg: 0,
        form: 0,
        iframe: 0,
        tableData: 0,
        tableLayout: 0,
        tableComplex: 0,
        label: 0,
        ehandler: 0,
      });
    });
  });

  describe('mergeElementCounters', () => {
    it('should preserve existing values and populate only undefined keys (nullish coalescing)', () => {
      const target: Record<string, number> = {
        img: 12,
        tableData: 4,
      };

      const extracted: Record<string, number> = {
        img: 99,
        tableData: 20,
        form: 3,
        label: 8,
      };

      mergeElementCounters(target, extracted);

      expect(target).toEqual({
        img: 12,
        tableData: 4,
        form: 3,
        label: 8,
      });
    });

    it('should preserve valid 0 counts in the target without falling back to extracted values', () => {
      const target: Record<string, number> = {
        ehandler: 0,
      };

      const extracted: Record<string, number> = {
        ehandler: 15,
        form: 2,
      };

      mergeElementCounters(target, extracted);

      expect(target.ehandler).toBe(0);
      expect(target.form).toBe(2);
    });
  });

  describe('processHtmlReport (Pipeline Orchestrator)', () => {
    it('should execute full pipeline: extract counters before stripping tags, mutate target, and return sanitized HTML', () => {
      const existingElems: Record<string, number> = {
        img: 10,
      };

      const rawHtml = `
        <html>
          <head>
            <style>body { margin: 0; }</style>
            <script>alert("tracker");</script>
          </head>
          <body>
            <img src="test.png" alt="Test" />
            <form action="/submit"><input type="text" /></form>
            <script>console.log("footer script");</script>
          </body>
        </html>
      `;

      const sanitizedHtml = processHtmlReport(rawHtml, existingElems);

      expect(existingElems['img']).toBe(10);
      expect(existingElems['form']).toBe(1);
      expect(existingElems['label']).toBe(1);

      expect(sanitizedHtml.html).not.toContain('<script>alert("tracker");</script>');
      expect(sanitizedHtml.html).not.toContain('<style>');
      expect(sanitizedHtml.html).toContain('<script>console.log("footer script");</script>');
      expect(sanitizedHtml.html).toContain('<img src="test.png" alt="Test">');
      expect(sanitizedHtml.html).toContain('<form action="/submit">');
    });
    describe('sanitizeDomTree - Edge Cases', () => {
    
    it('should sanitize malformed or nested script injections correctly', () => {
      const weirdHtml = '<html><head><script><script>alert("nested")</script></script></head><body><p>Surviving</p></body></html  >';
      const elems: Record<string, number> = {};
      const sanitized = processHtmlReport(weirdHtml, elems);

      

      expect(sanitized.html).not.toContain('<script>');
    });
  });

  describe('extractDomCounters - Edge Cases', () => {
    it('should avoid double-counting when native elements explicitly declare redundant ARIA roles', () => {
      const htmlWithRedundantRoles = `
        <input type="text" role="textbox" />
        <textarea role="textbox"></textarea>
        <select role="combobox"></select>
      `;
      const elems: Record<string, number> = {};
      processHtmlReport(htmlWithRedundantRoles, elems);


      expect(elems['label']).toBe(3);
    });

    it('should count mixed-case event handlers and handlers with multiline/weird spacing', () => {
      const htmlWithWeirdAttributes = `
        <button onClick="run()">Mixed Case</button>
        <a href="#" ONCLICK="run()">Upper Case</a>
        <div onmouseover="run()" onmouseout="run()">Multiple on same element</div>
        <span onMouseDown="run()">Case Variation</span>
      `;
      const elems: Record<string, number> = {};
      const sanitized = processHtmlReport(htmlWithWeirdAttributes, elems);


      expect(elems['ehandler']).toBe(4);
    });

    it('should handle deeply nested tables and empty table structures', () => {
      const tableHtml = `
        <table>
          <tr>
            <td>
              <table>
                <tr><td>Nested</td></tr>
              </table>
            </td>
          </tr>
        </table>
        <table></table>
      `;
      const elems: Record<string, number> = {};
      const sanitized = processHtmlReport(tableHtml, elems);

      expect(elems['tableData']).toBe(3);
      expect(elems['tableLayout']).toBe(3);
      expect(elems['tableComplex']).toBe(3);
    });

    it('should treat SVG elements and non-HTML namespace tags correctly without crashing', () => {
      const svgHtml = `
        <svg viewBox="0 0 100 100">
          <image href="vector.png" />
          <a href="#"><text>SVG Link</text></a>
        </svg>
      `;
      const elems: Record<string, number> = {};
      const sanitized = processHtmlReport(svgHtml, elems);

      expect(elems['img']).toBe(0);
      expect(elems['inpImg']).toBe(1);
    });
  });

  describe('mergeElementCounters - Edge Cases', () => {
    it('should correctly handle null values vs undefined in target record', () => {
      const target: Record<string, number> = {
        img: null as unknown as number, 
        form: undefined as unknown as number,
        ehandler: 0,
      };

      const extracted: Record<string, number> = {
        img: 5,
        form: 2,
        ehandler: 10,
      };

      mergeElementCounters(target, extracted);

      expect(target.img).toBe(5); 
      expect(target.form).toBe(2); 
      expect(target.ehandler).toBe(0);
    });

    it('should handle empty extracted objects without mutating existing properties', () => {
      const target: Record<string, number> = { img: 5 };
      mergeElementCounters(target, {});

      expect(target).toEqual({ img: 5 });
    });
  });

  describe('processHtmlReport - End-to-End Edge Cases', () => {
    it('should survive completely broken, truncated, or binary-like HTML input without throwing', () => {
      const brokenHtml = '<<>>><<<<not-a-tag <<<script>broken body';
      const elems: Record<string, number> = {};

      expect(() => {
        const sanitized = processHtmlReport(brokenHtml, elems);
        expect(typeof sanitized.html).toBe('string');
      }).not.toThrow();
    });

    it('should count telemetry on all raw elements first, but only sanitize forbidden tags if they reside inside the <head>', () => {
    const rawHtml = `
      <!DOCTYPE html>
      <html>
        <head>
          <script onclick="inHeadHandler()"></script>
        </head>
        <body>
          <div onclick="inBodyHandler()"></div>
          <script onclick="inBodyScriptHandler()">body script text</script>
        </body>
      </html>
    `;
    const elems: Record<string, number> = {};

    const sanitized = processHtmlReport(rawHtml, elems);

    expect(elems['ehandler']).toBe(3);

    expect(sanitized.html).not.toContain('inHeadHandler');
    expect(sanitized.html).toContain('head');

    expect(sanitized.html).toContain('inBodyHandler');
    expect(sanitized.html).toContain('inBodyScriptHandler');
    expect(sanitized.html).toContain('body script text');
  });
  });
  describe('Advanced Edge Cases & Malformed HTML Resilience', () => {

    it('should handle mixed-case and obfuscated forbidden tags (case-insensitive sanitization)', () => {
      const rawHtml = `
        <!DOCTYPE html>
        <html>
          <head>
            <sCrIpT>alert('xss');</sCrIpT>
            <STYLE>body { color: blue; }</STYLE>
            <NOSCRIPT>Fallback</NOSCRIPT>
          </head>
          <body>
            <p>Safe content</p>
          </body>
        </html>
      `;
      const counters: Record<string, number> = {};
      const result = processHtmlReport(rawHtml, counters);

      expect(result.html.toLowerCase()).not.toContain('<script');
      expect(result.html.toLowerCase()).not.toContain('<style');
      expect(result.html.toLowerCase()).not.toContain('<noscript');
      expect(result.html).toContain('Safe content');
    });

    it('should correctly account telemetry on raw HTML even if tags are malformed or overlapping', () => {
      const rawHtml = `
        <!DOCTYPE html>
        <html>
          <body>
            <img src="test.png">
            <img src="test2.png">
            <!-- Tag malformada mas presente no raw -->
            <script onclick="hack()"></script>
            <div onclick="click1()">
              <span onclick="click2()">Text</span>
            </div>
          </body>
        </html>
      `;
      const counters: Record<string, number> = {};
      processHtmlReport(rawHtml, counters);

      expect(counters['img']).toBe(2);
      expect(counters['ehandler']).toBe(3);
    });

    it('should survive deep nesting without throwing stack overflow or crashing', () => {
      let deepHtml = '<!DOCTYPE html><html><body>';
      for (let i = 0; i < 500; i++) {
        deepHtml += '<div>';
      }
      deepHtml += '<span>Deep Core</span>';
      for (let i = 0; i < 500; i++) {
        deepHtml += '</div>';
      }
      deepHtml += '</body></html>';

      const counters: Record<string, number> = {};
      const result = processHtmlReport(deepHtml, counters);

      expect(result.html).toContain('Deep Core');
      expect(result.pageSize).toBeGreaterThan(0);
    });

    it('should handle unclosed tags and broken DOM hierarchies gracefully', () => {
      const rawHtml = `
        <!DOCTYPE html>
        <html>
          <body>
            <div>
              <p>Parágrafo aberto sem fecho
              <img src="img.jpg">
              <a href="#">Link órfão
            </div>
          </body>
        </html>
      `;
      const counters: Record<string, number> = {};
      const result = processHtmlReport(rawHtml, counters);

      expect(counters['img']).toBe(1);
      expect(counters['inpImg']).toBe(1);
      expect(result.html).toContain('Parágrafo aberto');
    });

    it('should preserve attributes and special characters correctly in sanitized output', () => {
      const rawHtml = `<!DOCTYPE html><html><body data-test="value&amp;more" class="main-body"><p>A & B</p></body></html>`;
      const counters: Record<string, number> = {};
      
      const result = processHtmlReport(rawHtml, counters);

      expect(result.html).toContain('data-test="value&amp;more"');
      expect(result.html).toContain('class="main-body"');
      expect(result.html).toContain('A & B');
    });
   it('should remove scripts and styles inside head, but preserve scripts and noscripts nested deep inside the body', () => {
    let rawHtml = '<!DOCTYPE html><html><head><style>.bg{color:red;}</style><script>const init = true;</script></head><body>';
    
    for (let i = 0; i < 50; i++) {
      rawHtml += `<div class="level-${i}" onclick="trackLevel(${i})">`;
    }

    rawHtml += `
      <script>let deepBodyScript = "allowed body script";</script>
      <noscript>Please enable javascript for deep content</noscript>
      <img src="deep-image.png" alt="Deep">
      <a href="https://example.com" onclick="deepClick()">Deep Link</a>
    `;

    for (let i = 0; i < 50; i++) {
      rawHtml += '</div>';
    }

    rawHtml += '<script>window.cleanup = true;</script></body></html>';

    const counters: Record<string, number> = {};
    const result = processHtmlReport(rawHtml, counters);

    expect(result.html.toLowerCase()).not.toContain('.bg{color:red;}');
    expect(result.html.toLowerCase()).not.toContain('const init = true;');

    expect(result.html).toContain('allowed body script');
    expect(result.html).toContain('Please enable javascript');
    expect(result.html).toContain('window.cleanup = true;');

    expect(counters['img']).toBe(1);
    expect(counters['inpImg']).toBe(1);
    expect(counters['ehandler']).toBe(51);

    expect(result.html.trim().startsWith('<!DOCTYPE html>')).toBe(true);
    expect(result.html).toContain('deep-image.png');
    expect(result.html).toContain('Deep Link');
    expect(result.pageSize).toBeGreaterThan(0);
  });
  it('should remove scripts/styles inside head (even if nested) but preserve scripts inside body (even if nested)', () => {
    const rawHtml = `
      <!DOCTYPE html>
      <html>
        <head>
          <div class="nested-wrapper">
            <style>.bad { display: none; }</style>
            <script>console.log('head script - remove');</script>
          </div>
        </head>
        <body>
          <div class="app-wrapper">
            <section>
              <script>console.log('body script - preserve');</script>
            </section>
          </div>
        </body>
      </html>
    `;

    const counters: Record<string, number> = {};
    const result = processHtmlReport(rawHtml, counters);

    expect(result.html).not.toContain('head script - remove');
    expect(result.html).not.toContain('.bad');

    expect(result.html).toContain("console.log('body script - preserve');");
  });
  });
});
});
describe('HTML cleaning: stored HTML and size', () => {
  it('keeps entities and quotes as they were written', () => {
    const body = `<body><p title="a &amp; b" data-x='say "hi"'>Par&#225;grafo &lt;b&gt; &nbsp; A & B á</p></body>`;

    const { html } = processHtmlReport(`<html><head></head>${body}</html>`, {});

    // The attribute in single quotes is rewritten with double quotes, so its quotes are escaped
    expect(html).toContain('<p title="a &amp; b" data-x="say &quot;hi&quot;">');
    expect(html).toContain('Par&#225;grafo &lt;b&gt; &nbsp; A & B á</p>');
  });

  it('reports the size of the returned HTML in bytes, not in characters', () => {
    const { html, pageSize } = processHtmlReport('<html><head></head><body><p>ação €</p></body></html>', {});

    expect(pageSize).toBe(Buffer.byteLength(html, 'utf-8'));
    expect(pageSize).toBeGreaterThan(html.length);
  });

  const bodyElements = (document: ReturnType<typeof parseDocument>) =>
    selectAll('body *', document).map((node: any) => `${node.name} ${JSON.stringify(node.attribs)}`);

  it.each(fixtureFiles)('measures the HTML of %s before cleaning as the legacy does', (file) => {
    const raw: string = loadFixture(file).system.page.dom.html;

    const { pageSize, rawPageSize } = processHtmlReport(raw, {});

    expect(rawPageSize).toBe(encodeURI(raw).split(/%..|./).length - 1);
    expect(rawPageSize).toBeGreaterThan(pageSize);
  });

  it.each(fixtureFiles)(
    'cleans only the head of the real page %s',
    (file) => {
      const report = loadFixture(file);
      const raw: string = report.system.page.dom.html;

      const { html } = processHtmlReport(raw, {});
      const cleaned = parseDocument(html);

      expect(selectAll('head script, head style, head noscript', cleaned)).toHaveLength(0);
      // Same line break removal as the pipeline, so only the cleaning is compared
      expect(bodyElements(cleaned)).toEqual(bodyElements(parseDocument(raw.replace(/(\r\n|\n|\r|\t)/gm, ''))));
    },
  );
});
