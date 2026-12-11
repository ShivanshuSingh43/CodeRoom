# CodeRoom (interview platform)

`server/` (Express + MongoDB + Socket.IO), `client/` (Vite + React + Tailwind), `shared/` (types).
These folders are independent of the older Next.js/Supabase files at the repo root, which are untouched.
**Do not run `npm install` at the repo root for this project; install inside `server/` and `client/`.**

## 1. Run locally (Windows PowerShell, two terminals)

```powershell
# Terminal 1: API
cd server
copy .env.example .env        # set MONGODB_URI and JWT_SECRET (see server/README.md)
npm install
npm run typecheck ; npm test
npm run seed                   # 12 problems, 13 topics, 57 hidden tests
npm run dev                    # http://localhost:5000/api/health

# Terminal 2: client
cd client
npm install
npm run typecheck
npm run dev                    # http://localhost:5173  (proxies /api and /socket.io to :5000)
```

Video needs LiveKit keys and code execution needs a Judge0 URL (see `server/README.md`). Without them the app starts
and tells you what is missing; it never fakes results. Monaco loads from the jsDelivr CDN, so the editor needs internet.

## 2. Acceptance walk-through (manual; use two browser profiles)

1. Profile A: register as **interviewer**, log in. 2. Create an interview (pick a problem). 3. Copy the invite link.
4. Profile B: register as **candidate**, open the invite link, press Join, accept the monitoring notice.
5. Both are in the room. 6. Both click **Join call** and enable camera/mic (needs LiveKit). 7. Same problem visible on both.
8. A presses **Start**. B types code. 9. A sees it update live. 10. B presses **Run**. 11. A sees the result.
12. B switches tabs. 13. A's Activity tab shows it. 14. B pastes inside the editor. 15. A sees paste (size only).
16. A turns on "stay fullscreen"; B enters then exits fullscreen. 17. A sees the exit alert.
18. A toggles **Lock editor**: B cannot type; unlock restores it. 19. A presses **End**.
20. A opens the report: final code, submissions, activity summary, evaluation form; share with candidate; B sees only the shared part.

Not yet automated: there are no end-to-end tests. Server unit tests cover the execution service only.

## 3. Deploy

| Part | Where | Steps |
|---|---|---|
| Database | MongoDB Atlas | Create a free cluster, a DB user, allow your Render egress IPs (or 0.0.0.0/0 for a first test), copy the `mongodb+srv://` URI. |
| Server | Render (Web Service) | Root dir `server`. Build `npm install && npm run build`, start `npm start`, health check `/api/health`. Set env vars from `server/.env.example`. `CLIENT_URL` must equal your exact Vercel origin (no trailing slash). `server/render.yaml` has the same settings. Run `npm run seed` once from the Render shell. |
| Client | Vercel | Root dir `client`, framework Vite. Set `VITE_API_URL` and `VITE_SOCKET_URL` to the Render URL (e.g. `https://coderoom-api.onrender.com`). `client/vercel.json` provides the SPA rewrite. |
| Video | LiveKit Cloud | Create a project, copy the `wss://` URL, API key and secret into the **server** env only. |
| Execution | Judge0 | Self-host Judge0 CE (Docker) on a VM, set `JUDGE0_URL` (and auth token if enabled). Do not expose it without auth. |

Notes: run **one** server instance (editor state is in memory). Render's free tier sleeps when idle, so the first request is slow
and a sleeping server drops live sockets. Set `JWT_SECRET` to a fresh 48-byte random value in production.

## 4. Known limitations
Candidate emails are not verified; anyone can register as an interviewer; simultaneous edits are last-writer-wins;
monitoring sees only the interview tab; the shadcn CLI was not
available so `client/src/components/ui` holds shadcn-style primitives written by hand.
