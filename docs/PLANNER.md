# Planner Behavior

This document describes the current implementation in `src/planner/`, not the broader goals in `PLAN.md`.

## Duration-aware nutrition pipeline

`generatePlan` now also produces `result.nutrition` using pure planner modules. The pipeline chooses explicit expected time before comparable trail time and a kilometer-effort fallback (`distance km + ascent m / 100`), creates fast/expected/slow elapsed scenarios, and labels generic estimates low confidence. Expected duration selects the guideline range and a tolerance-limited target; unknown tested tolerance caps the generated recommendation at 45 g/h and repeatedly tested intake remains an upper cap.

The pipeline derives reserve from slow duration, counts reliable tested aid-station servings separately, schedules general products in five-minute internal buckets, and moves product events within a 15-minute safe terrain window. Product selection is deterministic: inventory order, then product ID, break ties. The schedule uses a pre-start serving only for a tested 20-30 g gel when eligibility conditions are met. Graph points calculate discrete cumulative race intake, strict rolling 60-minute intake (`t - 60 < event <= t`), and target cumulative intake.

The legacy route/flask event stream remains the map timeline while guided workflow inputs are expanded. It is retained for existing GPX and physical-flask behavior; its continuous drink display must not be interpreted as the duration-aware graph series.

## Timing model

The model inserts `(0 m, 0 s)` and `(route total, finish time)` around the user anchors. Anchor distance and elapsed time must both increase strictly; anchors must lie inside the route and before the finish.

Distance and elapsed time are converted in both directions by piecewise-linear interpolation between adjacent anchors. With no anchors, pace is constant by route distance. Elevation, terrain, pauses, weather, and aid-station dwell time do not affect timing.

Coordinates are linearly interpolated within a GPX segment. The timing model does not interpolate a coordinate across segment gaps; for a distance in such a gap it returns the nearest route point.

## GPX geometry

The parser accepts track segments (`trkseg`/`trkpt`) and routes (`rte`/`rtept`), including namespace-prefixed XML, and ignores waypoints. Paths and segments remain in source order. It validates coordinate ranges, keeps finite elevation values, and requires at least one two-point path.

Within each segment, cumulative distance uses the haversine formula. A gap over 1,000 m produces a `large-gap` warning. Moving to another segment does not add the geographic endpoint gap to route distance, but always produces a `disconnected-segment` warning.

Map clicks use a local planar projection onto each real line segment and select the closest result. Recommendations at a route distance use coordinate interpolation. Geometry does not connect separate GPX segments artificially.

## Hydration with a fluid target

An explicitly supplied `fluidMlPerHour`, including zero, enables hydration adequacy planning. Boundaries are created at every guidance interval (900 seconds by default), every aid-station time, race start, and finish.

For each interval, demand is `duration * fluid target / 3600`. Fluid is consumed in descending carbohydrate concentration, with inventory order breaking ties; an interval can draw from multiple flasks. Allocations track liquid, volume, carbohydrate, flask name, and color.

At the start and each aid station, the planner looks only to the next aid station or finish. It calculates enough refill volume to cover that leg after considering currently carried fluid; it does not automatically top every flask to capacity.

Refill priority is:

1. Add a station liquid identical to a flask's current liquid, considering carb-dense flask contents before water and using inventory order to break ties. Carb drinks are identical only when kind, name, and concentration match.
2. Use empty flasks. If carbohydrate target is positive, prefer station carb drink; otherwise prefer water.
3. Re-purpose a flask with incompatible remaining contents, again preferring by carbohydrate target. The event says the flask must be emptied and a warning explains that the remainder must be consumed or discarded.

The planner cannot exceed physical flask capacity and never refills with an undeclared station liquid. Refills are not optimized to hit the carbohydrate target; carb drink preference can create oversupply.

Adjacent drink intervals merge when they are contiguous and have the same allocation count, flask order, and liquid identity. They do not merge across an aid-station boundary. A source change or flask depletion also prevents merging.

## No fluid target

When `fluidMlPerHour` is omitted, hydration adequacy and water needs are disabled. The planner considers only flasks configured with carb drink; starting water is ignored by generated drink guidance. It consumes the available carb drink by the next aid station or finish, then recalculates the rate for the following leg.

At an aid station offering carb drink, compatible carb-drink flasks are refilled to capacity and their contents are consumed by the next aid station or finish. Station water remains excluded. Fluid balance is forced to zero, while `plannedFluidMl` and average fluid still report the carb drink scheduled.

An explicit target of `0` is different from omission: hydration mode is enabled but has zero demand, so no drink guidance is produced.

## Carb mix behavior

The UI recipe records product name, powder portion weight, carbohydrate per portion, and prepared volume. It derives carried carb-drink concentration as:

```text
carbsPer100Ml = carbsPerPortionG / preparedVolumeMl * 100
```

Changing the recipe updates every currently configured carb-drink flask to that name and concentration. The UI displays starting powder and carbohydrate amounts scaled to flask starting volume.

The planning engine does not consume `Inventory.carbMix`, track powder portions, or use carried mix to make aid-station refills. Aid-station carb drink is configured independently by name and concentration. Refilling a carried mix requires the station to declare an exactly matching carb drink; otherwise it is a liquid switch and may require emptying a flask.

## Carbohydrate and gel heuristic

Hydration runs first. The carbohydrate planner receives drink events and schedules at guidance checkpoints, drink-event endpoints, and finish. At each checkpoint it adds drink carbohydrates from events ending exactly there, computes the cumulative target (`elapsed hours * carbsPerHour`), and fills the remaining deficit with gels.

Gel selection chooses the available gel whose carbohydrate amount is closest to the current deficit. Exact ties keep inventory order. Before the finish, no gel is used when the deficit is less than half the smallest available gel. At the finish, any positive deficit triggers gel selection while inventory remains. Multiple gels may therefore be placed at one checkpoint, including at the finish.

Gel inventory is decremented and never exceeded. The planner does not provide gels at aid stations and does not account for non-gel solid food.

## Event ordering and progress

Hydration events are generated before carbohydrate events, then all events are stably sorted by elapsed time. A drink sorts at its start; gel/refill events sort at their position; positioned warnings sort at that position; general warnings sort last.

Map progress treats a gel as fully consumed at its point. Drink carbohydrates are treated as continuous and linearly proportional to route distance between the drink event's endpoints. Average g/h is total estimated carbohydrate consumed so far divided by elapsed hours; it is zero at race start. This is a retrospective average, not an instantaneous rate.

The carbohydrate progress chart samples those same calculations across route distance and includes drink endpoints and point-event distances. Its green series/area is cumulative consumed carbohydrate, its orange series is cumulative average g/h, and its dashed line is the selected carbohydrate target. Gel markers appear on the cumulative series. Hovering the chart recomputes exact progress at the pointer distance using the piecewise timing model rather than reading only the nearest sample.

## Summary and feasibility

Planned carbohydrate is drink carbohydrate plus gel carbohydrate. Targets are hourly rates multiplied by finish duration. Balances are planned minus target, so positive is oversupply and negative is shortfall. Average rates divide planned totals by duration.

Starting fluid sums all flask starting volumes, including water that may be ignored when no fluid target is set. Refilled fluid sums generated refill volumes. The longest leg is the largest route-distance interval between start, aid stations, and finish; despite the UI label "Longest dry leg," station availability is not considered.

A plan is feasible only when hydration and carbohydrate generation have no error and both balances are non-negative within a small floating-point tolerance. With no fluid target, fluid balance is zero.

## Warnings

- `infeasible-leg` (error): carried volume after refill cannot cover a leg's target demand.
- `insufficient-fluid` (error): actual allocation is short within a guidance interval. A long shortage can generate this repeatedly.
- `missing-refill-option` (error): at an aid station where more fluid is needed, no eligible declared liquid is available.
- `liquid-switch-requires-empty-flask` (warning): a refill replaces incompatible contents.
- `insufficient-carbohydrates` (error): final drink plus gel supply is below target.
- `carbohydrate-oversupply` (warning): final supply exceeds target by more than both 10 g and 10% of the target (implemented as greater than `max(10 g, 10%)`).

Route parser warnings are separate from plan warning events. Validation errors prevent generation rather than becoming warning events.

## Assumptions and known limitations

- All rates and timing are deterministic and constant within timing-anchor sections; there is no elevation-adjusted pace or variable nutrition target.
- Hydration allocation prioritizes carbohydrate concentration and uses flask inventory order to break ties.
- Refill lookahead considers fluid demand only, not future carbohydrate deficit.
- Carb drinks are all-or-nothing identities by exact name and concentration; there is no dilution or mixing model.
- No-fluid-target mode plans carried and refilled carb drink, not complete hydration, and does not assess water or fluid shortage.
- Drink events describe continuous intake, but gel scheduling credits all carbohydrates from a merged drink event only at its endpoint. Merging can therefore delay drink-carb recognition and schedule gels earlier than a fully continuous accounting model would.
- Gel timing is quantized to checkpoints and can place several gels at the same time or at the finish.
- Carbohydrate oversupply does not make a plan infeasible; a liquid-switch warning alone also does not.
- A missing refill warning is emitted only at a reached aid station needing fluid. A route with no station can be infeasible without that specific warning.
- GPX elevation is displayed as simple positive point-to-point gain but is not used by geometry distance or planning.
- There is no sodium, caffeine, calorie, weather, gut-tolerance, stop-time, crew/drop-bag, or race-day inventory model.
