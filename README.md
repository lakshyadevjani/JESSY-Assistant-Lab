# JESSY — AI-Powered Healthcare & Wellness Assistant

A single-operator academic healthcare and wellness assistant prototype for self-reported vitals, measurement history, wellness sessions, conversational assistance, local voice processing, private record keeping and human-reviewed automation. This release develops the original Jessy Team project while excluding its legacy databases, recordings and credential history.

**Not a medical device, emergency service, autonomous agent, or production-ready service.** No medical diagnosis or clinical scoring is performed.

## Quick start (safe demo)

Requires Node.js 22.12+ (CI uses Node 24). Use a fresh checkout.

```bash
cd Jessy-Personal-Assistant-main/projects/jessy/jessy-ui
npm ci
npm run dev
```

Open the local Vite URL. The default healthcare demo runs entirely in the browser. Save fictional sample vitals, change the history chart metric, export the fictional CSV, preview scripted healthcare-workflow questions, start/finish a wellness timer and prepare, inspect, approve or deny simulated care requests. Refresh or Reset demo clears everything. No real health data, backend, credentials, microphone, AI provider or n8n is used in demo mode.

[Try the public healthcare portfolio demo](https://lakshya-devjani-portfolio.onrender.com/demo/jessy-ai-assistant). The public demo component is shared with the standalone project.

## Hosted healthcare workspace

The Render configuration builds the same React healthcare dashboard with a dedicated Express server and isolated, memory-only SQLite workspaces. It accepts **only preset IDs and workflow commands**: three sample reading presets, four scripted healthcare-workflow questions, and three fixed simulated action types. Vitals history, chatbot responses and one-time action decisions are stored temporarily on the server; CSV export and the wellness timer run in the browser. There is no private operator login, real health input, external AI, voice capture, or webhook dispatch in this public build. Reload starts a new random-token workspace; reset replaces its stored state. Access expires after 30 minutes of inactivity. The server purges expired workspaces on its next API request, and restarts clear all state. Limits: 128 workspaces, 240 API calls/minute shared across visitors, 1 KiB JSON, 40 readings and 20 actions per workspace. The build excludes private operator modules and the server never imports the local API. Free hosting may sleep.

Run the hosted version locally without credentials from the repository root:

```bash
cd Jessy-Personal-Assistant-main/jessy-core/vitals-api
npm ci
cd ../../projects/jessy/jessy-ui
npm ci
VITE_HOSTED_DEMO=1 npm run build
cd ../../../jessy-core/vitals-api
JESSY_PUBLIC_ORIGIN=http://127.0.0.1:5000 PORT=5000 node hosted-server.mjs
```

Use the shell's equivalent environment-variable syntax on Windows. Open http://127.0.0.1:5000. Do not enter real health information. The private operator mode remains separately available locally.

## Private operator mode

In another shell, from the repository root:

```bash
cd Jessy-Personal-Assistant-main/jessy-core/vitals-api
npm ci
cp .env.example .env
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Copy the generated token into the local `JESSY_API_TOKEN` setting (never commit it). Set `FRONTEND_ORIGIN` to the exact displayed UI origin, e.g. `http://localhost:5173` or `http://127.0.0.1:5173`. Run `npm start`. The frontend defaults to `http://127.0.0.1:5000`; an operator may configure `VITE_JESSY_API_URL` before starting Vite. Connect using the token you configured. The token is held only in browser memory; locking or reloading clears it. The API binds to loopback by default.

- **Records:** self-reported measurements, charts, CSV/PNG/PDF export, feedback and local chat/debate histories. Loaded results are bounded (500 vitals and 200 recent chat/debate/feedback records). No clinical thresholds or diagnoses. CSV cells are escaped and formula-like cells neutralized.
- **External AI:** set `JESSY_ENABLE_EXTERNAL_AI=true` and a personal `GROQ_API_KEY` only if you intend to send text to Groq. Per-message consent and optional history consent are separate. The server sends at most ten prior role-separated messages; debate memory is restricted to the exact topic. No model tool calling. Provider failures are errors, not invented AI responses. Provider availability and terms are not validated by fixture tests.
- **Voice:** install and review local FFmpeg, whisper.cpp / Whisper model, and Piper / voice model separately. Configure paths in `.env`. Audio uploads are capped at 10 MiB and processing is time-bounded. The browser stops its microphone tracks, places transcription in a text editor for review, and does not auto-send the recording or transcription to Groq. Voice binaries/models are not bundled or end-to-end validated.
- **n8n:** optional Docker Compose is retained. Pin a reviewed n8n image, create a local owner account, configure 32+ character Header Auth (`X-Jessy-Webhook-Token`) and independently review each workflow. Workflow exports are not present. The webhook endpoint must be a loopback `http://.../webhook/` URL; read operations require the token. Dispatch additionally requires `JESSY_ENABLE_WEBHOOK_ACTIONS=true`. Use only test workflows to avoid unintended real notifications. No direct mutating webhook routes are allowed. A pending request exposes the server-generated fixed test payload and destination; it expires after 15 minutes. Approve or deny explicitly. An HTTP acknowledgement means accepted by the webhook, not downstream delivery; ambiguous failures are recorded as unknown, never automatically retried.

## Architecture

```mermaid
flowchart LR
  D[Browser demo / in-memory fixtures] --> S[Vitals / wellness / scripted action review]
  H[Hosted React healthcare workspace] -->|Preset IDs and session token| E[Separate Express API]
  E --> M[(Temporary in-memory SQLite)]
  B[Private React operator UI] -->|Bearer token| A[Express API / loopback]
  A --> DB[(Private SQLite)]
  A --> P[Consent and action policy]
  P -->|Explicit text consent + enabled| G[Groq API]
  P -->|Explicit review + enabled / test payload| N[Local n8n]
  A --> V[Optional local FFmpeg / Whisper / Piper]
```

## Verification

```bash
# from jessy-core/vitals-api
npm ci
npm test
node --test hosted.test.mjs
npm audit
# from projects/jessy/jessy-ui
npm ci
npm test
npm run lint
npm run build
npm audit
```

Hosted integration checks cover actual Express HTTP requests, SQLite isolation and reset, input rejection, expired tokens, shared request/session limits and one-time simulated decisions. Frontend checks cover sample validation, bounded history, fictional CSV, and one-time action review. Backend tests exercise real isolated SQLite storage, authentication, payload validation, direct-webhook denial, approval state transitions, duplicate approval, expiry, response limits, provider consent and failed dispatch recovery. External providers are represented with test doubles; no real notifications or user data are sent. Missing-model audio and cleanup are covered; actual voice synthesis/transcription and real n8n/Groq integrations require separate setup and validation.

See [security and data boundaries](docs/SECURITY.md).

## Scope and provenance

Originally developed as the Jessy Team academic personal assistant; this independent clean snapshot preserves the original modules and adds a safe healthcare preview, action review, consent and regression tests. Original history is retained privately. Existing database/recordings are intentionally excluded and should never be restored automatically. No open-source license has been added.
