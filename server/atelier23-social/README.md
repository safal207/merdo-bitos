# Atelier 23 Global Social — experimental
REACTION-002 is an opt-in prototype, not a deployed service. Existing per-device likes continue working with SOCIAL_API empty. No old local clicks are backfilled.

## Run locally
Requires Node.js 22.13+ (node:sqlite) and a writable persistent disk.
```sh
node --test server/atelier23-social/server.test.mjs server/atelier23-social/stress.test.mjs
SOCIAL_ORIGIN=https://safal207.github.io SOCIAL_SECRET="$(openssl rand -hex 32)" SOCIAL_DB=/path/to/private/social.sqlite PORT=8787 node server/atelier23-social/server.mjs
```
Choose an HTTPS hosting endpoint and persistent volume before production use. Configure the exact allowed browser origin, keep SOCIAL_SECRET on the server only, and set SOCIAL_API in atelier23/fashion-overlay/global-social.js to the verified HTTPS base URL in a separate reviewed release. Never commit the DB, secrets, or logs containing request headers. Run the tests before enabling. Back up the DB; counts must not reset silently.

## Semantics
- GET /v1/stats: confirmed counts per product/film and deterministic product-only ranking.
- POST /v1/session: opaque 24-hour session; only a hash is stored server-side.
- POST /v1/likes: allowlisted target and UUID; one committed increment per event ID, retries within the session are idempotent.
- SQLite transactions and persistent totals; no generated seed likes. Global counts are accepted taps, not people, purchases, or demand validation.
- REACTION-004: 30 taps/session/minute and 300/session/day; source allowance per minute is min(420, 120 + 3 × active accepted sessions), with 3000/source/day. Session issuance: 120/source/minute, 1000/source/day. All quota checks are atomic; rejected events do not consume accepted-tap capacity. Fixed windows, not a proof of human identity. Source key is a daily HMAC of socket address. Expired metadata is removed on writes; operational retention and privacy review remain required.
- Trade-off: widening shared-network capacity permits more single-source session churn than the original 120-tap ceiling. The hard ceiling and per-session quotas bound but do not eliminate abuse. Load tests include 100 shared-source sessions with 3 taps each, a single-session burst, and a 12-session churn scenario. Do not equate these simulated sessions with verified buyers. A production review must establish acceptable fraud and false-positive budgets, monitoring, and trusted ingress.
- Behind a reverse proxy the socket address can be shared by all clients; do not enable production until trusted ingress / rate limiting is configured. Do not blindly trust X-Forwarded-For. CORS is not authentication. Distributed bot traffic remains possible. HTTPS, proxy configuration, load testing, retention cleanup, privacy notice, monitoring and backup/restore are release gates.
- Local clicks remain independent if the network is unavailable or server rejects a tap. Global UI shows last confirmed counts and status; no retroactive uploads.

## REACTION-005 — Social Intelligence
- `analytics/social-intelligence.js` separates emotional reactions (like taps), repeat taps, visits with a like, saves, share-sheet opens, copied links, Web Share resolution, look selections and fitting-form clicks.
- A visit is one page-load ID in this browser, not a verified unique person. The same person can create several visits. Repeat likes increase tap counts but do not inflate the number of visits with a like.
- Journey counts require chronological order within one visit: film/look exposure → look selection → fitting-form click. Events before exposure are not retroactively attributed.
- Product ranking is lexicographic by downstream observed signal (fitting-form visits, selection visits, saves, likes, exposure), not a weighted purchase-probability score.
- Opening the share sheet, copying a URL, and Web Share resolving are separate signals. None proves that a message was delivered or read.
- `booking_click` is a click to the fitting form, not a confirmed appointment. Confirmed bookings, attendance, purchases and revenue remain null until connected to a verified booking/CRM/POS source. No likes or selections are translated into sales.
- The Social Intelligence dashboard is browser-local. The global server prototype currently counts likes only and is not deployed; saves, shares, selections and booking clicks are not yet collected globally. Do not compare local browser counts with whole-business customer totals.
- The demo dashboard uses explicitly synthetic sample values; unique visitors for likes/saves are intentionally shown as unavailable where the sample does not provide that grain.
