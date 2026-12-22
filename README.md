# UpHired frontend

A Next.js 16 / React 19 / TypeScript interface for a job-search and application-tracking service.

## Local setup

Use Node.js 22 or later. Start the companion FastAPI backend on port 8000, then:

```powershell
npm ci
Copy-Item .env.example .env.local
npm run dev
```

Open `http://localhost:3000`, register an account, then search or add applications manually. Do not overwrite an existing environment file. `BACKEND_URL` defaults to `http://127.0.0.1:8000`; it is a server-side rewrite target and must be set before building for another backend. It is not a browser-exposed API key.

The frontend proxies `/api/*` to FastAPI. Search progress uses authenticated polling, so there is no hard-coded WebSocket host and no special WebSocket proxy requirement. Fonts use a local system stack; builds do not fetch Google Fonts.

## Routes

| Route | Features |
| --- | --- |
| `/` | Role/skill search, source selection, strict/balanced relevance, location/remote filters, minimum score, broadening controls, progress/cancellation, search history, explanations, skill gaps, save job |
| `/applications` | Manual entry, stage updates, notes, follow-up dates, activity, counts, filters, pagination, CSV export |
| `/profile` | Manual profile, private PDF upload and download, optional AI parsing, and skills and experience editing |
| `/auth` | Register/sign in |
| `/login` | Redirect to `/auth` |

A search with no relevant results can propose broader queries for human review. Clicking **Approve** starts a new run with the proposed query while retaining the original ranking intent and filters. Automatic and disabled modes are also available. Results describe observed evidence rather than presenting match scores as hiring probabilities.

## Checks

```powershell
npm run lint
npx tsc --noEmit
npm run build
npm run start
```

For the browser smoke test, follow `../Uphired-Backend/README.md`. It uses a fixture server and does not scrape live jobs or use paid model APIs.

## Implementation notes

`app/lib/api.ts` centralizes authenticated JSON requests and downloads. `SaveJob` connects results to the tracker. The tracker API uses version checks; a stale edit remains visible and asks the user to refresh rather than silently overwriting it. Navigation responds to sign-in/sign-out, and the UI supports both themes, keyboard focus, reduced motion, and narrow screens.

Search results and applications are stored by the backend. Only the bearer token, theme preference, and active search identifier live in localStorage. LocalStorage tokens are appropriate for this portfolio prototype, but require a deliberate review before a public deployment. No mail reminders, automatic applications, password resets, or offline service worker are implemented.

Use the backend README for scoring details, API contracts, single-worker limitations, and source reliability constraints.


### Reviewing results

Use the posting age controls for the last 24 hours, 7 days or 30 days. A selected time window hides listings without a known date. Combine this with the experience and skill filters, or clear the filters to review everything. Known expired postings stay excluded. Open the match explanation to see the role and skill score separately from experience.

Search history shows the current application stage for tracked listings. The application export omits private notes by default. Select Include private notes in CSV only when you want those notes in the downloaded file.
