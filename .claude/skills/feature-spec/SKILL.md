---
name: feature-spec
description: Turn a requested app capability into a build-ready feature specification with user stories, flows, data, permissions, financial rules, edge cases, and acceptance tests.
---

# Feature Specification Workflow

1. Read the feature context, current status, and architecture decisions.
2. State the user problem and the outcome the feature should enable.
3. Define in-scope behavior and explicit non-goals.
4. Map the main user flow, alternate flows, and failure states.
5. Identify required data, ownership, retention, and sharing behavior.
6. Identify financial calculations. For each, specify inputs, formula, rounding, dates, assumptions, and test fixtures. Ask the financial-domain engineer to review.
7. Identify sensitive data and trust boundaries. Ask the security reviewer to review when relevant.
8. Define acceptance criteria that can be objectively tested.
9. List dependencies, migrations, telemetry needs, accessibility requirements, and documentation changes.
10. Break into small vertical slices and recommend an implementation order.

Output a compact spec saved under `docs/features/<feature-name>.md`. Do not write application code during specification unless the user explicitly asks for a prototype.
