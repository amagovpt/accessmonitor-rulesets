import { TestColorsRegistry } from '../types/rules';
import { ruleset } from './tests-metadata';

const resultColorMap = {
  'passed': 'G',
  'failed': 'R',
  'warning': 'Y'
} as const;

export const testColors: TestColorsRegistry = Object.keys(ruleset).reduce((acc, key) => {
  const result = ruleset[key as keyof typeof ruleset]?.result;
  acc[key as keyof TestColorsRegistry] = resultColorMap[result as keyof typeof resultColorMap] || 'G';
  return acc;
}, {} as TestColorsRegistry);
