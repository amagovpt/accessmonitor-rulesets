import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import { processEvaluation } from '../src/pipeline/evaluation-processor';
import { generateScore } from '../src/scoring/scoring';
import { QualwebReport } from '../src/types/qualweb';

jest.mock('../src/data/tests-metadata', () => require('./mocks/pipeline.ruleset'));

jest.mock('../src/mappings/ruleset.mapping', () => require('./mocks/pipeline.mapping'));

jest.mock('../src/mappings/custom-ruleset.mapping', () => ({
  CUSTOM_HANDLERS: {}
}));

describe('QualWeb Evaluation Pipeline (Integration)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('Pipeline Completa: Deve processar report com falhas, acumular elementos e calcular score com penalização proporcional',   async () => {
    const mockReport: unknown = {
      system: { page: { dom: { html: '<html><body>...</body></html>' } } },
      modules: {
        'act-rules': {
          assertions: {
            'QW-ACT-R1': {
              metadata: { outcome: 'failed', failed: 4, passed: 6, warning: 0 },
              results: Array(10).fill({ verdict: 'failed' }) 
            }
          }
        }
      }
    };

    const mappingResult = await processEvaluation(mockReport as QualwebReport);

    expect(mappingResult.elementCounters['img']).toBe(10); // baseNode contou os resultados totais
    expect(mappingResult.elementCounters['img_fail']).toBe(4); // incrementElement funcionou
    expect(mappingResult.conformanceResults['RULE_PROP_01']).toBe('10@6.00'); // addResult funcionou

    
    const finalScore = generateScore(mappingResult.conformanceResults, mappingResult.elementCounters);

    // Regra Proporcional formula: max(1, score - (score / base_elements) * errors)
    // max(1, 10 - (10 / 10) * 4) = max(1, 10 - 4) = 6.0
    expect(finalScore).toEqual({"conform": "0@0@0", "score": "6.0", "totalTests": 1});
  });

  it('Pipeline Completa: Deve processar report 100% passed e retornar score 10.0', async () => {
    const mockReport: unknown = {
      system: { page: { dom: { html: '<html></html>' } } },
      modules: {
        'act-rules': {
          assertions: {
            'QW-ACT-R2': {
              metadata: { outcome: 'passed', failed: 0, passed: 1, warning: 0 },
              results: [{ verdict: 'passed' }]
            }
          }
        }
      }
    };

    const mappingResult = await processEvaluation(mockReport as QualwebReport);
    
    // Asserção intermédia
    expect(mappingResult.elementCounters['page_pass']).toBe(1); // markPresent
    expect(mappingResult.elementCounters['page_fail']).toBeUndefined(); // Zero erros

    const finalScore = generateScore(mappingResult.conformanceResults, mappingResult.elementCounters);

    // Validação de Score Perfeito
    expect(finalScore).toEqual( {"conform": "0@0@0", "score": "10.0", "totalTests": 1});
  });
});