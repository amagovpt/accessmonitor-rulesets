import { TestKey, TestName } from "../types/rules";
import { TestResult } from "../types/qualweb";
import {
  addResult,
  incrementElement,
  incrementMetric,
  markPresent,
  markPresentMetric,
  registerNode,
} from "./assertion.handler";

export class EvaluationAccumulator {
  readonly elements: Record<string, number> = {};
  readonly results: Record<string, string> = {};
  readonly nodes: Record<string, Object[]> = {};
  readonly metrics: Record<string, number> = {};

  occurrence(test: TestKey, counter: TestName, count: number, evidence: TestResult[] = []): void {
    incrementElement(this.elements, counter, count);
    incrementMetric(this.metrics, test, count);
    addResult(this.results, test);
    registerNode(this.nodes, counter, evidence);
  }

  presence(test: TestKey, counter: TestName, evidence: TestResult[] = []): void {
    markPresent(this.elements, counter);
    markPresentMetric(this.metrics, test);
    addResult(this.results, test);
    registerNode(this.nodes, counter, evidence);
  }

  /** For something missing: the test is detected but no counter grows */
  flag(test: TestKey): void {
    markPresentMetric(this.metrics, test);
    addResult(this.results, test);
  }

  countElements(counter: string, count: number): void {
    incrementElement(this.elements, counter, count);
  }

  addEvidence(key: string, evidence: TestResult[] = []): void {
    registerNode(this.nodes, key, evidence);
  }

  overrideOccurrences(test: TestKey, count: number): void {
    this.metrics[test] = count;
  }

  overrideCounter(key: string, value: number): void {
    this.elements[key] = value;
  }
}
