---
paths:
  - "src/**/finance/**"
  - "src/**/budget/**"
  - "src/**/debt/**"
  - "src/**/savings/**"
  - "src/**/planning/**"
  - "**/*money*"
  - "**/*currency*"
---

# Financial Data Rules

- Use explicit currency and units. Never pass an unlabelled amount through a public API.
- Do not use binary floating point for authoritative currency calculations.
- Keep calculations in a shared deterministic domain module, not in UI components.
- Document rounding, date, compounding, and payment-allocation conventions.
- Include reference fixtures and edge-case tests for every financial calculation.
- Do not count transfers between a user's own accounts as income or expense.
- Make assumptions visible to users and distinguish forecasts from actuals.
- Do not use an LLM to calculate or mutate financial totals.
