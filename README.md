# Trail Fuel Map

Trail Fuel Map is a browser-local trail-race nutrition planner. Upload a GPX route, add aid stations, configure timing, carried flasks and gels, then generate a deterministic hydration and carbohydrate timeline shown on the route.

The planner is decision support, not medical advice. Use targets practiced in training and appropriate to the race conditions.

## Run locally

Requires Node.js 22 (the deployment workflow uses Node 22) and npm.

```sh
npm ci
npm run dev
```

Other commands:

```sh
npm test          # run the Vitest suite once
npm run test:watch
npm run build     # TypeScript check and production build into dist/
npm run preview   # serve the production build locally
```

## Use

1. Upload a GPX file containing track (`trkpt`) or route (`rtept`) points. Waypoints are ignored.
2. Add aid stations by clicking the map or entering their route distance, then declare available water or carb drink.
3. Set the estimated finish, optional arrival anchors, carbohydrate target, and optional fluid target.
4. Configure the carb-mix recipe, physical flasks, and gel inventory.
5. Generate the plan and review the map, carbohydrate progress chart, ordered timeline, totals, assumptions, and warnings.

Changing inputs leaves the existing result visible but marks it stale until it is regenerated. Data is held only in React state; reloading the page clears it.

A sample file is available at [`public/fixtures/sample-route.gpx`](public/fixtures/sample-route.gpx).

## Debug report

The diagnostics panel is always visible in development. On a production deployment, append `?debug=1` to the page URL. After loading a route it can copy or download a JSON report containing route statistics, inputs, validation, and the latest plan. Route coordinates and the uploaded filename are omitted, but nutrition settings, aid-station distances, browser user agent, and generated events remain; review it before sharing.

## Test, build, and deploy

Vitest runs in a Node environment and covers domain contracts, GPX parsing and geometry, timing, planning, validation, and progress calculations. `npm run build` runs strict TypeScript checking before Vite builds the static site.

[`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml) tests, builds, and deploys `dist/` to GitHub Pages on pushes to `main` or manual dispatch. Vite uses relative asset URLs by default, so the build works at a repository Pages path or custom domain; `VITE_BASE_PATH` can override the base when needed.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Planner behavior](docs/PLANNER.md)
- [Development guide](docs/DEVELOPMENT.md)
- [Original product plan](PLAN.md), which includes aspirations not necessarily implemented
