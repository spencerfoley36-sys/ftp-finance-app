#!/usr/bin/env bash
set -euo pipefail

required=(
  "CLAUDE.md"
  "MASTER_BUILD_PROMPT.md"
  "docs/PRODUCT_VISION.md"
  "docs/ROADMAP.md"
  "docs/PROJECT_STATUS.md"
  ".claude/agents/finance-product-architect.md"
  ".claude/agents/ux-product-designer.md"
  ".claude/agents/fullstack-app-engineer.md"
  ".claude/agents/financial-domain-engineer.md"
  ".claude/agents/security-privacy-reviewer.md"
  ".claude/agents/qa-release-engineer.md"
  ".claude/skills/product-discovery/SKILL.md"
  ".claude/skills/feature-delivery/SKILL.md"
  ".claude/skills/session-handoff/SKILL.md"
)

missing=()
for item in "${required[@]}"; do
  [[ -f "$item" ]] || missing+=("$item")
done

if ((${#missing[@]})); then
  printf 'Agent kit is incomplete. Missing files:\n'
  printf ' - %s\n' "${missing[@]}"
  exit 1
fi

printf 'Agent kit structure looks good.\n'
printf 'Project root: %s\n' "$PWD"
printf 'Next step: open Claude Code here and run MASTER_BUILD_PROMPT.md.\n'
