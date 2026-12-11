---
name: feature-delivery
description: Implement an approved feature as a complete vertical slice, from migration and domain logic through API, UI, tests, documentation, and handoff.
---

# Feature Delivery Workflow

1. Read the approved feature spec and project docs.
2. Inspect the codebase and identify the smallest complete vertical slice.
3. State the implementation plan, files likely to change, and verification commands.
4. Delegate targeted read-only reviews to specialists; avoid overlapping edits.
5. Implement schema/migration, domain service, server/API, UI, and tests in cohesive increments.
6. Keep calculations out of components and authorization out of client-only checks.
7. Add loading, empty, error, validation, permission-denied, and mobile states.
8. Run focused tests after each meaningful change; then run lint, type check, and build where available.
9. Ask QA and security reviewers to inspect sensitive or high-risk changes.
10. Fix confirmed defects and rerun affected tests.
11. Update docs, project status, and technical decisions.
12. Report what changed, what passed, what was not tested, and the next action.

Do not silently broaden the scope. Do not claim completion when tests fail or were not run.
