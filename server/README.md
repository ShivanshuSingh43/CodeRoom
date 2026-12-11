# CodeRoom server

Express + MongoDB + Socket.IO API for the interview platform. Lives next to the existing Next.js app and does not touch it.

## Run locally (Windows PowerShell)

```powershell
cd server
copy .env.example .env      # then fill in MONGODB_URI and JWT_SECRET (see below)
npm install
npm run typecheck
npm test
npm run seed                # loads 12 problems (all 13 topics) with hidden tests
npm run dev                 # http://localhost:5000/api/health
```

Generate `JWT_SECRET`: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`

## External services (never faked)

| Service | Needed for | If missing |
|---|---|---|
| MongoDB (local or Atlas) | everything | server will not start |
| Judge0 (`JUDGE0_URL`) | Run / Submit | run & submit return `503 EXECUTION_NOT_CONFIGURED` |
| LiveKit (`LIVEKIT_*`) | video, audio, screen share | `/api/livekit/token` returns `503 LIVEKIT_NOT_CONFIGURED` |

* **Judge0**: self-host Judge0 CE with Docker (https://github.com/judge0/judge0), or use any Judge0 CE deployment that
  authenticates with a header (`JUDGE0_AUTH_HEADER` + `JUDGE0_AUTH_TOKEN`). The server uses Judge0's asynchronous
  submission API (`wait=false` + non-blocking polling). RapidAPI is not used.
* **LiveKit**: create a project at https://cloud.livekit.io, then Settings -> Keys. `LIVEKIT_URL` is the `wss://` URL.
  The API secret stays on the server; the browser only receives a signed, 2-hour, single-room token.
* `GET /api/health` reports whether each service is *configured*. It does not claim the services are reachable.

## REST API (all under `/api`, bearer-token auth)

| | |
|---|---|
| `POST /auth/register` `/login` `/logout`, `GET/PATCH /auth/me` | logout revokes all of the user's tokens |
| `GET /stats` | role-specific dashboard numbers |
| `GET/POST /problems`, `GET/DELETE /problems/:id` | library + private custom problems; hidden tests never returned |
| `GET/POST /interviews`, `POST /interviews/join`, `GET/PATCH /interviews/:roomId` | create, list, join by invite, read, edit |
| `POST /interviews/:roomId/start` `/end` `/cancel` | lifecycle (interviewer) |
| `GET /interviews/:roomId/activity` `/report`, `GET/PUT .../notes` | interviewer only |
| `GET/POST /interviews/:roomId/submissions` | candidate submits against hidden tests |
| `GET /evaluations`, `GET/PUT /evaluations/:roomId` | candidates only see what was explicitly shared |
| `GET /livekit/config`, `POST /livekit/token` | token only for the two participants of that room |

## Socket events

Connect with `io(url, { auth: { token } })`. Identity comes from the verified token only. Every client event is
acknowledged with `{ ok: true, ... }` or `{ ok: false, error: { code, message } }`. Full typings: `shared/types/index.ts`.

`interview:join|leave|start|end`, `editor:update|sync|language|lock|unlock|permissions`, `problem:change`,
`hint:send`, `activity:event` -> `activity:notification` (interviewer only), `code:run` -> `code:running` / `code:result`,
`participant:joined|left`.

## Design decisions

* **Editor sync**: whole-document updates with a revision number, last-writer-wins, in-memory state flushed to Mongo
  every ~1.5 s and on end/shutdown. Clients ignore remote revisions <= the one they know, which prevents echo loops.
  The `Doc` shape in `editor.service.ts` is the seam for a later Yjs swap.
* **Authorization**: non-participants get the same `404` as a missing room. Permission checks re-read the interview
  from the database on every edit, so lock/permission changes apply immediately.
* **Hidden tests**: `select: false` on the model, loaded only inside execution code, never serialised.
* **Monitoring**: candidates must acknowledge a notice before joining (`monitoringConsent`). Clipboard *contents* are
  never read; only sizes are stored. Events are labelled `observed` or `inferred`; the score is an "attention level",
  never a verdict.
* **`bcryptjs`** is used instead of native `bcrypt` (same algorithm, cost 12) to avoid Windows build-tool failures.

## Known limitations

* Candidate **email is not verified** at registration; an invitation addressed to an email can be claimed by whoever
  registers with it. Add email verification before using this for real hiring.
* Anyone can register as an interviewer. Restrict or approve interviewer sign-ups for production.
* Editor state is held in one process. Running multiple server instances needs sticky sessions plus the Socket.IO
  Redis adapter and a shared doc store.
* Simultaneous edits by both people resolve as last-writer-wins (one side's burst can be overwritten).
* Browser monitoring cannot see other devices/applications and is not proof of misconduct.
