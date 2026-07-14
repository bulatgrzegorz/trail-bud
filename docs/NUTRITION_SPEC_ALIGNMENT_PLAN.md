# Nutrition Specification Alignment Plan

## Authority and purpose

This plan describes the work required to align Trail Fuel Map with
`../../trail-race-nutrition-strategy-specification.md`, version 1.0 dated
2026-07-14. The specification is authoritative when this plan and the original
`PLAN.md` conflict.

Related implementation documents:

- `NUTRITION_ALGORITHM_PLAN.md`: deterministic planning pipeline and rules.
- `NUTRITION_TEST_PLAN.md`: test matrix and release gates.
- `ARCHITECTURE.md`: current application boundaries.
- `PLANNER.md`: current planner behavior, not the desired final behavior.

The application should remain a static, privacy-friendly React application.
All planning should remain deterministic and run in the browser unless a later
product decision explicitly changes that constraint.

## Current-state summary

The current planner:

- Requires a GPX and manually entered finish time.
- Uses one constant carbohydrate target and optional constant fluid target.
- Models water, carbohydrate drink, physical flasks, gels, and simple aid
  station availability.
- Allocates hydration first and inserts gels based on cumulative carbohydrate
  deficit.
- Displays cumulative carbohydrate and average intake since race start.
- Has no persistence, backend, medical screen, duration scenarios, tolerance
  model, general product model, terrain-aware feeding, rolling intake checks,
  reserve calculation, sodium, caffeine, or hint system.

The existing cumulative-deficit heuristic is not suitable for incremental
patching into full compliance. Preserve useful route, timing, flask, and map
infrastructure, but replace the target-selection, product, scheduling,
validation, output, and graph contracts in dependency order.

## Product decisions

These decisions apply unless explicitly revised:

1. Standard mode never generates a target above 90 g/h.
2. Intake above 90 g/h is not part of this implementation. Do not add an
   advanced mode without a separate approved design.
3. The planner serves healthy adults. Screening flags requiring professional
   referral do not receive a normal automated plan.
4. Caffeine is optional, separately enabled, and never added automatically.
5. During-race carbohydrate targets are not scaled directly by body mass.
6. Expected elapsed time determines the schedule. Slow elapsed time determines
   carried and reliably available supplies.
7. Hydration demand and carbohydrate demand are independent constraints.
8. Safety and inventory rules are hard constraints, not optimization costs.
9. Generated physiological claims are prohibited. Graphs describe planned
   intake, not glucose, glycogen, absorption, or energy remaining.
10. Existing session-only data does not require backward-compatible migration.
    Introduce a versioned schema before adding persistence or import/export.

## Delivery phases

### Phase 0: Safety corrections and terminology

Goal: stop presenting inventory coverage as nutritional suitability while the
new engine is being developed.

Work:

- [x] Replace the footer disclaimer in `src/App.tsx` with the full disclaimer
  required by specification section 17.
- [x] Display the disclaimer with every generated plan and any print/export
  view.
- [x] Add emergency symptom and GI escalation copy from sections 8 and 10.
- [x] Rename "Targets covered" and similar feasibility language so it clearly
  means inventory/logistics coverage only.
- [x] Label the existing chart rate as "average since start" until rolling
  60-minute intake replaces it.
- [x] Remove `NutritionExperiment.tsx` from the actionable result flow, or make
  it explicitly non-actionable, until it uses the same validation as generated
  plans.

Exit criteria:

- Current output no longer implies medical suitability or physiological
  prediction.
- Required safety content is visible on desktop and mobile.
- Existing tests and production build pass.

### Phase 1: Domain contracts and structured validation

Goal: establish stable contracts before planner and UI work proceed.

Primary files:

- `src/domain/nutrition.ts`
- `src/domain/plan.ts`
- `src/domain/index.ts`
- `src/planner/validation.ts`
- `src/components/DebugPanel.tsx`

Add runner context:

- [ ] Goal: completion, performance, or competitive performance.
- [ ] Expected effort/intensity.
- [ ] Longest recent run duration.
- [ ] Usual carbohydrate rate, allowing unknown.
- [ ] Highest rate tolerated in at least two race-like sessions, allowing
  unknown.
- [ ] GI history and current product tolerance.
- [ ] Expected temperature range and optional practiced fluid/sweat-rate range.
- [ ] Night-running period.
- [ ] Dietary restrictions and allergies.
- [ ] Medical screening/referral flags and adult confirmation.

Replace gel-specific inventory with a general product contract supporting:

- [ ] `gel`, `drink_mix`, `chew`, `bar`, `food`, and `aid_station` forms.
- [ ] Serving size and carbohydrate per serving.
- [ ] Glucose/maltodextrin, fructose, and optional sucrose source data.
- [ ] Caffeine, sodium, contained fluid, required water, and isotonic-gel flag.
- [ ] Runner-tested status and GI tolerance.
- [ ] Dietary/allergen metadata.
- [ ] Available quantity and inventory source.

Extend flask and aid-station contracts:

- [ ] Actual prepared volume, total carbohydrate, concentration, and explicit
  hydration-drink versus fuel-flask classification.
- [ ] Powder/scoop/sachet quantities instead of assuming unlimited preparation.
- [ ] Aid-station item identity, serving size, quantity/reliability, water
  reliability, and expected stop duration.
- [ ] Preserve physical flask identity and arbitrary user-entered capacity.

Add structured validation findings:

- [ ] `error`, `warning`, and `info` levels.
- [ ] Stable finding codes and optional field/event references.
- [ ] Separate structural input validation from generated-plan validation.
- [ ] Keep human-readable messages out of core calculations where practical so
  later localization does not alter numerical behavior.

Hard input errors:

- [ ] Standard target above 90 g/h.
- [ ] Known single-transport products with a target above 60 g/h.
- [ ] Allergy or dietary conflict.
- [ ] Invalid product, flask, mix, quantity, route, timing, or station data.
- [ ] Medical screening state requiring referral when normal generation is
  requested.

Prominent input warnings:

- [ ] Requested target above tested rate.
- [ ] Untested selected product or pre-start gel.
- [ ] Drink concentration above 10% without fuel-flask classification and
  separate water.
- [ ] Unknown carbohydrate-source data above 60 g/h.

Exit criteria:

- Contracts can represent the complete minimum input and output contracts from
  specification sections 5, 11, and 12.
- Exhaustive event consumers compile.
- Debug output is updated and still excludes GPX coordinates.
- Contract and validation tests pass.

### Phase 2: Duration scenarios and target selection

Goal: derive recommendations from expected elapsed time and practiced tolerance
rather than accepting an unrestricted number.

New modules:

- `src/planner/durationEstimate.ts`
- `src/planner/targetSelection.ts`

Work:

- [ ] Implement input priority: explicit comparable estimate, comparable trail
  result, course-adjusted estimate, and finally low-confidence distance-based
  estimate.
- [ ] Include distance, ascent, descent/technical factor, weather, altitude,
  and aid-station stops when data is available.
- [ ] Do not infer a confident trail time from road pace alone.
- [ ] Produce fast, expected, and slow elapsed times plus confidence notes.
- [ ] Allow user override while retaining how the estimate was obtained.
- [ ] Implement duration-band guideline ranges exactly as specified.
- [ ] Select within the range using goal, effort, GI history, usual rate, and
  tested rate.
- [ ] Cap unknown tested rate at 45 g/h.
- [ ] Never exceed repeatedly tested rate for an imminent race.
- [ ] Return a separate gut-training recommendation when the guideline exceeds
  demonstrated tolerance.
- [ ] Recompute target, schedule, supply, flask depletion, aid inventory, night
  phase, and fluid capacity whenever duration changes.

Exit criteria:

- Every plan reports duration scenarios, confidence, target range, selected
  target, and target-selection explanation.
- Direct manual target override cannot bypass hard safety constraints.
- Duration and target unit tests cover every threshold.

### Phase 3: Inventory, hydration, and slow-scenario reserve

Goal: separate fueling from hydration while proving that the planned supplies
exist for the slow scenario.

Primary files:

- `src/planner/hydrationPlan.ts`
- New `src/planner/inventoryPlan.ts`
- `src/planner/generatePlan.ts`

Work:

- [ ] Track flask fluid and carbohydrate independently over time.
- [ ] Track product servings and powder/sachet inventory.
- [ ] Track known aid-station servings without assuming unlimited supply.
- [ ] Exclude unreliable or unquantified aid-station carbohydrate from supply
  calculations and explain the exclusion.
- [ ] Calculate reserve: one serving under 3 h, 30-60 minutes for 3-6 h, and
  60-90 minutes over 6 h.
- [ ] Build the expected-duration schedule but calculate availability using slow
  duration plus reserve.
- [ ] Validate water access, capacity, refill concentration, and time to next
  reliable source at every station.
- [ ] Support a practiced fluid range rather than forcing a universal number.
- [ ] Warn when planned fluid could exceed estimated sweat loss; never advise
  intake intended to produce body-mass gain.
- [ ] Count sodium across selected sources but do not treat it as an isolated
  universal hourly replacement target.

Exit criteria:

- Flask volume and carbohydrate never become negative.
- Product and mix inventory cannot be overscheduled.
- Required supply and reserve are explicit in output.
- Missing water or carrying capacity blocks generation of the affected plan.

### Phase 4: Five-minute carbohydrate scheduler

Goal: replace the cumulative-deficit gel heuristic with the algorithm in
`NUTRITION_ALGORITHM_PLAN.md`.

Primary files:

- Replace or substantially rewrite `src/planner/carbohydratePlan.ts`.
- Update `src/planner/hydrationPlan.ts` to expose discrete sip events.
- Update `src/planner/generatePlan.ts` to orchestrate the complete pipeline.

Work:

- [ ] Use five-minute internal resolution.
- [ ] Generate user-facing events every 15-30 minutes.
- [ ] Represent drink intake as discrete portions, not one flask event at its
  start or end.
- [ ] Build the drink carbohydrate baseline first and fill the remaining gap
  with products.
- [ ] Prefer 10-25 g events; permit a tested 30 g serving.
- [ ] Avoid routine events over 30-40 g and warn above 40 g in 15 minutes.
- [ ] Add the optional pre-start event at `-10 min` and count it in the
  `-15..45 min` effective first-hour window.
- [ ] Start fueling within 15-30 minutes for races over 90 minutes unless the
  pre-start strategy changes the first-hour spacing.
- [ ] Pair conventional gels with water or follow known product instructions.
- [ ] Separate concentrated gels from concentrated drink by about 10-15
  minutes unless the combination was explicitly practiced.
- [ ] Move events away from unsafe terrain by no more than 10-15 minutes where
  possible.
- [ ] Never compensate for a blocked/missed event with a double serving.
- [ ] Add event deadlines, terrain notes, and fallback instructions.
- [ ] For races over 6 h, vary product form and reminders more readily than the
  carbohydrate rate.
- [ ] Add overnight reminders when applicable.

Exit criteria:

- Schedule satisfies all hard constraints and exposes unresolved infeasibility.
- Rolling intake remains near the selected range without unsafe clustering.
- Schedule is deterministic for identical inputs.
- Specification example scenarios pass as integration fixtures.

### Phase 5: Output, metrics, and graphing

Goal: expose the specified plan contract and accurately visualize planned
intake.

Primary files:

- `src/domain/plan.ts`
- `src/planner/planProgress.ts`
- `src/components/CarbProgressChart.tsx`
- `src/components/PlanResults.tsx`
- `src/components/RouteMap.tsx`

Output sections:

- [ ] Duration scenarios and confidence.
- [ ] Target, target range, planned average, expected total, slow-scenario
  availability, and reserve.
- [ ] Pre-start recommendation and effective-first-hour status.
- [ ] Schedule, inventory timeline, graph series, findings, and confidence notes.
- [ ] Schedule event quantity, fluid pairing, terrain note, deadline, and
  fallback.

Graph layers:

- [ ] Source-colored carbohydrate bars in 15-minute intervals.
- [ ] Rolling 60-minute carbohydrate line in g/h.
- [ ] Selected target-range band.
- [ ] Cumulative planned carbohydrate line.
- [ ] Cumulative target line.
- [ ] Product, refill, aid-station, climb, and technical-descent markers.
- [ ] Race-intake and effective-fueling views when pre-start fuel is used.
- [ ] Separate optional fluid and sodium chart.

Summary metrics:

- [ ] Planned total and average race carbohydrate.
- [ ] Median and range of rolling 60-minute intake.
- [ ] Percentage of race time within target range.
- [ ] Maximum 15-minute bolus.
- [ ] Carbohydrate amount and percentage by source.
- [ ] Untested product count.
- [ ] Carbohydrate carried and collected.
- [ ] Reserve duration at target rate.

Exit criteria:

- No graph or label claims to estimate glucose, glycogen, absorption, or energy
  remaining.
- Drink intake is bucketed by time, not distance interpolation.
- Graph calculations are pure and independently tested.

### Phase 6: Guided application workflow

Goal: collect required inputs without presenting one overwhelming form.

Primary files:

- `src/App.tsx`
- `src/components/TimingTargetsEditor.tsx`
- `src/components/InventoryEditor.tsx`
- `src/components/AidStationEditor.tsx`
- New focused components as needed.

Recommended sections:

1. Race route and duration.
2. Runner experience, goal, and tolerance.
3. Conditions, fluid observations, and medical screen.
4. Products and flask preparation.
5. Aid stations, water access, and terrain feeding access.
6. Recommended target review.
7. Generated plan and findings.

Work:

- [ ] Allow expected-time entry and transparent estimation/override.
- [ ] Show guideline range, selected target, tested cap, and explanation before
  generation.
- [ ] Add pre-race meal recency and pre-start gel controls.
- [ ] Show actual drink concentration as the recipe changes.
- [ ] Group findings into blockers, prominent warnings, and informational notes.
- [ ] Link findings to relevant inputs where practical.
- [ ] Keep layout usable on desktop and mobile.
- [ ] Preserve in-browser privacy disclosure, including third-party map tiles.

Exit criteria:

- All minimum required inputs can be entered or explicitly marked unknown.
- Unknown values result in conservative behavior and confidence notes.
- The complete workflow is keyboard usable and responsive.

### Phase 7: Optional modules and education

Goal: complete secondary specification features after the core carbohydrate
planner is stable.

- [ ] Add flexible pre-race meal/loading estimates without generating a rigid
  food menu.
- [ ] Add optional caffeine opt-in, source accounting, individual limit, and
  contraindication handling.
- [ ] Add gut-training recommendations in 5-10 g/h increments and appropriate
  lead-time guidance.
- [ ] Add race-day GI response instructions and stop-prompt escalation.
- [ ] Add the tagged hint library and contextual selection rules.
- [ ] If hint non-repetition is required, add a small versioned local-storage
  record with a 30-day history.
- [ ] Add print/export only after all safety content and versioned schemas are
  included in the exported result.

## Agent work packages

Agents should take packages in this order. Packages sharing the same dependency
level may run in parallel only after their input contracts are merged.

1. **Safety copy and terminology**: Phase 0 only.
2. **Domain contract owner**: Phase 1 contracts and type tests.
3. **Validation owner**: Phase 1 validation after draft contracts stabilize.
4. **Duration owner**: duration scenarios and confidence.
5. **Target owner**: target selection and gut-training recommendation.
6. **Inventory/hydration owner**: flask, fluid, aid-station, and reserve logic.
7. **Scheduler owner**: five-minute carbohydrate schedule against stable
   contracts.
8. **Graph/metrics owner**: graph series and summary metrics after schedule
   events stabilize.
9. **Workflow UI owner**: forms and orchestration after input contracts
   stabilize.
10. **Result UI owner**: findings, graph, map, and timeline after output
    contracts stabilize.
11. **Secondary modules owner**: caffeine, sodium display, education, and hints.
12. **Integration owner**: specification scenarios, browser workflow, docs, and
    release gates.

Each agent must:

- Read the specification sections relevant to its package.
- Avoid changing authoritative numeric thresholds.
- Keep planner logic outside React components.
- Preserve deterministic tie-breaking and document it.
- Update exhaustive event consumers and `DebugPanel` when contracts change.
- Add focused tests and run `npm test` and `npm run build`.
- Update this checklist only for work that has passed its required verification.

## Definition of aligned release

Alignment is complete when:

- [ ] All minimum inputs from specification section 11 are represented.
- [ ] Medical-referral cases do not receive a standard automated plan.
- [ ] Duration scenarios, confidence, target range, tolerance cap, expected
  schedule, slow-scenario supply, and reserve are reported.
- [ ] All carbohydrate sources contribute to one rolling intake calculation.
- [ ] Plans above 60 g/h validate multiple transportable carbohydrates.
- [ ] Standard plans cannot exceed 90 g/h.
- [ ] Pre-start fuel is optional and included in effective-first-hour checks.
- [ ] Inventory, flask, water, terrain, bolus, allergy, and tested-product rules
  are enforced.
- [ ] Graphs and metrics match specification section 7.
- [ ] GI, hydration, hyponatremia, caffeine, and emergency safety content is
  present where relevant.
- [ ] All specification scenarios and release gates in
  `NUTRITION_TEST_PLAN.md` pass.
- [ ] Documentation describes actual behavior without retaining conflicting
  MVP limitations as current guidance.
