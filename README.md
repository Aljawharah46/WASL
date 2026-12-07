# وصل — WASL · Functional Hackathon Prototype

> **رحلة دعم متكاملة** — A unified support-journey orchestration layer that connects telecom
> service providers, mediation platforms, customers, WASL operations and the regulator around a
> single **Case Passport**, so the customer never has to explain the same problem twice.

This is a **prototype**. All organizations, people, cases and figures are **fictional**.
It does not represent an official integration, regulatory approval, production security,
or measured performance improvements.

---

## 1. Run it

Requirements: Node.js 20+ (Windows PowerShell users: use `npm.cmd`, no execution-policy change needed).

```powershell
npm.cmd install --ignore-scripts
npm.cmd run dev          # http://localhost:5173
npm.cmd run typecheck    # TypeScript (strict)
npm.cmd run build        # typecheck + production build into dist/
npm.cmd run preview      # serve the production build
```

State lives in the browser's LocalStorage. With **no API keys configured** the site works fully
offline-capable: the rule-based assistant and the browser's own speech services are used.
Optional AI services (Google Gemini, ElevenLabs) are described in [AI services](#ai-services).

### Deployment (Vercel)

`vercel.json` rewrites every path except `/api/*` to `index.html`, so React Router routes (e.g. `/org/cases/WSL-…`,
`/regulator/review`, `/cst-portal`) work on direct navigation and browser refresh. Static files
(`/assets/*`, `/images/*`) are served first and are not affected by the rewrite. `/cst-portal` is
also sent with an `X-Robots-Tag: noindex, nofollow` header. The serverless functions in `api/`
(30 s max duration) hold the AI keys; set them in Vercel → Project → Settings → Environment
Variables (never with a `VITE_` prefix).

## AI services

One shared assistant serves both the written chat and the voice assistant:

```
browser (chat page / voice page)                      server (api/*.ts — keys live here only)
 └─ useAssistantSession → conversationTurn()  ──►  POST /api/assistant      → Google Gemini (JSON)
     same history, complaint state, validation      POST /api/speech-to-text → ElevenLabs STT
 └─ voice: record ONE utterance → transcript  ──►  POST /api/text-to-speech → ElevenLabs TTS
 └─ approval: SummaryReview.approve() only          GET  /api/status         → which services are configured
```

- **Gemini** is the only conversational intelligence. The same system instruction, model, history,
  collected fields, organisation directory and completion rules apply to text and voice; the
  channel never affects classification, routing or priority. Gemini returns structured JSON that
  is validated (enums, provider directory, reference numbers must appear in the customer's own
  words) before any state changes. **The application** — not the model — decides when enough
  information was collected (`shared/complaint.ts → missingFields`), and only the customer's
  explicit approval creates a case through the existing workflow.
- **ElevenLabs** only transcribes and speaks (standalone Speech-to-Text / Text-to-Speech APIs, not
  Agents). Recording is turn-based: one finalized clip per answer, no partial fragments. Audio is
  never stored.
- **Fallbacks:** Gemini unavailable / quota exhausted → the rule-based engine continues the same
  conversation (labelled "Fallback (rules)"). ElevenLabs unavailable → browser speech recognition
  and synthesis. No keys → everything still works without AI.
- **Spoken approval** uses a deterministic classifier (`src/services/ai/approval.ts`): only an
  explicit "اعتمد / موافق / أؤكد / approve / confirm" approves; a plain "yes" or anything unclear
  triggers a clarification. It calls the same `approve()` as the button, which also blocks
  duplicate submissions.

### Configure keys privately (local)

Never paste keys into chats, issues or source files. In PowerShell, from the project folder:

```powershell
Copy-Item .env.example .env.local
notepad .env.local
```

Fill in `GEMINI_API_KEY`, `ELEVENLABS_API_KEY` and `ELEVENLABS_VOICE_ID` (`.env.local` is
git-ignored), save, then restart the dev server:

```powershell
npm.cmd run dev
```

The Vite dev server serves `/api/*` locally (plugin in `vite.config.ts`) using `.env.local`.
`GET /api/status` shows which services are configured (true/false only — never key values).

- **Gemini key:** Google AI Studio → *Get API key*. Use a project **without billing** so only the
  free tier is available. Default model `gemini-3.5-flash-lite` (only Flash / Flash-Lite model
  names are accepted by the server). Free-tier rate limits change; check them in AI Studio. On the
  free tier Google may use submitted content to improve its products — use fictional data only.
- **ElevenLabs key:** elevenlabs.io → Developers → API keys. You can restrict the key to
  *Speech to Text* and *Text to Speech*. Free-plan credits are monthly; check the current amount on
  your subscription page. Do not enable usage-based billing.
- **Voice ID:** pick a voice from *My Voices* / default voices (free API accounts cannot use Voice
  Library voices) and copy its ID. Test it with Arabic replies before describing it as a Saudi
  voice — `eleven_flash_v2_5` supports Arabic, but accent depends on the voice.

### Estimated consumption per conversation (approximate)

| Service | Typical conversation (≈7 customer answers) |
|---|---|
| Gemini | ≈7 requests · ≈1.5–2.5 k input + ≤ 300 output tokens each (≈15 k tokens total) |
| ElevenLabs STT (voice only) | ≈7 clips × 3–10 s ≈ 1 minute of audio (each clip ≤ 30 s, ≤ 2 MB) |
| ElevenLabs TTS (voice / read-aloud) | ≈7 replies × ≈120 chars + summary ≈ 1,000–1,500 characters |

Waste controls: one request per finalized answer; empty transcripts are never sent to Gemini;
replayed replies come from a client cache; TTS responses are cached per server instance; a
conversation is closed out after 14 customer turns; history ≤ 24 messages, message ≤ 600 chars.
Server limits (per IP / per instance, configurable): 12 requests/minute, 150/day, 600/day total.
When a quota is exhausted the app switches to the fallback for the rest of the page session.

### Testing

```powershell
npm.cmd run test:ai
```

runs the mocked-provider tests (no network, no keys). Manual checks with real keys: written chat,
voice conversation, switching between written and voice mid-conversation (history and collected
details are kept), spoken approval of the summary, and removing a key to see the fallback.

## 2. Demo accounts

Every login page has a **"Demo accounts"** picker that fills the form for you.
Password for all demo accounts: `demo1234` (defined in `src/data/orgs.ts`). All accounts, IDs and
one-time codes are fictional demo values.

| Portal | Account | Role |
|---|---|---|
| Customer — `/login` | `customer@wasl.demo` | نورة القحطاني (Sahab home fiber + Ofoq mobile, Riyadh) |
| Organizations — `/org/login` | `ops@sahab.demo` | Service provider — Sahab Telecom (operations) |
| | `noc@nitaq.demo` | Infrastructure provider — Nitaq (NOC) |
| | `agent@rabet.demo` | Mediation platform — Rabet |
| | `care@ofoq.demo`, `care@madar.demo` | Other providers |
| Oversight — `/cst-portal` | `ops@wasl.demo` | WASL operations — routing / scope review |
| | `supervisor@regulator.demo` | Regulatory reviewer — escalation review |

- `/cst-portal` is the staff sign-in for the oversight portal. It is **intentionally not linked**
  from any public page and is marked `noindex`. Staff sign in with a fictional employee ID +
  the demo password, then a simulated one-time code that is **shown on screen** (no SMS is sent).
  The page has demo buttons that fill both staff accounts.
- Customers can also **register** a new account at `/register` — use fictional details and a demo
  password only; registration data is stored unencrypted in the browser.

### Demo control (presenter tools)

A floating **"تحكم العرض / Demo"** button (bottom corner) — separate from the product UI:

- switch role instantly (customer / organizations / WASL operations / regulator)
- **simulate overdue** on any active case → triggers escalation to the regulator
- edit demo deadline hours per priority (critical 4h / high 24h / normal 72h by default)
- **reset demo data** (with confirmation)
- **hide** it for the presentation: `Ctrl+Shift+D`, or open the app with `?demo=off` (`?demo=on` brings it back)

## 3. Case workflow

**Organization portal** (providers and mediation platforms share it) has two sections:
**الحالات** (cases) and **مهام التعاون** (collaboration tasks). Notifications are in the header bell.

1. **New case** → the receiving organization only **accepts** (after confirming it reviewed the
   summary and the case is within its scope) or **rejects** (mandatory reason, optional evidence).
   Employees never choose the next organization.
2. **After a rejection or scope-review request**, central routing proposes a new organization
   automatically **only when the rules are conclusive**; otherwise the case goes to
   **WASL operations review**. Repeated rejections (loops) always go to human review — nothing
   defaults to a mediation platform.
3. **Ownership is never lost**: a proposed destination is stored separately and the current owner
   stays accountable until the receiver accepts. Cases with no clear owner are held temporarily
   by **فريق عمليات وصل**. The case ID, history and **original deadline** are kept (no reset).
4. **Accepted** → *Start processing*. **In progress** → *Add update*, *Request collaboration*
   (WASL routes the request; ownership does not move), *Request scope review*, *Complete processing*
   (requires a resolution explanation and all mandatory collaboration tasks completed).
5. **Overdue** cases are escalated automatically to the regulator.

**Oversight portal** (`/regulator/*`): Overview · **Review & escalation** · Organization performance ·
Cases register (read-only) · Shared incidents.

- **Review & escalation** has three tabs — scope/routing review, escalations, reviewed.
  WASL operations can approve the recommendation, choose another eligible organization, keep the
  current owner, or request more information — always with a written justification. The regulator
  reviews escalations and can request a remediation plan. Completing a review never resolves the
  case; every decision is logged in the case history and the parties are notified.
- Operations staff and regulatory reviewers share the screens but **not** the permissions; each
  sees the other's items read-only.

## 4. What is implemented vs simulated

| Area | Implemented (works end-to-end in the browser) | Simulated / prototype-only |
|---|---|---|
| Auth | Login, customer registration, staff sign-in with simulated OTP, role-based routing & permissions (checked in the service layer and route guards), session | Plain demo passwords in LocalStorage, OTP shown on screen — **not** production security (production: national SSO / MFA and **server-side authorization**) |
| WASL Assistant | Arabic/English chat, one question at a time; **Google Gemini** when configured (structured, validated output) with the same collected fields for text and voice; never invents values («لم يحدده العميل») | Without a key, or when Gemini fails, the **rule-based engine** answers — clearly labelled in the UI |
| Voice assistant | **ElevenLabs** speech-to-text / text-to-speech when configured, otherwise the browser **Web Speech API**; turn-based recording, mute, stop playback, repeat, switch to written, hands-free; honest unsupported / permission-denied states with a text fallback | Recognition quality depends on the service; some browsers send audio to their own cloud service |
| Summary review | Edit every field, listen to summary, approve by button or explicit spoken approval; duplicate approvals blocked; no case before approval | — |
| Case Passport | Unique ID (`WSL-#####`), append-only unified history, journey stamps, PDF download / QR, transfers, coordination map | — |
| Priority & routing | Transparent scoring: severity + affected customers + regions → normal/high/critical; routing to provider/department; conclusive vs. non-conclusive recommendations | **Rules simulation**, not AI; rules are illustrative, not calibrated |
| Shared incidents | Clustering of similar complaints across regions; combined-impact priority uplift; compact alert for organizations, full analysis in the oversight portal | Complaint signals are seeded fictional data |
| Organization actions | Accept / reject, start, updates (customer-visible or internal), collaboration requests, scope-review requests, complete (blocked by open mandatory tasks, open reviews or pending transfers), intermediary limits | — |
| Routing review | Pending reviews held by WASL operations, decisions with justification, info requests, proposed transfers finalized only on acceptance | — |
| Deadlines & escalation | Per-priority deadlines, warning, overdue detection (checked every 15 s), auto-escalation + notifications to customer, org and regulator | Deadline values are demo settings, **not** official SLAs |
| Oversight | KPIs, filters, deadline compliance over eligible closed cases (shows "no sufficient data" instead of 100%), recurring problems, transfer flows, read-only case register | Indicators are computed from demo data only; "cases with no ownership change" is a proxy, not verified routing accuracy |
| Notifications | In-app notifications per user/org/operations/regulator, unread counts, cross-tab sync | No SMS / email / push |
| Data & privacy | Organizations see only cases they're involved in; masked customer data; consent at registration | LocalStorage instead of a database |
| Accessibility | RTL-first, EN/LTR switch, accessibility panel, skip link, focus management, keyboard tabs, aria-live announcements, larger text, high contrast, reduced motion, 44px targets | — |

### Stored data compatibility

State is saved under `wasl.prototype.state.v1` with a data `version`. Data from the previous
version (4) is **upgraded in place** to version 5 on load — the WASL operations organization and
account are added and missing review lists are initialised; existing cases, events, tasks and
transfers are kept unchanged. Older internal tasks remain completable by the owning organization.

## 5. Architecture

```
src/
  app/            App routes, PrefsProvider (lang, a11y prefs), AuthProvider
  layouts/        Customer / Organization / Oversight portal shells, route guards
  pages/          Landing, home/ (public site), auth/ (incl. CstPortal), customer/, org/, regulator/, shared/
  components/     ui/ (design-system primitives), case/ (Passport, history…), a11y/, charts/, brand/, demo/, voice/
  services/
    contracts.ts  ← replaceable service interfaces (integration points)
    index.ts      ← service registry: swap mock → real implementations here
    mock/         LocalStorage adapter, case lifecycle (caseOps), priority/routing, auth, voice
    assistant/    rule-based conversational engine
  store/          single shared state (useSyncExternalStore) + persistence + migration + cross-tab sync
  data/           fictional organizations, users and seed cases
  lib/            labels, permissions, metrics, formatting utils
  types/          domain model (CaseRecord, CaseEvent, RoutingReview, Organization, …)
```

- **One shared state** for all portals: `store.update()` clones, mutates, persists
  (`wasl.prototype.state.v1`) and notifies — every portal (and other open tabs) updates instantly.
- **Pure lifecycle logic** in `services/mock/caseOps.ts`, used both by the seed and the live
  service; it enforces permissions and ownership rules and throws bilingual `WaslError`s for
  violations (e.g. completing with open mandatory tasks).
- **Event sourcing light**: every action appends a `CaseEvent`; histories, metrics and the
  oversight dashboard are derived from cases + events.

### Integration points (where production systems would plug in)

| Interface (`services/contracts.ts`) | Prototype | Production replacement |
|---|---|---|
| `StorageAdapter` | LocalStorage | Backend API + database |
| `AuthService` | demo accounts | National SSO / org IdP with MFA, server-side authorization |
| `AssistantService` | rule-based engine | Arabic-capable LLM service behind a server (keys never in the frontend) |
| `VoiceService` | Web Speech API | Server-side Arabic ASR/TTS |
| `PriorityService` / `RoutingService` | transparent rules | Provider/regulator rules engine, network-incident feeds |
| `NotificationService` | in-app | SMS / email / push gateways |
| `CaseService` | local lifecycle | Case-exchange API between providers, mediators, WASL operations and the regulator |

## 6. Design

- Brand preserved from the original presentation: logo based on the letter **و**, navy `#06314B`,
  teal `#258491`, soft blue `#C8DDE4`, canvas `#F2F4F6`. Logo/artwork extracted from
  `WASL_Presentation.pdf` into `src/assets/brand/`.
- Typeface: **IBM Plex Sans Arabic**, bundled offline (`@fontsource`).
- Style direction (via the UI/UX Pro Max skill): minimal, institutional, accessibility-first.

## 7. Stack

React 19 · TypeScript (strict) · Vite · Tailwind CSS v4 · React Router · Lucide icons.

Runtime dependencies: `react`, `react-dom`, `react-router-dom`, `lucide-react`, `@google/genai`
(server-side only, in `api/` and `server/`; ElevenLabs is called with `fetch`),
`@fontsource/ibm-plex-sans-arabic`, and for the Case Passport export: `jspdf`, `html2canvas`
(PDF download) and `qrcode.react` (QR code). Installed with `--ignore-scripts`;
`package-lock.json` is committed for reproducible installs.
