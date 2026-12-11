---
name: test-release
description: Perform an independent QA, security-aware verification, and release-readiness review for a feature or application release.
---

# Test and Release Workflow

1. Read acceptance criteria and identify critical user journeys.
2. Inspect the changed files and tests; do not rely only on the implementer's summary.
3. Run unit tests, reference calculation fixtures, integration tests, and end-to-end tests available in the repository.
4. Test authorization denial, invalid inputs, empty states, and revoked permissions.
5. Verify mobile/responsive behavior and accessibility for changed screens.
6. Inspect migrations, environment configuration, logs, and secret exposure without printing secret values.
7. Record exact commands and results. Separate not-run from failed.
8. Rank defects by severity and user/data impact.
9. Recommend GO, NO-GO, or GO WITH EXPLICIT LIMITATIONS.
10. Never approve a release with unresolved critical money-calculation, data-isolation, or credential-exposure defects.

Do not deploy or change production data as part of this review unless explicitly authorized.
