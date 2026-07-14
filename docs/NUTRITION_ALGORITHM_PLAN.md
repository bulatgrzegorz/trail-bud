# Nutrition Planning Algorithm Plan

## Purpose

This document defines the desired deterministic planning pipeline. It is an
implementation companion to `NUTRITION_SPEC_ALIGNMENT_PLAN.md` and the source
specification. It does not replace the source specification's clinical and
safety wording.

## Design constraints

- Pure TypeScript planner modules with no React or browser dependencies.
- Identical inputs produce identical outputs and stable finding codes.
- Five-minute internal time resolution.
- Expected elapsed duration drives scheduled events.
- Slow elapsed duration plus reserve drives supply requirements.
- Hard constraints are checked before soft scoring.
- Fluid, sodium, caffeine, and carbohydrate are accounted separately.
- Do not infer missing product composition or aid-station serving data.
- Do not generate diagnosis or physiological state predictions.

## Proposed module boundaries

```text
src/planner/
  durationEstimate.ts       fast/expected/slow duration and confidence
  targetSelection.ts        guideline range and tolerance-limited target
  preStartPlan.ts           optional pre-start recommendation
  inventoryPlan.ts          products, flasks, station supply, reserve
  hydrationPlan.ts          fluid capacity, sips, and refills
  carbohydratePlan.ts       product scheduling and terrain movement
  planValidation.ts         generated-plan hard errors and warnings
  planProgress.ts           graph buckets, rolling windows, and metrics
  generatePlan.ts           pipeline orchestration only
```

Keep functions small enough to test directly, but do not introduce abstraction
layers that merely rename arithmetic.

## Pipeline

### 1. Validate and normalize inputs

Structural validation must complete before calculations:

- Route, timing, stations, and terrain are ordered and finite.
- Product quantities and nutrition values are non-negative.
- Flask starting volume does not exceed actual capacity.
- Restrictions and allergens do not conflict with selected products.
- Medical screen allows generation of a standard plan.
- Standard mode target cannot exceed 90 g/h.

Normalize source-level carbohydrate data:

- Preserve glucose/maltodextrin and fructose amounts when provided.
- Count known sucrose as approximately half glucose and half fructose.
- Leave unknown composition unknown; never invent a ratio.
- Calculate prepared drink concentration from actual carbohydrate and volume.

### 2. Determine duration scenarios

Use the best available source in priority order:

1. User-entered expected finish time based on comparable races.
2. Predictor based on a comparable trail result.
3. Course-adjusted estimate.
4. Generic kilometer-effort estimate labeled low confidence.

Fallback calculation:

```text
effort_distance_km = distance_km + ascent_m / 100
base_moving_time_h = effort_distance_km / comparable_effort_speed_km_h
expected_time_h = base_moving_time_h
  * course_factor
  * weather_factor
  * altitude_factor
  + expected_aid_station_stop_time_h
```

Rules:

- Include elapsed aid-station stops.
- Let the runner override the result.
- Do not produce a confident estimate from road pace alone.
- Default fast time may be expected minus 10%.
- Default slow time is expected plus 15-25%, with the larger margin for
  technical terrain, heat, altitude, darkness, and first-time ultras.
- Return the factors used and confidence explanation.

### 3. Select guideline range and target

Duration bands:

```text
expected < 0.75 h:  target 0
0.75-1.25 h:       0-30 g/h according to intensity and preference
1.25-2 h:          30-45 g/h
2-3 h:             45-60 g/h
3-6 h:             60-75 g/h
6-12 h:            60-75 g/h
over 12 h:         50-70 g/h
```

Selection procedure:

1. Begin at a deterministic default within the duration range.
2. Move 5-15 g/h toward the high end for competitive/high-intensity goals only
   when demonstrated tolerance permits it.
3. Use the low end for first-time fueling, recurrent GI symptoms, low effort,
   or limited practice.
4. If tested rate is unknown, cap the generated plan at 45 g/h.
5. If tested rate is below the guideline low, use tested rate for race day and
   separately recommend progressive gut training.
6. Never exceed tested rate or 90 g/h.
7. Above 60 g/h, require confirmed glucose/maltodextrin plus fructose or
   sucrose-containing products.

Return:

- Guideline low/high.
- Selected target.
- Adjustments and caps applied.
- Confidence and missing information.
- Separate training recommendation, if applicable.

### 4. Decide pre-start strategy

A pre-start serving is optional. Recommend it only when:

- Expected duration is at least 75-90 minutes or expected intensity is high.
- The exact product was tested.
- A large meal was not just completed.
- It fits the effective first-hour carbohydrate budget.

Default event:

- 20-30 g carbohydrate.
- Time `-10 min`, within the permitted 5-15 minute pre-start window.
- Conventional concentrated gel paired with approximately 150-250 mL water
  or its known label requirement.

Evaluate the effective first hour over `-15 < t <= 45 min`. Do not stack the
pre-start serving on top of a complete first race-hour target.

### 5. Calculate supply requirement

```text
required_carbohydrate_g =
  target_g_per_h * slow_time_h
  + reserve_carbohydrate_g
  - reliable_aid_station_carbohydrate_g
```

Reserve defaults:

- Under 3 h: one familiar 20-30 g serving.
- 3-6 h: 30-60 minutes at target.
- Over 6 h: 60-90 minutes at target.

Only subtract aid-station carbohydrate when product identity, serving size,
availability, and runner tolerance are known. Report carried, collected,
excluded-unreliable, and reserve carbohydrate separately.

### 6. Build fluid and drink baseline

Hydration must not be derived from the carbohydrate target.

Use, in priority order:

1. Practiced fluid/sweat-rate range in similar conditions.
2. User-selected fluid range informed by thirst and conditions.
3. Educational broad range only as context, not a fixed prescription.

At each five-minute bucket:

- Determine a planned sip within the selected fluid range.
- Allocate from an available physical flask.
- Record fluid, carbohydrate, sodium, flask identity, and concentration.
- Never exceed remaining flask volume or carbohydrate.
- Do not instruct extra drinking solely to obtain carbohydrate.

At each aid station:

- Check time to next reliable water source.
- Check fluid range and carrying capacity for the next leg.
- Check remaining fluid and carbohydrate.
- Check mix/sachet inventory.
- Check whether the refill changes concentration or requires an empty flask.
- Preserve explicit fuel-flask classification and separate water access.

Drink baseline rate:

```text
drink_carb_rate_g_h = planned_drink_carbohydrate_g / duration_h
remaining_rate_g_h = max(0, target_rate_g_h - drink_carb_rate_g_h)
```

If drink carbohydrate exceeds the target, reduce mix concentration or choose a
lower-carbohydrate hydration drink. Do not reduce fluid below need solely to
fix carbohydrate oversupply.

### 7. Create candidate carbohydrate events

Represent the schedule on five-minute buckets from race start through expected
finish, plus optional pre-start buckets.

Candidate event rules:

- Begin race fueling within 15-30 minutes for races over 90 minutes.
- Prefer 10-25 g carbohydrate per event.
- Permit a tested 30 g gel as one event.
- Avoid routine boluses above 30-40 g.
- Keep user-facing events approximately 15-30 minutes apart.
- Draw only from available and tolerated product inventory.
- Use drink mix as baseline and products to fill the remaining rolling gap.
- For races over 6 h, increase familiar flavor/texture variety.
- Small protein portions in very long races may be represented but must not
  displace the carbohydrate target.

### 8. Apply terrain and access constraints

Map route/timing segments to five-minute buckets with:

- Terrain type.
- Feeding access: good, limited, or unsafe.
- Water access.
- Aid-station and night-running markers.

Scheduling priority:

1. Runnable safe terrain, hiking climbs, and aid stations.
2. Avoid technical descents and other unsafe access.
3. Avoid a large bolus immediately before a maximal climb for runners prone to
   nausea.
4. Move a blocked event no more than 10-15 minutes where possible.
5. Never create a compensatory double serving.

Every movable event should retain an acceptable deadline. If no valid slot
exists, report a warning or hard error according to the resulting duration
without safe fueling access.

### 9. Apply product-pairing constraints

- A conventional gel requiring water must have water access and its required
  volume assigned.
- An explicitly isotonic gel may omit dedicated water, but hydration remains
  independently planned.
- Do not place concentrated gel with a large concentrated-drink sip by default.
- Separate concentrated gel and concentrated drink by 10-15 minutes unless the
  combination is explicitly marked practiced.
- A concentrated fuel flask requires a separate water plan.
- Above 60 g/h, the selected events across rolling windows must confirm multiple
  transportable carbohydrate sources.

### 10. Score valid schedules

Hard constraints are applied first:

- No unavailable inventory.
- No negative flask state.
- No unsupported water plan.
- No allergy or restriction conflict.
- No known single-transport-only schedule above 60 g/h.
- No standard target above 90 g/h.
- No target above tested tolerance.

Among valid schedules, choose deterministically using priorities equivalent to:

```text
cost =
  10 * sum(rolling_carb_deviation_g ^ 2)
  + 8 * unsafe_terrain_event_count
  + 8 * untested_product_event_count
  + 6 * excessive_bolus_count
  + 6 * hydration_constraint_violation_count
  + 3 * flask_inventory_violation_count
  + 1 * product_switch_count
```

Since hard constraints should already eliminate unsafe candidates, their cost
terms should normally be zero. Use inventory order and then product ID as stable
tie-breakers.

A full combinatorial optimizer is not required initially. A deterministic
greedy candidate pass followed by bounded local movement is acceptable when it
meets all constraints and tests.

### 11. Long-race phases

For races over 6 h:

- Opening 0-2 h: 90-100% of target and avoid an adrenaline-driven spike.
- Middle: 100% target with increased source variety.
- Late: maintain target while preferring easier familiar forms if needed.
- Overnight: increase reminder visibility/frequency.

Phases should primarily change form and reminders, not carbohydrate amount. Do
not deliberately underfuel early or reduce late intake without user experience
supporting that choice.

### 12. Validate generated plan

Hard errors:

- Product schedule exceeds inventory.
- Flask volume or carbohydrate becomes negative.
- No water source supports the fluid plan.
- Product conflicts with allergy or dietary restriction.
- Plan above 60 g/h uses known single-transport carbohydrate only.
- Standard target exceeds 90 g/h.

Prominent warnings:

- Requested target exceeds tested rate.
- Product or pre-start serving is untested.
- Duration confidence is low.
- Slow scenario has insufficient reserve.
- Drink concentration exceeds 10% without fuel-flask handling.
- More than 40 g is scheduled within 15 minutes.
- Gel requiring water lacks water access.
- Opted-in caffeine exceeds 6 mg/kg or lower individual limit.
- Planned fluid could exceed estimated sweat loss.
- Unsafe terrain prevents intake for 45-60 minutes.

Information:

- Race too short to require fueling.
- Pre-start serving is optional because recent meal was adequate.
- Unreliable aid-station nutrition was excluded.
- Ultra energy expenditure will exceed planned intake; eliminating the deficit
  is not the goal.

### 13. Produce graph series and metrics

For event carbohydrate `c_i` at event time `t_i`:

```text
cumulative_carbohydrate(t) = sum(c_i where t_i <= t)
rolling_60_min_carbohydrate(t) = sum(c_i where t - 60 min < t_i <= t)
target_cumulative(t) = target_g_per_h * max(0, t_hours)
```

Drink intake must already be represented as discrete sips. Do not interpolate
the entire drink interval by route distance.

Produce:

- 15-minute carbohydrate buckets by source.
- Rolling 60-minute intake.
- Target range and cumulative target.
- Cumulative planned carbohydrate.
- Race-intake and effective-fueling series.
- Optional separate fluid and sodium series.
- Median/range rolling intake, time in range, maximum 15-minute bolus, source
  breakdown, untested product count, carried/collected carbohydrate, and reserve
  duration.

## Race-day symptom fallback content

Schedule events should include a non-diagnostic fallback:

- Mild fullness/sloshing: slow briefly, use smaller sips, avoid stacking gel on
  concentrated drink, and resume gradually.
- Nausea/bloating: reduce bolus size, use water or lower-concentration sources,
  review fluid, and never double a missed serving.
- Repeated vomiting, severe pain, blood in stool, confusion, inability to keep
  fluid down, or worsening systemic symptoms: stop automated prompts and seek
  race medical support.

The planner should not attempt to dynamically diagnose or prescribe treatment.

## Orchestration pseudocode

```text
generatePlan(inputs):
  normalized = validateAndNormalize(inputs)
  if normalized has blocking findings:
    return blocked result

  duration = estimateDurationScenarios(normalized)
  target = selectCarbohydrateTarget(normalized.runner, duration.expected)
  preStart = selectPreStartStrategy(normalized, target)
  supply = calculateSlowScenarioSupply(normalized, duration.slow, target)

  hydration = buildHydrationAndDrinkBaseline(
    normalized,
    duration.expected,
    duration.slow
  )

  schedule = buildCarbohydrateSchedule(
    normalized,
    duration.expected,
    target,
    preStart,
    hydration.sips,
    supply
  )

  schedule = moveEventsForTerrainAndPairing(schedule, normalized)
  findings = validateGeneratedPlan(normalized, duration, target, supply,
    hydration, schedule)
  graph = buildGraphSeries(schedule, hydration, target, duration)
  metrics = calculatePlanMetrics(graph, schedule, supply)

  return assembleOutput(duration, target, preStart, schedule, supply,
    hydration, graph, metrics, findings)
```
