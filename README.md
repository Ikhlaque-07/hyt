# Binary Search Buddy

A Socratic AI tutor for one Concept Card (**Finding `31` in `[4, 10, 17, 23, 31, 44, 51, 60]`**) where the **application**—not the prompt—enforces every pedagogical and security rule.

## Structure

- `src/tutor.js` — Concept Card rubric, algorithmic `computeWorkedSolution`, pre-model guards, hint leak screener, HMAC-SHA256 signed run-state tokens, Gemini client, clearly labelled rule-based fallback, and policy engine (3 turns, 2 hints, 1 clarification, solution reveal, understanding labels).
- `src/server.js` — Node HTTP server (`/api/session`, `/api/attempt`, `/api/reveal`, `/api/health`) and static frontend host.
- `public/index.html` — Single-file browser UI with Concept Card, live budget HUD, fallback status banner, and computed worked-solution table.
- `tests/tutor.test.js` — 20 automated tests covering `correct`, `partial`, `incorrect`, `solution`, `off-topic`, `injection`, and `failure` scenarios.

## Run & Test

```bash
npm test
npm start
```

See `.env.example` for optional `GEMINI_API_KEY`, `GEMINI_MODEL`, `TOKEN_SECRET`, and `PORT`.
