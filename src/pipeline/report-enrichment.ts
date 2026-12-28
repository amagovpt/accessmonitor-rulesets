
import * as htmlparser2 from 'htmlparser2';
import * as CSSselect from 'css-select';
import { DomUtils } from 'htmlparser2';
import { ProcessedHtmlReport } from '../types/rules';

export function processHtmlReport(rawHtml: string, existingElems: Record<string, number>): ProcessedHtmlReport {
  let dom: any = [];

  const handler = new htmlparser2.DomHandler((error, parsedDom) => {
    if (error) {
      throw new Error(`HTML parsing failed: ${error.message}`);
    }
    dom = parsedDom;
  });

  const parser = new htmlparser2.Parser(handler, { decodeEntities: false });
  parser.write(rawHtml.replace(/(\r\n|\n|\r|\t)/gm, ''));
  parser.end();

  const imgCount = CSSselect.selectAll('img', dom).length;
  const areaCount = CSSselect.selectAll('area', dom).length;
  const aCount = CSSselect.selectAll('a', dom).length;
  const formCount = CSSselect.selectAll('form', dom).length;
  const iframeCount = CSSselect.selectAll('iframe', dom).length;
  
  const tables = CSSselect.selectAll('table', dom);
  const tableCount = tables.length;

  const roles = [
    'checkbox',
    'combobox',
    'listbox',
    'menuitemcheckbox',
    'menuitemradio',
    'radio',
    'searchbox',
    'slider',
    'spinbutton',
    'switch',
    'textbox',
  ];

  const labelSelector = 'input, select, textarea, ' + roles.map((r) => `[role="${r}"]`).join(', ');
  const labelCount = CSSselect.selectAll(labelSelector, dom).length;

  const ehandlerSelector = '*[onmousedown], *[onmouseup], *[onclick], *[onmouseover], *[onmouseout]';
  const ehandlerCount = CSSselect.selectAll(ehandlerSelector, dom).length;

  // Cleaned only after counting: the legacy counts the original HTML
  CSSselect.selectAll('head script, head style, head noscript', dom)
    .forEach((node: any) => DomUtils.removeElement(node));

  const domCounters = {
    img: imgCount,
    area: areaCount,
    inpImg: aCount,
    form: formCount,
    iframe: iframeCount,
    tableData: tableCount,
    tableLayout: tableCount,
    tableComplex: tableCount,
    label: labelCount,
    ehandler: ehandlerCount,
  };

  for (const key in domCounters) {
    existingElems[key] ??= domCounters[key as keyof typeof domCounters];
  }

  // Parsed without decoding entities, so they must not be encoded again
  const sanitizedHtml = DomUtils.getOuterHTML(dom, { decodeEntities: false });
  const pageSize = calculatePageSize(sanitizedHtml);

  return { html: sanitizedHtml, pageSize, rawPageSize: calculatePageSize(rawHtml) };
}

/**
 * Merges extracted element counters into the target record.
 * Only fills in values for keys that do not already exist in the target.
 */

export function mergeElementCounters(
  target: Record<string, number>,
  extracted: Record<string, number>
): void {
  for (const [key, value] of Object.entries(extracted)) {
    target[key] ??= value;
  }
}


/**
 * Calculates HTML page size from encoded content
 * @param html - Raw HTML content
 * @returns Size in encoded URI characters
 */
export function calculatePageSize(html: string): number {
  if (!html || typeof html !== "string") return 0;
  return new TextEncoder().encode(html).length;
}