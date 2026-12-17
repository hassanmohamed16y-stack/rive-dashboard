# Admin end-to-end tests

Run against a **mocked API that validates every request against the real backend contract**.

```bash
npm run test:e2e            # all specs (starts the dev server automatically)
npm run test:e2e:contract -- /path/to/rive-backend   # refresh e2e/contract.json from the backend
```

* `contract.json` is generated from the backend controllers + DTOs (`scripts/generate-contract.cjs`). Re-generate it
  whenever the backend API changes. It lists, per route, the accepted body/query fields, which are required, and the
  allowed enum values (the backend runs `ValidationPipe({ whitelist, forbidNonWhitelisted })`).
* `fixtures.ts` provides the `api` fixture: a stateful mock that reports **contract violations** (unknown route → 404,
  unknown/missing/wrong-type field or illegal enum value → 400) and uncaught JavaScript errors. Any violation fails the test.
* `pages-smoke.spec.ts` opens every dashboard page against an empty store.
* `create-flows`, `edit-delete-flows`, `row-actions`, `orders`, `settings`, `content-pages`, `system-lists`
  fill and submit the real forms.
* `login-order-flow.spec.ts` needs a real backend (`E2E_REAL_BACKEND=1`).
