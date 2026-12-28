# Rules for working on this project

- Design: https://claude.ai/artifact/3eeK1xtWw2TnpSr4AbkoBk. Each phase has a plan in `docs/superpowers/plans/`.
- Write the test first. Pages are tested through the DOM for loading, data, empty, error, and what each role sees.
- `src/app/api` is generated. Change the backend and its contract first, move the `contracts` submodule, then run
  `npm run api`. Move the backend version in `.github/workflows/ci.yml` with it.
- Never guess how the backend behaves: read `contracts/`.
- A feature may use `core` and `shared`, never another feature (ESLint checks it).
- State is signals in small services. No NgRx. Components are standalone and zoneless; use `input()`, `computed()` and
  `@if`/`@for`, not decorators and `*ngIf`.
- Only `Session` touches tokens. Pages ask it, and guards and menu both use `MENU` in `core/layout/navigation.ts`.
- Colors and spacing come from the variables in `src/styles.scss`, never as values in a component.
- A new address that the app talks to also goes into the Content Security Policy in `src/index.html`.
- Before a pull request: `npm run format:check`, `npm run lint`, `npm test -- --watch=false`, `npm run build` and
  `npm run e2e`.
- Each phase adds a note to `docs/learning/` and steps to the journeys in `e2e/`.
- Commit messages follow Conventional Commits.
