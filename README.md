# LogicDiff — AI-Native Digital Hardware IDE

**"Cursor for Digital Circuits"** — an instrument-grade digital logic and modular 8-bit CPU hardware IDE built for the **AWS Amplify Your Ideas** hackathon.

- **Live URL:** *(Pending `aws amplifygen3 deploy` — see Deployment below)*
- **License:** [MIT](./LICENSE)

## Architecture

```mermaid
flowchart LR
  U["Browser / PWA (Zero-Login Guest Workbench)"] --> RF["Next.js 16 + React Flow + ELKjs"]
  RF --> SIM["Deterministic 4-State Simulator (0/1/X/E)"]
  RF --> SC["Universal Signal Scope (SVG Waves + Hex Buses + Telemetry)"]
  RF -->|"/api/agent/chat"| BR["Amazon Bedrock (Converse API + Tools)"]
  RF -->|"/api/vision-import"| S3["Amazon S3 (<=5MB PNG/JPEG/WebP)"]
  S3 --> BR
  RF -->|"/api/projects (Optional Auth)"| PG["Amplify Gen 3 Managed Postgres + PostgREST"]
  PG --> BA["Better Auth (Optional Sign-In)"]
```

## Key Features
- **Deterministic 4-State Engine (`0`, `1`, `X`, `E`)** with cycle guard & bus contention detection
- **44+ Components** across **8 collapsible accordions** (`ALU8`, `NET` wireless tunnels, `RAM`/`ROM`, `SR`/`T-FF`, `Control Unit`, `Package as Custom IC`)
- **Universal Signal Scope:** Stepped SVG square waves, hex bus ribbons, `3.3V / 5.0V` rail telemetry, `Sweep Inputs`, `Watch in Scope` (`+W`), and `Explain Waveform`
- **Cursor-style AI Agent Chatbot:** Co-Engineer vs. Socratic Tutor modes, inline action cards, verified visual diffs (`Verified: X/Y pass`), English + Hinglish support
- **Photo-to-Circuit Modal:** Built-in `Sample Whiteboard Sketch` preview, scan-line animation, ELKjs orthogonal layout, amber low-confidence confirmation
- **Exports & Editing:** Synthesizable **Verilog (`.v`)**, **SVG (`.svg`)**, **Netlist (`.json`)**, 25-step **Undo/Redo**, **Copy/Paste (`Cmd/Ctrl+C/V`)**, **RAM/ROM Hex Editor** with live `PC` row highlight
- **Zero-Login Judge Sandboxes:** Opens directly into `Broken 4-Bit Adder`, `Live 8-Bit CPU`, and `Sample Whiteboard Sketch`

## Local Setup

```bash
npm install
cp .env.example .env.local   # Optional: app works offline/local-fallback without AWS keys
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Build & Typecheck

```bash
npx tsc --noEmit && npm run build
```

## Deploy to AWS Amplify Gen 3

1. Install AWS CLI & configure your AWS IAM credentials (`aws configure`).
2. Enable **Amazon Nova Pro** (or Claude) model access in the **Amazon Bedrock Console**.
3. Apply [`amplify/schema.sql`](./amplify/schema.sql) to your **Managed PostgreSQL** instance (includes RLS policies).
4. Set server-side env vars from [`.env.example`](./.env.example) in **Amplify Console → Environment variables**.
5. Deploy:
   ```bash
   aws amplifygen3 deploy
   ```
   *(All `/api/*` routes bypass the PWA service worker cache and run safely server-side.)*
