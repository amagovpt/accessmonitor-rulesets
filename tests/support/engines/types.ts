export interface EngineResult {
  rules: string[];
  occurrences: Record<string, unknown>;
  elements: Record<string, unknown>;
  conformance: string;
  score: string;
  ruleScores: Record<string, string>;
}
