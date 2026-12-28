---
"@a12e/accessmonitor-rulesets": minor
---

Align the engine with the legacy scoring.

**Breaking:** `processEvaluation` is now async, callers must `await` it.

- Scores differ from 2.0.0: rule weights are read as the legacy does, and `title_02` lost a trailing space in `dis`.
- New `html.hash`: XXH64 of the HTML before cleaning.
- New `html.rawPageSize`: size of the HTML before cleaning; `html.pageSize` is the size after it.
- `script`, `style` and `noscript` are removed from anywhere inside `<head>`, keeping the original entity encoding.
- Fixed `heading_04` occurrences and the `h1` counter.
