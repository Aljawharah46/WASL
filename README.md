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

No backend, no API keys, no network calls: state lives in the browser's LocalStorage.

### Deployment (Vercel)

`vercel.json` rewrites every path to `index.html`, so React Router routes (e.g. `/org/cases/WSL-…`,
`/regulator/review`, `/cst-portal`) work on direct navigation and browser refresh. Static files
(`/assets/*`, `/images/*`) are served first and are not affected by the rewrite. `/cst-portal` is
also sent with an `X-Robots-Tag: noindex, nofollow` header.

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
| WASL Assistant | Arabic/English text chat; one question at a time; slot-filling (service, timing, symptom, location, charges, prior contact + ref no., provider); never invents values («لم يحدده العميل») | **Rule-based engine**, not an LLM — clearly labelled in the UI |
| Voice assistant | Speech-to-text & text-to-speech via the browser **Web Speech API**, hands-free mode, speech rate, replay; honest unsupported / permission-denied states with a text fallback | Recognition quality depends on the browser; some browsers send audio to their own cloud service |
| Summary review | Edit every field, listen to summary, approve; no case before approval | — |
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

Runtime dependencies: `react`, `react-dom`, `react-router-dom`, `lucide-react`,
`@fontsource/ibm-plex-sans-arabic`, and for the Case Passport export: `jspdf`, `html2canvas`
(PDF download) and `qrcode.react` (QR code). Installed with `--ignore-scripts`;
`package-lock.json` is committed for reproducible installs.
