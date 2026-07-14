# Architecture

## System shape

Trail Fuel Map is a single-page React 19 application built by Vite. It has no application backend, router, persistence layer, or global state library. `App.tsx` owns the session state and passes immutable domain values and update callbacks to components.

The core GPX, geometry, validation, and planning modules are plain TypeScript and do not depend on React. Leaflet and React Leaflet are confined to map components.

## Module boundaries

- `src/domain/` defines shared data contracts. Its `index.ts` is the public type barrel.
- `src/gpx/` parses GPX and performs route-distance geometry. It may depend on domain contracts, but not UI or planner code.
- `src/planner/` validates inputs, estimates duration scenarios, selects tolerance-limited targets, calculates reserve, builds five-minute nutrition schedules and graph series, and retains the route/flask event planner for map rendering. It depends on domain contracts, not React.
- `src/components/` contains forms, Leaflet maps, diagnostics, and result presentation. Components consume domain contracts and public `gpx`/`planner` exports.
- `src/App.tsx` coordinates upload, editable state, validation, generation, and result snapshots.
- `src/main.tsx` mounts the app and imports global Leaflet and application CSS.

Keep algorithms out of components when they can be deterministic domain operations. Keep browser and Leaflet types out of the domain and planner layers.

## Data flow

1. The browser reads the selected file as text and `parseGpx` returns a normalized `Route` or throws `GpxParseError`.
2. `App` stores the route and editable timing, target, inventory, carb-mix, and aid-station state.
3. Map clicks are projected onto actual route segments. Exact-distance station input bypasses projection; station coordinates are interpolated when rendered.
4. `validatePlannerInputs` runs on the assembled `PlannerInputs`. Invalid values disable generation and are displayed by field path.
5. `generatePlan` validates again, builds a bidirectional timing model, runs the legacy hydration/map event pass, and independently assembles duration, target, reserve, five-minute schedule, graph, and structured findings in `result.nutrition`.
6. Hydration and carbohydrate event lists are combined and sorted by elapsed time. Summary values are derived from the generated events and planner totals.
7. `PlanResults` renders the immutable result and the timing/station snapshots captured at generation.

## Domain contracts

`Route` contains source-ordered `RouteSegment`s. Every `RoutePoint` has cumulative `distanceM`; elevation is optional. Segment endpoint gaps are deliberately excluded from total distance, and route warnings describe disconnected segments and gaps over 1,000 m within a segment.

`RaceTiming` has a positive finish time and zero or more strictly increasing interior `TimingAnchor`s. `PlannerTargets.carbsPerHour` is required and non-negative; `fluidMlPerHour` is optional and non-negative. Omitted and zero fluid targets have different behavior.

`Inventory` contains independently identified physical `Flask`s, gel types, and an optional `CarbMixRecipe`. Array order is meaningful: it is the deterministic tie-break/allocation order. IDs must be non-empty and unique across flasks, gels, and aid stations.

Liquids are a discriminated union. Water always has zero carbohydrates. Carb drinks have a name and positive `carbsPer100Ml`. A flask records capacity, starting volume, display color, and starting liquid. An aid station independently declares water and an optional carb drink.

`PlannerInputs` combines those values and can override the default 900-second guidance interval. Optional `RunnerContext`, `DurationEstimateInput`, general `NutritionProduct` inventory, and terrain segments support the duration-aware nutrition pipeline. `PlanResult` contains ordered map events, a summary, and immutable `nutrition` details; it does not mutate or retain planner state.

## Generated event model

`PlanEvent` is a discriminated union:

- `drink`: a continuous route/time interval with one or more flask allocations, liquid identity, volume, and carbohydrates.
- `gel`: a point event naming the exact gel type and carbohydrate amount.
- `refill`: a point event tied to an aid station and flask, including liquid, volume, carbohydrates, and whether incompatible contents must first be removed.
- `warning`: a warning/error code and message, optionally covering a point or interval.

Events have deterministic generated IDs within each run. They are ordered by event start/position time; equal times retain generation order. Warning events without a position sort last. IDs are presentation identifiers, not durable storage keys.

## UI state and snapshots

Defaults are an eight-hour finish, 60 g/h carbohydrate target, no fluid target, two full 500 ml flasks (water and carb mix), one eight-gel type, and no aid stations. A new route clears aid stations, timing anchors, and the generated plan but retains other configuration.

Generating captures the result plus shallow snapshots of timing anchors and aid stations. Later input edits set `planDirty`; the old result remains visible with a stale warning. Results use captured timing and stations so the map remains aligned with the old plan. Regeneration replaces the snapshots. There is no undo, URL state, local storage, import/export, or manually editable generated event.

Timeline selection controls map focus. Hovering the result route estimates consumed carbohydrate and average g/h at that route distance. `CarbProgressChart` samples the same pure progress calculations across the route and adds event boundaries for chart accuracy. Map click snapping uses nearest segment projection, not nearest GPX vertex.

## Privacy boundaries

GPX contents and planner inputs are processed in browser memory and are not sent to an application server. Reloading loses the session. However, both maps request OpenStreetMap raster tiles from `https://{s}.tile.openstreetmap.org`; those requests expose the requested map area and normal network metadata to that third party.

The diagnostics report omits route coordinates and uploaded filename. It still contains route lengths/warnings, all nutrition and timing inputs, aid-station distances and availability, validation results, sanitized generated events, summary, browser user agent, mode, and timestamp. Users should review it before sharing.

## Extension guidance

- Change contracts first when adding inputs or event kinds, then update validation, exhaustive consumers, planner tests, diagnostics sanitization, and UI.
- Preserve deterministic behavior: avoid ambient time/randomness in the planner and define tie-breaking explicitly.
- Treat inventory order as behavior unless deliberately changing the contract.
- Keep route segments separate. Do not draw, project, or interpolate an artificial line across a GPX segment gap.
- Add planner behavior through pure functions and focused tests before wiring forms and maps.
- If persistence is added, introduce a versioned serialized schema instead of storing current TypeScript objects implicitly. Generated event IDs and UI IDs are not stable persistence identifiers.
- If routing is added, account for GitHub Pages base paths and static-host fallback limitations.
- If external services are added, revise privacy claims and disclose exactly what leaves the browser.
