export { ruleset } from './data/tests-metadata';
export { testColors } from './data/test-colors';
export { techniques } from './data/techniques';
export { successCriteria } from './data/success-criteria';
export { generateScore } from './scoring/scoring';
export type { TestDefinition } from './types/rules';
export  type {  RuleConfig} from './mappings/ruleset.mapping';
export {DOMAIN_MAPPING} from './mappings/ruleset.mapping';
export type { EvaluationProcessingResult, RuleMetrics } from './pipeline/evaluation-processor'
export { processEvaluation,  } from './pipeline/evaluation-processor';
export { getRuleMetadata } from './data/rule-repository';
import ptRaw from '../locale/pt.json';
import enRaw from '../locale/en.json';
import { Translations, Translation } from './types/rules';

const pt = ptRaw satisfies Translation;
const en = enRaw satisfies Translation;

export const translations: Translations = { pt, en };
