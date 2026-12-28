export interface EngineResult {
  rules: string[];
  occurrences: Record<string, unknown>;
  elements: Record<string, unknown>;
  conformance: string;
  score: string;
  /** Per rule "score@contribution" */
  ruleScores: Record<string, string>;
}
