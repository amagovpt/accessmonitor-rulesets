import { Field } from './compare';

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

export const ACCEPTED: Accepted[] = [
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
