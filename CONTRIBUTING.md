# Contributing to QueueWatch

Read [the design](docs/DESIGN.md) before changing thresholds. Work on a branch. Keep original commit dates and disclose external code and AI assistance under the event rules.

1. Use Node 22+ and `npm ci --ignore-scripts`.
2. Add a minimal failing observation batch to the relevant test. Explain what the operator would see.
3. Run `npm run format`, `npm run check` and `npm run test:ui`.
4. If the browser changes, copy the rebuilt `dist/index.html` to `docs/index.html` and run the live checks in [the validation guide](docs/VALIDATION.md).
5. Check `git diff --check`. Include any new assumptions and remaining uncertainty in the pull request.

Treat `docs/index.html` as generated output. Edit `web/` and `src/` instead. Keep test inputs isolated from production.
