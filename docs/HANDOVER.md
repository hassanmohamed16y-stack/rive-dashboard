# Handover (admin repo, short copy)

The full handover (architecture, deployment, backup/restore, incident playbook, PR table, backlog) is in the backend repo's handover document (rive-api, file `HANDOVER` in its docs folder). This file only lists what is specific to this repository.

- Repos (base `main`; every change is reviewed and merged by the owner): `rive-api`, `rive-dashboard`, `rive-storefront`.
- Run the checks: `npm ci && npm run check`. Everything with a PASS/FAIL summary: `npm run verify:all` (`-- --keep-going` lists all failures).
- Whole stack in Docker from zero: the local-stack runbook in the backend repo (`RUNBOOK_LOCAL_STACK`) (`deploy/local-stack.sh up | fixture | smoke | down`).
- Shared contracts are byte-identical copies of the backend's `contracts/`; tests fail when a copy and its manifest disagree.
- Card payments stay closed; nothing here contacts a real provider.

## Admin-specific
- Browser tests: `npm run test:e2e` (mock API). Unit suite: 154 files / 1089 tests. 48 ESLint warnings (0 errors), unchanged.
- Contract copy: `e2e/contract.json` is api-routes v16, byte-identical to the backend; `src/test/apiContract.test.ts` fails if the admin calls a route or body field the backend does not have.

## Accessibility (F4)
- `e2e/a11y-all-pages.spec.ts`: axe (WCAG 2.1 A/AA + best practices) on every dashboard page at phone and desktop size, 64 tests, 0 serious/critical. Fixed: unnamed selects, unlabeled inputs (settings, expenses), table scroll areas not reachable by keyboard, three low-contrast texts, select-all checkbox name.
- Not covered: login/reset pages (no session), open modals and dialogs, dark mode, and a person with a screen reader. axe finds about a third of real problems.
- A console error "payments summary response is malformed" appears on the payments page in the empty mock; the page still renders (mock data shape only, not a backend problem).
