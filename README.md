# وصل — WASL · Functional Hackathon Prototype

> **رحلة دعم متكاملة** — A unified support-journey orchestration layer that connects telecom
> service providers, mediation platforms, customers and the regulator around a single
> **Case Passport**, so the customer never has to explain the same problem twice.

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

## 2. Demo accounts

Every login page has a **"Demo accounts"** picker that fills the form for you.
Password for all demo accounts: `demo1234` (defined in `src/data/orgs.ts`).

| Portal | Account | Role |
|---|---|---|
| Customer — `/login` | `customer@wasl.demo` | نورة القحطاني (Sahab home fiber + Ofoq mobile, Riyadh) |
| Organizations — `/org/login` | `ops@sahab.demo` | Service provider — Sahab Telecom (operations) |
| | `noc@nitaq.demo` | Infrastructure provider — Nitaq (NOC) |
| | `agent@rabet.demo` | Mediation platform — Rabet |
| | `care@ofoq.demo`, `care@madar.demo` | Other providers |
| Regulator — `/regulator/login` | `supervisor@regulator.demo` | Regulatory supervisor (no public registration) |

Customers can also **register** a new account at `/register`.

### Demo control (presenter tools)

A floating **"تحكم العرض / Demo"** button (bottom corner) — separate from the product UI:

- switch role instantly (customer / Sahab / Nitaq / Rabet / regulator)
- **simulate overdue** on any active case → triggers escalation to the regulator
- edit demo deadline hours per priority (critical 4h / high 24h / normal 72h by default)
- **reset demo data** (with confirmation)
- **hide** it for the presentation: `Ctrl+Shift+D`, or open the app with `?demo=off` (`?demo=on` brings it back)

## 3. Suggested presentation flow (≈5 min)

1. **Customer** → *Start with the WASL Assistant* → click the first example
   («الإنترنت في البيت ينقطع من أيام…») → answer: «من ثلاثة أيام، وأكثر شي بالليل» →
   «ينقطع تماما» → «اتصلت أمس ورقم البلاغ 558120» → «نعم».
2. **Review & approve** the summary (editable; nothing is created before approval) →
   Case Passport **WSL-24817** is created, linked to shared outage **INC-1093**, priority rises to **critical**.
3. Demo control → **Sahab** → open WSL-24817 → confirm checklist → *Accept* → *Start* →
   *Request cooperation* from **Nitaq** (try *Resolve*: it's blocked while a task is open).
4. Demo control → **Simulate overdue** → **Regulator** → *Escalation review* → request a remediation plan.
5. **Nitaq** → *My tasks* → complete the task → **Sahab** → *Resolve*.
6. **Customer** → the case page shows the full journey timeline, participating orgs and notifications.

## 4. What is implemented vs simulated

| Area | Implemented (works end-to-end in the browser) | Simulated / prototype-only |
|---|---|---|
| Auth | Login, customer registration, role-based routing & permissions, session | Plain demo passwords in LocalStorage — **not** production security (production: national SSO / MFA) |
| WASL Assistant | Arabic/English text chat; one question at a time; slot-filling (service, timing, symptom, location, charges, prior contact + ref no., provider); never invents values («لم يحدده العميل») | **Rule-based engine**, not an LLM — clearly labelled in the UI |
| Voice assistant | Speech-to-text & text-to-speech via the browser **Web Speech API**, hands-free mode, speech rate, replay; honest unsupported / permission-denied states with a text fallback | Recognition quality depends on the browser; some browsers send audio to their own cloud service |
| Summary review | Edit every field, listen to summary, approve; no case before approval | — |
| Case Passport | Unique ID (`WSL-#####`), append-only event history, journey tracker, transfers, coordination map | — |
| Priority & routing | Transparent scoring: severity + affected customers + regions → normal/high/critical; routing to provider/department; manual correction | Rules are illustrative, not calibrated |
| Shared outages | Clustering of similar complaints across Riyadh/Jeddah/Dammam/Makkah; combined-impact priority uplift | Complaint signals are seeded fictional data |
| Organization actions | Accept (with checklist), start, updates (customer-visible or internal), internal tasks, cross-org cooperation tasks, transfer with mandatory reason, routing correction, resolve (blocked while tasks are open), intermediary limits | — |
| Deadlines & escalation | Per-priority deadlines, warning, overdue detection (checked every 15 s), auto-escalation + notifications to customer, org and regulator | Deadline values are demo settings, **not** official SLAs |
| Regulator | KPIs, filters (org/region/status/priority/period), provider compliance table, recurring problems, outage detection, transfer flows, escalation review, read-only case registry | Success indicators are computed from demo data only |
| Notifications | In-app notifications per user/org/regulator, unread counts, cross-tab sync | No SMS / email / push |
| Data & privacy | Organizations see only cases they're involved in; masked customer data; consent at registration | LocalStorage instead of a database |
| Accessibility | RTL-first, EN/LTR switch, skip link, focus management, keyboard tabs, aria-live announcements, larger text, high contrast, reduced motion, 44px targets | — |

## 5. Architecture

```
src/
  app/            App routes, PrefsProvider (lang, a11y prefs), AuthProvider
  layouts/        Public layout + Customer / Organization / Regulator portal shells
  pages/          landing, auth, customer/, org/, regulator/, shared/
  components/     ui/ (design-system primitives), case/ (Passport, Timeline…), charts/, brand/, demo/
  services/
    contracts.ts  ← replaceable service interfaces (integration points)
    index.ts      ← service registry: swap mock → real implementations here
    mock/         LocalStorage adapter, case lifecycle (caseOps), priority/routing, auth, voice
    assistant/    rule-based conversational engine
  store/          single shared state (useSyncExternalStore) + persistence + cross-tab sync
  data/           fictional organizations, users and seed cases
  lib/            labels, permissions, metrics, formatting utils
  types/          domain model (CaseRecord, CaseEvent, Organization, …)
```

- **One shared state** for all portals: `store.update()` clones, mutates, persists
  (`wasl.prototype.state.v1`) and notifies — every portal (and other open tabs) updates instantly.
- **Pure lifecycle logic** in `services/mock/caseOps.ts`, used both by the seed and the live
  service, throws bilingual `WaslError`s for rule violations (e.g. resolve with open tasks).
- **Event sourcing light**: every action appends a `CaseEvent`; timelines, metrics and the
  regulator dashboard are derived from cases + events.

### Integration points (where production systems would plug in)

| Interface (`services/contracts.ts`) | Prototype | Production replacement |
|---|---|---|
| `StorageAdapter` | LocalStorage | Backend API + database |
| `AuthService` | demo accounts | National SSO / org IdP with MFA |
| `AssistantService` | rule-based engine | Arabic-capable LLM service behind a server (keys never in the frontend) |
| `VoiceService` | Web Speech API | Server-side Arabic ASR/TTS |
| `PriorityService` / `RoutingService` | transparent rules | Provider/regulator rules engine, network-incident feeds |
| `NotificationService` | in-app | SMS / email / push gateways |
| `CaseService` | local lifecycle | Case-exchange API between providers, mediators and the regulator |

## 6. Design

- Brand preserved from the original presentation: logo based on the letter **و**, navy `#06314B`,
  teal `#258491`, soft blue `#C8DDE4`, canvas `#F2F4F6`. Logo/artwork extracted from
  `WASL_Presentation.pdf` into `src/assets/brand/`.
- Typeface: **IBM Plex Sans Arabic**, bundled offline (`@fontsource`).
- Style direction (via the UI/UX Pro Max skill): minimal, institutional, accessibility-first.

## 7. Stack

React 19 · TypeScript (strict) · Vite · Tailwind CSS v4 · React Router · Lucide icons ·
`@fontsource/ibm-plex-sans-arabic`. No other runtime dependencies. Installed with
`--ignore-scripts`; `package-lock.json` is committed for reproducible installs.
