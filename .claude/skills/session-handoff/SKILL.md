---
name: session-handoff
description: Close a substantial Claude Code work session by updating durable project memory, test results, decisions, blockers, and the next tasks.
---

# Session Handoff Workflow

1. Review the actual diff and repository status.
2. Summarize completed work and exact files changed.
3. Record test commands and pass/fail/not-run status accurately.
4. Update `docs/PROJECT_STATUS.md` with current phase, completed items, blockers, and the next three tasks.
5. Update `docs/TECHNICAL_DECISIONS.md` for accepted/rejected architecture decisions.
6. Update `docs/ROADMAP.md` if scope or sequence changed.
7. Update domain, security, or feature docs when their contracts changed.
8. Record unresolved assumptions and risks explicitly.
9. Do not write secrets, real personal financial records, or unnecessary user data into project memory.
10. Leave a short handoff summary that a new session can act on immediately.
