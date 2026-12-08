<p align="center">
  <img src="public/images/wasl-logo.png" alt="WASL logo" width="180">
</p>

<h1 align="center">وصل — WASL</h1>

<p align="center"><strong>One support journey, one Case Passport — across every organization involved.</strong></p>

<p align="center">
  🌐 <a href="https://wasl-tau-ivory.vercel.app"><strong>Live website</strong></a>
  &nbsp;·&nbsp;
  ▶️ <a href="https://wasl-tau-ivory.vercel.app/demo"><strong>Interactive demo</strong></a>
  &nbsp;·&nbsp;
  🎬 <a href="media/WASL-Video.mp4"><strong>Demo video</strong></a>
  &nbsp;·&nbsp;
  📦 <a href="https://github.com/Aljawharah46/WASL">Source code</a>
</p>

<p align="center">
  <sub>Telethon hackathon prototype · Arabic-first (RTL) with English · all organizations, people, cases and figures are fictional</sub>
</p>

---

## Contents

- [Overview](#overview)
- [Problem and solution](#problem-and-solution)
- [Key features](#key-features)
- [Portals](#portals)
- [Case Passport and cross-organization collaboration](#case-passport-and-cross-organization-collaboration)
- [WASL Intelligence (proposed premium offering)](#wasl-intelligence-proposed-premium-offering)
- [Try the demo](#try-the-demo)
- [Architecture and technology](#architecture-and-technology)
- [Repository structure](#repository-structure)
- [Run it locally](#run-it-locally)
- [Environment variables](#environment-variables)
- [Deployment](#deployment)
- [Prototype limitations and simulated data](#prototype-limitations-and-simulated-data)

## Overview

**WASL (وصل)** is a support-orchestration layer for telecom services in Saudi Arabia. It connects
customers, service providers, infrastructure providers, mediation (intermediary) platforms,
institutional customers such as hospitals and government entities, WASL operations and the regulator
around a single shared record, the **Case Passport**, so a customer never has to explain the same
problem twice and every organization can see who owns the case, what has been done and what is late.

This repository contains a working, browser-based **prototype** of the full journey, from an Arabic
voice or text conversation with the assistant to collaboration between organizations and regulatory
oversight, plus **WASL Intelligence**, a proposed premium layer for predictive risk assessment,
economic impact and preventive coordination.

## Problem and solution

**The problem.** When a telecom service fails, the customer often contacts several parties (their
provider, an infrastructure operator, a mediation platform) and repeats the same story to each.
Responsibility moves between organizations without a shared record. Deadlines restart, nobody
clearly owns the case, and the regulator only sees the problem once it has already escalated.
Institutions that depend on connectivity, such as hospitals, also have no early view of risks that
could interrupt critical services.

**The proposed solution.** WASL provides:

1. **A guided intake.** An Arabic/English assistant (text or voice) collects the details once and
   produces a summary that the customer reviews and approves.
2. **One Case Passport.** A single case ID with an append-only history that every involved
   organization works on, so ownership, collaboration, transfers and deadlines stay visible.
3. **Transparent routing and escalation.** Rule-based priority and routing, collaboration tasks
   between organizations, and automatic escalation of overdue cases to the regulator.
4. **Oversight.** Regulator dashboards with an interactive map, alerts, rankings, reports and
   review queues.
5. **WASL Intelligence (proposed premium).** Explainable risk forecasts, scenario-based economic
   impact estimates and preventive verification requests between an institution and its provider.

## Key features

- **Smart assistant (text and voice).** Collects one detail at a time and never invents values. It
  uses Google Gemini when configured, with validated structured output, and otherwise falls back to
  a rule-based engine. Voice uses ElevenLabs speech-to-text and text-to-speech when configured,
  otherwise the browser's Web Speech API.
- **Summary review and approval.** Every field is editable, the summary can be read aloud, and it
  is approved by button or an explicit spoken confirmation. No case exists before approval, and
  duplicate approvals are blocked.
- **Case Passport.** Unique `WSL-#####` ID, journey timeline, unified history, collaboration log,
  PDF export and QR code.
- **Organization workflow.** Accept or reject (with a reason), start processing, customer-visible or
  internal updates, collaboration requests, scope-review requests, and completion (blocked while
  mandatory tasks are open).
- **Routing review and escalation.** Inconclusive routing goes to WASL operations for human review.
  Per-priority deadlines, warnings and automatic escalation to the regulator.
- **Shared incidents.** Similar complaints across regions are clustered into a shared incident with
  a combined-impact view.
- **Regulator oversight.** KPIs, an interactive map of Saudi regions with filters, alerts, an
  organization ranking, reports, a review and escalation queue, and a read-only case register.
- **WASL Intelligence.** Predictive risk assessment, economic impact analysis, weather-driven
  hazard windows and preventive coordination (see [below](#wasl-intelligence-proposed-premium-offering)).
- **Accessibility.** RTL-first with an English/LTR switch, an accessibility panel (larger text,
  high contrast, reduced motion), skip link, focus management, keyboard-operable tabs, `aria-live`
  announcements and 44 px touch targets.
- **Demo mode.** An isolated, per-tab fictional session with fixed demo roles, a presenter panel,
  and a scripted voice conversation that plays pre-recorded audio.

## Portals

| Portal | Who | Main paths | What they do |
|---|---|---|---|
| **Individuals (customer)** | A residential/mobile customer | `/app` | Assistant (text and voice), summary review, own cases and Case Passports |
| **Service provider** | e.g. *Sahab Telecom* | `/org` | Case inbox, case handling, collaboration tasks, WASL Intelligence |
| **Infrastructure provider** | e.g. *Rakeezah* | `/org` | Same organization portal, scoped to its own cases |
| **Intermediary (mediation platform)** | e.g. *Rabet* | `/org` | Collaborates on cases it is invited to, within intermediary limits |
| **Institutional provider** | e.g. *Ofuq Network* (serves the hospital) | `/org/intelligence` | Receives and answers preventive verification requests |
| **Enterprise & government (institutional)** | e.g. a government hospital | `/government` | Institutional cases, site risk map, WASL Intelligence |
| **WASL operations** | WASL staff | `/regulator` | Routing and scope review, shared incidents, incident monitoring |
| **Regulator** | Regulatory reviewer | `/regulator` | Overview, map, alerts, ranking, reports, escalation review, intelligence |

All organizations and people are fictional. Organizations only see cases they are involved in, and
customer data is masked for them.

## Case Passport and cross-organization collaboration

- **One record, many organizations.** The Case Passport carries the approved summary, priority,
  owner, deadline and an **append-only history**. Every action (acceptance, update, transfer,
  collaboration task, review decision, escalation) is logged once and shown to each party
  according to its permissions.
- **Ownership is never lost.** A proposed transfer is stored separately and the current owner stays
  accountable until the receiver accepts. The case ID, history and **original deadline** are
  kept; deadlines do not reset when a case moves.
- **Collaboration tasks.** The owning organization can request help from another organization,
  for example an intermediary reconciling a duplicate charge. WASL routes the request, ownership
  does not move, and mandatory tasks must be completed before the case can be closed.
- **Human review where rules are not conclusive.** Repeated rejections or unclear scope go to WASL
  operations, which decide with a written justification. The regulator reviews escalations.

## WASL Intelligence (proposed premium offering)

WASL is designed as a **freemium B2B** model:

- **WASL Core (free, always on):** case management, assistant, Case Passport, routing,
  collaboration, deadline monitoring and **detected** incident management.
- **WASL Intelligence (proposed premium subscription for organizations):** forecasts, economic
  impact estimates, weather-driven risk and preventive recommendations.

In this prototype the plan table is **demo data**. There is no payment, billing or subscription
system. The hospital and its institutional provider are shown with Intelligence enabled, and other
organizations see a preview.

**Predictive risk assessment.** An explainable, rule-based engine (`src/services/intelligence/`)
produces risk levels (low, watch, elevated, high) from rule points, **not probabilities**:

- *Incident escalation*: each region compared with its own synthetic hourly baseline (ratio,
  growth, spread, severity).
- *SLA breach risk*: stage-aware remaining time versus the deadline, using synthetic stage durations.
- *Weather-driven risk*: hourly forecasts at institutional sites compared with **prototype
  thresholds** (not official warning criteria) and matched only against plausible site
  vulnerabilities. Weather alone never counts as evidence of an outage.
- *Institutional operational risk*: site criticality, exposure, backup readiness, provider
  history and contract SLA.

Forecasts are always kept separate from **detected** facts (open incidents, missed deadlines).

**Economic impact.** Scenario estimates of potential exposure for disruptions of 1, 4, 8 or 24 hours,
comparing current readiness, a working backup and no backup. Results come from **editable,
illustrative assumptions** shown in the UI ("How are these figures calculated?"). They are
scenario figures, **not** expected losses or guaranteed savings, and overlapping risks on the same
site are counted once.

**Preventive coordination.** Before a forecast risk window, an institution can send its contracted
provider a **preventive verification request**, for example to check the backup link or prepare a
field team. The provider reviews it and reports whether preventive action was taken. This creates
no outage case and starts no deadline, and nothing counts as done until the provider reports it.

**Weather data.** Live forecasts come from **Open-Meteo** (no API key). Only rounded site
coordinates are sent, and results are cached with a stale fallback. A **severe-weather simulation**
toggle provides a fixed, clearly labelled "simulated" scenario for demonstrations.

## Try the demo

1. Open **<https://wasl-tau-ivory.vercel.app/demo>**. The page lists ready-made links per role and is
   QR-friendly.
2. Each link opens an **isolated demo session for one fixed fictional role in that browser tab**.
   Demo data lives in the tab's `sessionStorage`, so it never mixes with other tabs or the normal
   prototype data.
3. Use the **demo banner** at the top (fictional-data notice) and **"أدوات العرض" (Demo tools)** to
   switch roles, open a case, or **reset** the demo.

Suggested walkthrough:

| Step | Role | Where |
|---|---|---|
| 1. Scripted voice conversation (pre-recorded ElevenLabs audio, no API calls) | Individuals | Voice assistant — scripted for recording |
| 2. Review and approve the summary, which creates the Case Passport | Individuals | Summary review |
| 3. Case Passport timeline and collaboration log | Individuals | Case Passport WSL-24817 |
| 4. Provider and intermediary collaborating on the same case | Provider, then Intermediary | WSL-24817 — collaboration |
| 5. Hospital intelligence: risk map, weather windows, economic impact | Enterprise & government | WASL Intelligence |
| 6. Send a preventive verification request | Enterprise & government | WASL Intelligence |
| 7. Provider reviews it and reports the action taken | Institutional provider | WASL Intelligence |
| 8. Oversight dashboard and interactive map | Regulator | Overview / Map |

Direct links use the form `/<path>?demo=1&role=<role>&lang=ar`. Roles are `customer`, `provider`,
`intermediary`, `infrastructure`, `hospital-provider`, `government`, `operations` and `regulator`.
The URL can only choose one of these fixed role keys, never a user ID.

**Normal (non-demo) sign-in** is also available with fictional accounts. The password for all of
them is `demo1234` (see `src/data/orgs.ts`).

| Portal | Account |
|---|---|
| Customer: `/login` | `customer@wasl.demo` |
| Organizations: `/org/login` | `ops@sahab.demo`, `noc@nitaq.demo`, `agent@rabet.demo`, `care@ofoq.demo`, `care@madar.demo` |
| Staff oversight: `/cst-portal` (not linked publicly, `noindex`) | `ops@wasl.demo`, `supervisor@regulator.demo` (simulated one-time code shown on screen) |

## Architecture and technology

```
Browser (React SPA, Arabic RTL / English)                 Vercel serverless functions (api/*.ts)
 ├─ Portals: individuals · organizations · government      ├─ POST /api/assistant      → Google Gemini (optional)
 │           · WASL operations · regulator                 ├─ POST /api/speech-to-text → ElevenLabs STT (optional)
 ├─ Service layer (src/services) — replaceable contracts   ├─ POST /api/text-to-speech → ElevenLabs TTS (optional)
 │   mock lifecycle, routing, auth, assistant, intelligence├─ GET  /api/weather        → Open-Meteo (no key)
 ├─ One shared store (useSyncExternalStore) + persistence  └─ GET  /api/status         → which services are configured
 │   localStorage (prototype) / sessionStorage (demo mode)      API keys live only here, never in the browser
 └─ Static assets: fonts, images, pre-recorded demo audio
```

- **Pure, deterministic logic.** Case lifecycle (`services/mock/caseOps.ts`) and the intelligence
  engine (`services/intelligence/engine.ts`) are pure functions of the state. The engine uses no
  randomness and no hidden network calls; weather is fetched separately and passed in.
- **Event-sourcing style history.** Every action appends a `CaseEvent`. Histories, metrics and
  dashboards are derived from cases and events.
- **Integration points.** `services/contracts.ts` defines replaceable interfaces (storage, auth,
  assistant, voice, routing, notifications, cases), and `services/index.ts` is where a production
  backend would replace the mocks.
- **AI safety rails.** The application, not the model, decides when enough information has been
  collected, and only the customer's explicit approval creates a case. Server-side rate limits,
  origin checks and quota fallbacks protect paid credits.

**Stack:** React 19 · TypeScript (strict) · Vite 8 · Tailwind CSS v4 · React Router 7 · Leaflet and
React-Leaflet (site risk map) · d3-geo (Saudi regions map) · Lucide icons · IBM Plex Sans Arabic
(bundled offline) · jsPDF, html2canvas and qrcode.react (Case Passport export) · `@google/genai`
(server-side only) · Vercel (static hosting and serverless functions).

## Repository structure

```
api/                 Vercel serverless functions (assistant, speech-to-text, text-to-speech, weather, status)
server/              Server-only code shared by api/ and the Vite dev server (config, Gemini, ElevenLabs, weather, HTTP helpers)
shared/              Code shared by browser and server (complaint fields/validation, weather types)
public/
  demo-audio/        Pre-recorded ElevenLabs clips + manifest for the scripted demo conversation (required)
  geo/               Saudi Arabia administrative regions (GeoJSON) for the regulator map
  images/            Logo, symbol and page imagery
scripts/             Offline tests (test-ai, test-intelligence, test-demo), live weather check, one-time demo-audio generator
src/
  app/               Routes, preferences (language, accessibility), auth provider
  layouts/           Portal shells and route guards
  pages/             home/, auth/, customer/, org/, gov/, regulator/, demo/, shared/
  components/        ui/, case/ (Passport, history), intelligence/, charts/, voice/, ai/, a11y/, brand/, demo/
  services/          contracts + registry, mock/ (lifecycle, routing, auth), assistant/, ai/, intelligence/
  data/              Fictional organizations, users, seed cases; intelligence/ synthetic profiles and assumptions
  demo/              Demo mode (fixed roles, isolated session, directory, scripted conversation, recorded voice)
  store/             Shared state, persistence, migration, cross-tab sync
  lib/, hooks/, types/
WASL_Presentation.pdf  Original concept presentation (source of the brand artwork)
vercel.json            SPA rewrites, function settings, noindex headers for demo/portal routes
```

## Run it locally

Requirements: **Node.js 20.19+ or 22.12+** (Vite 8) and npm.

```bash
git clone https://github.com/Aljawharah46/WASL.git
cd WASL
npm ci --ignore-scripts
npm run dev            # http://localhost:5173  (demo: http://localhost:5173/demo)
```

> On Windows PowerShell, use `npm.cmd` (e.g. `npm.cmd ci --ignore-scripts`). No execution-policy change is needed.

| Command | Purpose |
|---|---|
| `npm run dev` | Development server (also serves `/api/*` locally) |
| `npm run typecheck` | Strict TypeScript checks (browser and server) |
| `npm run test:ai` | Assistant tests with mocked providers (no network, no keys) |
| `npm run test:intelligence` | Risk engine, economics and coordination tests (offline) |
| `npm run test:demo` | Demo-mode isolation tests (offline) |
| `npm run build` | Typecheck + production build into `dist/` |
| `npm run preview` | Serve the production build |
| `npm run check:weather` | Optional live check of the Open-Meteo integration (network) |

**No API keys are required.** Without keys the full prototype works. The rule-based assistant and
the browser's speech services are used, the scripted demo plays its pre-recorded audio, and weather
comes from the keyless Open-Meteo service (or the simulation toggle).

## Environment variables

AI services are optional and **server-side only**. Copy the template and add your own values:

```bash
cp .env.example .env.local          # PowerShell: Copy-Item .env.example .env.local
```

| Variable | Purpose |
|---|---|
| `GEMINI_API_KEY` | Google AI Studio key for the assistant (optional) |
| `GEMINI_MODEL` | Gemini Flash / Flash-Lite model name (see `.env.example`) |
| `ELEVENLABS_API_KEY` | ElevenLabs key restricted to Speech-to-Text and Text-to-Speech (optional) |
| `ELEVENLABS_VOICE_ID` | Voice used for spoken replies |
| `ELEVENLABS_STT_MODEL`, `ELEVENLABS_TTS_MODEL` | Model names (defaults in `.env.example`) |
| `AI_RATE_PER_MINUTE`, `AI_RATE_PER_DAY`, `AI_GLOBAL_PER_DAY`, `AI_ALLOWED_ORIGINS` | Optional abuse and cost limits |

- `.env.local` and all other `.env.*` files except `.env.example` are **git-ignored**. Never commit
  real keys or paste them into issues or chats.
- **Never prefix these with `VITE_`.** That would embed them in the public browser bundle.
- `GET /api/status` reports only which services are configured (true/false), never key values.
- On Vercel, set the same variables under *Project → Settings → Environment Variables*.

## Deployment

The production site is deployed on **Vercel** from the `main` branch:
**<https://wasl-tau-ivory.vercel.app>**. `vercel.json` rewrites all non-`/api` paths to the SPA so
deep links and refreshes work, sets a 30 s limit for the serverless functions, and marks the demo,
portal and staff routes `noindex`.

## Prototype limitations and simulated data

This is a hackathon **prototype**, not a production system. To be explicit:

- **Fictional data.** All organizations (e.g. Sahab, Rabet, Rakeezah, Ofuq Network), people,
  hospitals, cases, sites and figures are fictional. No real provider, regulator or hospital is
  integrated, and no partnership or regulatory approval is implied.
- **No production security.** Sign-in uses demo accounts with plain demo passwords stored in the
  browser, and one-time codes are shown on screen. Permissions are enforced in the client service
  layer only. A production system would need national SSO / MFA, server-side authorization and a
  real database.
- **Browser storage instead of a backend.** State lives in `localStorage` (or `sessionStorage` in
  demo mode). There is no real SMS, email or push notification.
- **Predictions are illustrative.** Risk levels are explainable rule points built on **synthetic**
  histories, site profiles and stage durations. They are **not probabilities**, have **not been
  validated** against real outcomes, and make no accuracy claim. Weather thresholds are prototype
  values, not official warning criteria.
- **Economic figures are scenarios.** They are computed from editable illustrative assumptions and
  are not measured losses, expected losses or guaranteed savings.
- **Deadlines are demo settings.** Priority deadlines (e.g. 4 h / 24 h / 72 h) are not official SLAs.
- **Premium plan is a concept.** WASL Intelligence entitlements are a demo table, with no pricing,
  billing or subscription system.
- **AI services are optional and may fall back.** When Gemini or ElevenLabs are not configured,
  unavailable or out of quota, the app uses the rule-based assistant and browser speech and labels
  this in the UI. The scripted demo conversation uses audio clips generated once in advance.

---

<p align="center"><sub>WASL · وصل — built for the Telethon hackathon. Prototype with fictional data only.</sub></p>
