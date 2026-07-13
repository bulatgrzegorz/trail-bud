# Trail Race Nutrition Map Planner

## Product Goal

Build a static, privacy-friendly trail-race nutrition planner that converts a GPX route, estimated timing, carried nutrition, and aid-station availability into an actionable map-based plan.

The first version should remain simple and deterministic. It will run entirely in the browser and be deployable to GitHub Pages without a backend.

## MVP Workflow

1. Upload a GPX file.
2. Display the route and basic statistics.
3. Add aid stations by clicking the route or entering a distance.
4. Configure available water and carb drinks at each station.
5. Configure carried flasks and gel inventory.
6. Enter an estimated finish time and optional arrival-time anchors.
7. Set carbohydrate and fluid targets.
8. Generate the plan.
9. Review gel markers, drinking intervals, refills, totals, and warnings.

Generated events will not be manually editable in the MVP. Users will adjust the inputs and regenerate the plan.

## MVP Inputs

### Route

- Read GPX `<trkpt>` path data.
- Optionally support `<rtept>` path data.
- Ignore GPX waypoints.
- Preserve track segments in file order.
- Warn about large gaps or disconnected segments.
- Calculate total distance and cumulative distance for every route point.

### Timing

- Required estimated finishing time.
- Optional estimated arrival times at selected route distances.
- Arrival-time anchors must increase with route distance.

### Nutrition Targets

- Constant carbohydrate target in `g/hour`.
- Constant hydration target in `ml/hour`.

Variable targets by race section are outside the MVP.

### Flasks

Each physical flask is configured separately:

- Name.
- Display color.
- Capacity in milliliters.
- Starting volume.
- Contents: water or carb drink.
- Carb concentration in `g/100 ml` for carb drinks.

### Gels

- Gel name.
- Carbohydrates per gel.
- Quantity carried.

Different gel types can be carried in the same race. The generated schedule must identify which gel to consume.

### Aid Stations

- Name.
- Position on the route.
- Water availability.
- Carb-drink availability.
- Carb concentration in `g/100 ml` when carb drink is available.

Aid stations can be positioned in two ways:

- Click on the map and snap the point to the route.
- Enter an exact route distance in kilometers.

## Planning Model

The planner should be a deterministic heuristic rather than a complex optimizer.

### Route Geometry

1. Normalize the GPX path into route points.
2. Calculate cumulative distance using geographic coordinates.
3. Project clicked map positions onto route line segments, not only onto existing GPX vertices.
4. Interpolate coordinates for recommendations generated at an exact route distance.

### Time Model

Build a piecewise-linear time model from:

- Race start at distance zero and elapsed time zero.
- Optional user-provided arrival-time anchors.
- Required finish time at the final route distance.

Within each pair of anchors, elapsed time is interpolated by route distance. This deliberately avoids elevation-based pace prediction in the MVP.

The model must support conversion in both directions:

- Route distance to elapsed time.
- Elapsed time to route distance and coordinate.

### Hydration Plan

1. Divide the race into practical guidance intervals, initially 15 minutes.
2. Calculate required fluid for each interval from the `ml/hour` target.
3. Allocate fluid from available flask contents.
4. Track the remaining volume and carbohydrates in every flask.
5. Forecast refill requirements at aid stations.
6. Generate explicit warnings when available capacity cannot cover a leg.

Instructions should describe continuous drinking over a route section rather than exact individual sips. For example:

> From km 8.2 to km 11.6, drink 180 ml from Flask A.

An interval may use more than one flask when needed to balance water and carbohydrate intake.

### Carbohydrate Plan

1. Calculate the cumulative carbohydrate target over elapsed time.
2. Count carbohydrates supplied continuously by carb drinks.
3. Calculate the remaining cumulative carbohydrate deficit.
4. When the deficit requires a gel, select an available gel that most closely fills it.
5. Place the gel event at the corresponding elapsed time and route position.
6. Track gel inventory and never schedule unavailable products.
7. Warn when available carbohydrates cannot satisfy the selected target.

The first implementation should favor predictable behavior over perfect optimization. Product selection ties can follow the user's inventory order.

### Aid-Station Refills

- Look ahead to the next aid station or the finish.
- Recommend only products declared available at the current station.
- Top up with the same liquid type when possible.
- Do not silently mix liquids with different carbohydrate concentrations.
- If changing contents requires an empty flask, make that requirement explicit.
- Never invent water, carb drink, gels, or carrying capacity.
- Warn when the next leg is infeasible with the available supplies.

The refill heuristic can initially prioritize meeting projected fluid demand, then use available carb drink to reduce the projected carbohydrate deficit without unnecessarily exceeding the carb target.

## Results

### Map

- Race route.
- Aid-station markers.
- Gel markers showing gel name, distance, and planned time.
- Colored route intervals showing which flask or flasks to drink from.
- Popovers with distance, elapsed time, quantity, carbohydrates, and refill details.

### Timeline

The generated plan should also be available as an ordered timeline or table. Example entries:

- `00:45 / km 8.2: Maurten 25 g gel`
- `km 8.2-11.6: drink 180 ml from Flask A`
- `Aid 2: refill Flask B with 500 ml carb drink`

Selecting a timeline event should highlight its location or section on the map.

### Summary

- Planned average carbohydrates in `g/hour`.
- Planned average fluid in `ml/hour`.
- Gels used and remaining.
- Starting fluid and total refilled fluid.
- Carbohydrate and hydration shortfalls or oversupply.
- Long sections without refill opportunities.
- Any assumptions or infeasible parts of the plan.

## Validation and Warnings

The application should reject or clearly report:

- Invalid or empty GPX files.
- GPX files without a usable path.
- Finish times that are zero or negative.
- Timing anchors that are outside the route.
- Timing anchors whose times do not increase with distance.
- Aid stations outside the route distance.
- Negative volumes, capacities, quantities, or nutrition values.
- Starting flask volume greater than flask capacity.

The generated plan should warn about:

- Insufficient fluid between aid stations.
- Insufficient total carbohydrates.
- Missing refill options.
- Carb-drink intake that forces the plan significantly above the carb target.
- Remaining fluid that must be consumed before switching a flask to another liquid.

## Technical Architecture

### Stack

- React.
- TypeScript.
- Vite.
- Leaflet with React Leaflet.
- Browser `DOMParser` for GPX parsing.
- Vitest for unit tests.
- GitHub Actions for GitHub Pages deployment.

The application should use a single page without history-based routing. If routing is introduced later, it must work under the GitHub Pages repository base path.

### Privacy and Persistence

- GPX and nutrition data stay in the browser.
- No backend or account is required.
- No uploaded data is transmitted externally.
- Initial implementation may keep data only for the browser session.
- Local persistence and plan export can be added later.

### Suggested Structure

```text
src/
  domain/
    route.ts
    nutrition.ts
    plan.ts
  gpx/
    parseGpx.ts
    routeGeometry.ts
  planner/
    timingModel.ts
    hydrationPlan.ts
    carbohydratePlan.ts
    generatePlan.ts
  components/
    RouteMap.tsx
    RouteSetup.tsx
    AidStationEditor.tsx
    InventoryEditor.tsx
    TargetsEditor.tsx
    PlanMap.tsx
    PlanTimeline.tsx
  App.tsx
```

The planner and geometry logic should be pure TypeScript modules independent of React. This keeps the core behavior testable and allows UI work to proceed separately.

## Domain Model Outline

The exact names can change during implementation, but agents should agree on shared contracts before building UI modules.

```ts
type RoutePoint = {
  latitude: number;
  longitude: number;
  elevationM?: number;
  distanceM: number;
};

type TimingAnchor = {
  distanceM: number;
  elapsedSeconds: number;
};

type Liquid = {
  kind: "water" | "carbDrink";
  name: string;
  carbsPer100Ml: number;
};

type Flask = {
  id: string;
  name: string;
  color: string;
  capacityMl: number;
  startingVolumeMl: number;
  liquid: Liquid;
};

type GelType = {
  id: string;
  name: string;
  carbsG: number;
  quantity: number;
};

type AidStation = {
  id: string;
  name: string;
  distanceM: number;
  waterAvailable: boolean;
  carbDrink?: Liquid;
};

type PlannerTargets = {
  carbsPerHour: number;
  fluidMlPerHour: number;
};
```

Generated events should use a discriminated union for drink intervals, gels, refills, and warnings.

## Implementation Stages

### 1. Foundation Agent

- Scaffold React, TypeScript, Vite, and Vitest.
- Add Leaflet and React Leaflet.
- Create a responsive application shell.
- Configure the Vite repository base path.
- Add GitHub Actions deployment to GitHub Pages.
- Verify a production build.

### 2. GPX and Geometry Agent

- Parse track and route points while ignoring waypoints.
- Normalize route segments.
- Calculate cumulative distance.
- Implement projection onto the route.
- Implement coordinate lookup by route distance.
- Add parser and geometry unit tests.

### 3. Route Map Agent

- Render an uploaded route.
- Fit map bounds to the route.
- Add aid stations by map click with route snapping.
- Add aid stations by exact distance.
- Support editing and removing stations.

### 4. Configuration Agent

- Build timing and arrival-anchor forms.
- Build carbohydrate and hydration target forms.
- Build flask and gel inventory editors.
- Build aid-station availability forms.
- Add validation and sensible defaults.

### 5. Planning-Engine Agent

- Implement the piecewise timing model.
- Implement hydration intervals and flask-state tracking.
- Implement refill forecasting.
- Implement carbohydrate accounting and gel scheduling.
- Generate totals, events, and warnings.
- Add deterministic unit tests for normal and infeasible plans.

### 6. Results Agent

- Render gel and aid-station markers.
- Render flask-colored drinking intervals.
- Add the ordered timeline.
- Add summary totals and warning presentation.
- Synchronize timeline selection with the map.

### 7. Integration Agent

- Connect the complete upload-to-results workflow.
- Add a representative sample GPX fixture.
- Add planner scenario fixtures.
- Test desktop and mobile layouts.
- Verify the deployed GitHub Pages application.

## Agent Coordination

Before parallel implementation begins:

1. Establish domain types and generated-event contracts.
2. Establish module boundaries and public function signatures.
3. Give geometry, planner, and UI agents shared fixtures.
4. Keep React components dependent on domain interfaces rather than planner internals.
5. Require each agent to run its relevant tests and production build.

The foundation and domain contracts should land first. GPX geometry and form UI can then proceed in parallel. The planning engine can be developed independently against route and inventory fixtures. Results visualization should begin after generated-event contracts are stable.

## MVP Acceptance Criteria

- The application works entirely in the browser on GitHub Pages.
- GPX data never leaves the user's device.
- Invalid or empty GPX files produce understandable errors.
- GPX waypoints are ignored.
- Aid stations can be positioned by map click or route distance.
- Timing anchors produce monotonically increasing route times.
- Users can configure multiple flasks and gel types.
- Users can configure water and carb-drink availability per aid station.
- Generated plans never use nonexistent gels, fluid, or refills.
- Every recommendation includes route distance and elapsed time.
- Gel recommendations identify the exact gel type.
- Flask recommendations cover continuous route intervals.
- Shortages and impossible legs are clearly reported.
- Core geometry and planning behavior has deterministic unit tests.
- Desktop and mobile layouts remain usable.
- The production build deploys successfully to GitHub Pages.

## Deferred Features

- Elevation-adjusted pace prediction.
- Variable carb and fluid targets by race section.
- Sodium and electrolyte planning.
- Caffeine limits and timing.
- Weather integration.
- Manual editing of generated events.
- Drop bags and crew support.
- Products collected as individual aid-station items.
- Multiple saved race plans.
- JSON import and export.
- PDF or print output.
- GPX waypoint import.
- Accounts or cloud synchronization.
- Sharing plans through URLs.

## Safety Disclaimer

The application must clearly state that it provides planning assistance, not medical advice. Users remain responsible for selecting targets appropriate to their health, experience, conditions, and race requirements.
