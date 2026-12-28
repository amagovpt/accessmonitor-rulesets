import { TestDefinition } from "../types/rules";

// TODO: "true" and "fals" rules use the positions in `dis` (0 to 4) instead of its digits, so the severities
// are ignored: any 5-digit `dis` weighs 9 * trust. Kept to match the legacy scores.
export class RuleWeight {
  private constructor(readonly value: number) {}

  static of(rule: TestDefinition): RuleWeight {
    const dis = String(rule.dis || "");
    const usesDigits = rule.type === "decr" || rule.type === "prop";
    const severities = usesDigits ? [...dis].map(Number) : [...dis].map((_, position) => position);

    return new RuleWeight(
      severities
        .filter((severity) => severity > 1)
        .reduce((weight, severity) => weight + Number(rule.trust) * severity, 0),
    );
  }
}
