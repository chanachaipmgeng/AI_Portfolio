# Playwright e2e for AI_Portfolio

Requires the Compose stack (or any BASE_URL) to be up.

```bash
cd e2e
npm ci
npx playwright install chromium
BASE_URL=http://localhost:18080 npm test
```

CI runs these after `scripts/verify_all.py` in `.github/workflows/ci.yml`.
