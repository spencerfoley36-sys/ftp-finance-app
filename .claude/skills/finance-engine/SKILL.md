---
name: finance-engine
description: Design, implement, or audit deterministic personal-finance calculations such as budgets, cash flow, savings, debt payoff, home purchase, and family planning.
---

# Financial Calculation Workflow

1. Read `docs/FINANCIAL_DOMAIN.md` and any detailed calculation specification.
2. Define exact terms; do not use ambiguous labels such as “interest” without specifying rate type and period.
3. Define input types, units, currencies, date conventions, required/optional values, and validation.
4. Write the algorithm in plain language before coding.
5. Specify precision, rounding, timing, compounding, payment allocation, and treatment of edge cases.
6. Create independently hand-checked example fixtures.
7. Implement pure deterministic domain functions. Keep UI formatting separate.
8. Add tests for normal, boundary, invalid, and adversarial cases.
9. Compare implementation output to independent fixtures and explain any discrepancy.
10. Document assumptions and limitations next to the calculation contract and in the UI.

Rules:
- No authoritative money calculations using binary floating point.
- No LLM as calculator.
- No silent assumptions.
- No guarantee language for projections.
- Do not mix currencies without explicit conversion methodology.
