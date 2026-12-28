import { processEvaluation } from '../../../src/pipeline/evaluation-processor';
import { EngineResult } from './types';

export async function runAccessMonitor(evaluation: any): Promise<EngineResult> {
  const result = await processEvaluation(structuredClone(evaluation));

  return {
    rules: Object.keys(result.conformanceResults).sort(),
    occurrences: result.rulesOccurrences,
    elements: result.elementCounters,
    conformance: result.scoreDetails.conform,
    score: result.scoreDetails.score,
    ruleScores: result.conformanceResults,
  };
}
