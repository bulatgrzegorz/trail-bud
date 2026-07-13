# Development Guide

## Repository structure

```text
.github/workflows/deploy-pages.yml  CI and GitHub Pages deployment
public/fixtures/                    static sample GPX
src/domain/                         shared immutable TypeScript contracts
src/gpx/                            GPX parser and route geometry
src/planner/                        validation, timing, plan generation, progress
src/components/                     forms, maps, diagnostics, results
src/App.tsx                         session state and workflow orchestration
src/main.tsx                        React entry point
src/styles.css                      global responsive styling
vite.config.ts                      Vite base and Vitest environment
```

`PLAN.md` records the original product direction. Verify behavior against source and tests before treating any item there as implemented.

## Conventions

- TypeScript is strict, uses ES modules, and targets ES2022.
- Shared data is modeled with readonly interfaces and discriminated unions in `src/domain/`.
- Import public domain types from `src/domain/index.ts`; public GPX and planner APIs have their own barrels.
- Keep GPX, geometry, validation, and planning deterministic and independent of React.
- Preserve GPX segment boundaries and cumulative route-distance semantics.
- Preserve explicit inventory ordering where it is used for allocation and tie-breaking.
- Validate external/form-derived numeric values before planning. `generatePlan` intentionally validates a second time.
- Generated plans are derived output. Change inputs and regenerate rather than mutating events.
- Use stable domain IDs within a session, but do not assume generated event IDs survive regeneration.
- Update diagnostics whenever contracts change so reports remain useful and do not accidentally include route coordinates.

## Local commands

Use Node.js 22 to match CI.

```sh
npm ci
npm run dev
npm test
npm run test:watch
npm run build
npm run preview
```

The Vite development server enables diagnostics automatically. The production build is written to `dist/`.

## Test strategy

Vitest uses the Node environment configured in `vite.config.ts`. Current tests are colocated with source:

- `src/domain/contracts.test.ts`: compile-time-compatible event shapes and exhaustive event handling.
- `src/gpx/parseGpx.test.ts`: namespaced GPX, track/route parsing, ignored waypoints, segment semantics, warnings, and parse failures. A small test `DOMParser` avoids adding a browser DOM dependency.
- `src/gpx/routeGeometry.test.ts`: flattening, interpolation, projection, bounds, and disconnected-segment behavior.
- `src/planner/timingModel.test.ts`: bidirectional piecewise timing and segment-gap coordinates.
- `src/planner/generatePlan.test.ts`: deterministic allocation, refills, balances, shortages, omitted fluid target, inventory limits, and validation rejection.
- `src/planner/planProgress.test.ts`: continuous drink interpolation and gel-driven progress.

There are currently no component, browser automation, screenshot, accessibility, or deployment smoke tests. For core changes, add focused deterministic tests near the changed module, run `npm test`, then run `npm run build` to catch strict TypeScript and bundling issues. UI changes still require manual desktop/mobile checks, map interaction, stale-result behavior, and production-preview verification.

## Common feature workflows

### Add or change a domain field

1. Update the domain interface and barrel export.
2. Update defaults and editors in `App.tsx`/components.
3. Extend `validatePlannerInputs` with field-path-specific errors.
4. Update planner calculations, summaries, and assumptions.
5. Update diagnostics serialization and privacy review.
6. Add tests and revise architecture/planner documentation.

### Add a plan event or warning

1. Extend the discriminated union or warning-code union.
2. Generate it deterministically and define its severity and position semantics.
3. Update event sorting, result labels, timeline/map rendering, and debug sanitization.
4. Update exhaustive contract tests and scenario tests.

### Change GPX or geometry behavior

1. Preserve source segment order and avoid artificial inter-segment lines.
2. Decide whether cumulative-distance semantics or warning thresholds change.
3. Test namespace handling, malformed files, boundary distances, and disconnected segments.
4. Verify setup-map station snapping and result-map rendering manually.

### Change planner heuristics

1. Capture the intended scenario in `generatePlan.test.ts` before changing behavior.
2. Check both omitted and explicit fluid targets, zero targets, aid at start/finish, inventory ordering, liquid compatibility, shortages, and oversupply.
3. Verify event ordering, merging, balances, feasibility, and map progress.
4. Update `docs/PLANNER.md`; do not rely on `PLAN.md` as current behavior.

### Change UI state

Verify initial defaults, route replacement resets, sorted aid stations, validation-disabled generation, result snapshots, dirty/stale state, and regeneration. If a new value affects an existing result, call the same dirty-state path used by current editors.

The route hover and `CarbProgressChart` must remain based on `planProgress.ts` and the captured timing snapshot. Avoid duplicating carbohydrate accounting in presentation components.

## GitHub Pages

The deployment workflow runs on pushes to `main` and manual dispatch. It uses Node 22, `npm ci`, `npm test`, `npm run build`, uploads `dist/`, and deploys with the official Pages actions. Repository settings must use GitHub Actions as the Pages source, and the workflow requires `pages: write` and `id-token: write` permissions.

Vite defaults `base` to `./`, making generated asset references relative for both repository Pages URLs and custom domains. Set `VITE_BASE_PATH` at build time only when a deployment requires a specific base. The application has no client-side routes, so no Pages SPA fallback is needed.

Leaflet tiles are fetched at runtime from OpenStreetMap and therefore require network access even though application assets and planning are static.

## Diagnostics report

Use `?debug=1` in production; development mode enables the panel without the query parameter. A route must be loaded before the panel appears.

The versioned JSON report can be copied or downloaded. It includes app mode/user agent, route distance and segment counts, route warnings, timing, targets, complete inventory, aid stations, validation, generation errors, stale state, summary, and sanitized events. Coordinates and uploaded filename are omitted. The report is generated from current inputs, but its result may be the stale last-generated plan; inspect `planStale`.

When changing diagnostics, retain `schemaVersion`, avoid adding raw route points or filenames casually, and document newly exposed user data.

## Future-session checklist

1. Read `README.md`, `docs/ARCHITECTURE.md`, and the relevant section of `docs/PLANNER.md`.
2. Inspect current source and tests; use `PLAN.md` only for product intent.
3. Check the working tree and preserve unrelated changes.
4. Identify affected domain contracts and module boundaries before editing.
5. Add or update a focused regression test for behavior changes.
6. Run the smallest relevant test scope during work, then `npm test` and `npm run build` before completion when code changed.
7. Manually verify affected map/UI flows on desktop and mobile when applicable.
8. Update durable docs for any changed behavior, privacy boundary, command, or deployment requirement.
9. Report tests/build run, known gaps, and any migration or deployment action required.
