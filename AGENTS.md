<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## LogicDiff Project Conventions

- Follow the 5-Phase Execution Protocol; stop and verify (`npx tsc --noEmit && npm run build`) after each phase.
- `@xyflow/react` v13.1.0 is installed: use `changes.applyTo(items)` instead of removed v12 `applyNodeChanges` / `applyEdgeChanges`.
- Preserve Precision Paper (Light default) / Matte Charcoal (Dark) CSS tokens in `src/app/globals.css`; avoid pure `#000000` and neon glows.
- Keep zero-login guest workbench access on `/` and ensure pure SVG/DOM rendering (no heavy WebGL).
- **Current Progress:** Complete — All 5 phases + Sprint 1 (EDA essentials) + AI Agent Chatbot (`/api/agent/chat`) + Sprint 2 (8 collapsible accordions, 42 simulatable components) + Sprint 3 (Property Inspector `Inspect` tab). Verified via `tsc --noEmit && next build`.

