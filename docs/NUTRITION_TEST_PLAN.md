# Nutrition Specification Test Plan

## Purpose

This document defines the verification required for alignment with
`../../trail-race-nutrition-strategy-specification.md`. Every implementation work
package must add focused tests before updating its checklist in
`NUTRITION_SPEC_ALIGNMENT_PLAN.md`.

## Test layers

### Unit tests

Test pure calculations and individual validation rules. Proposed files:

```text
src/planner/durationEstimate.test.ts
src/planner/targetSelection.test.ts
src/planner/preStartPlan.test.ts
src/planner/inventoryPlan.test.ts
src/planner/hydrationPlan.test.ts
src/planner/carbohydratePlan.test.ts
src/planner/planValidation.test.ts
src/planner/planProgress.test.ts
src/planner/validation.test.ts
```

### Integration tests

Use `src/planner/specificationScenarios.test.ts` for complete planner inputs and
stable outputs. Avoid snapshotting whole results when focused assertions better
describe required behavior.

### Component tests

The project currently lacks a DOM component-test setup. Add an appropriate
Vitest DOM environment and React Testing Library when guided workflow work
begins. Cover at least:

- Duration/target recommendation and override constraints.
- Product and flask preparation editing.
- Grouped hard errors, warnings, and informational notes.
- Generated summary, disclaimer, and emergency content.
- Carb chart datasets and accessible textual summary.

### Browser workflow

Add one browser-level test after the core workflow stabilizes:

1. Upload the representative GPX.
2. Enter runner context and expected time.
3. Select products and prepare flasks.
4. Configure aid stations.
5. Generate a plan.
6. Verify target rationale, schedule, reserve, graph, warnings, and disclaimer.
7. Repeat at a narrow mobile viewport.

Choose the browser test dependency only when this phase begins; do not add it
during pure planner work.

## Duration tests

- [ ] Explicit expected time takes priority over estimates.
- [ ] Comparable trail result is preferred over generic course estimate.
- [ ] Kilometer-effort fallback uses `distance + ascent / 100`.
- [ ] Aid-station stop duration contributes to elapsed time.
- [ ] Course, weather, and altitude factors are reported.
- [ ] Distance-only estimate is low confidence.
- [ ] Road pace alone does not produce high confidence.
- [ ] Default fast time is optimistic but below expected time.
- [ ] Slow margin grows for technical terrain, heat, altitude, darkness, and
  first-time ultra context.
- [ ] User override is preserved with an explanation.
- [ ] Fast, expected, and slow times remain ordered and positive.

## Target-selection tests

Test boundaries immediately below, at, and above each threshold:

- [ ] Under 0.75 h returns 0 g/h.
- [ ] 0.75-1.25 h returns a value in 0-30 g/h.
- [ ] 1.25-2 h returns a value in 30-45 g/h.
- [ ] 2-3 h returns a value in 45-60 g/h.
- [ ] 3-6 h returns a value in 60-75 g/h.
- [ ] 6-12 h returns a value in 60-75 g/h.
- [ ] Over 12 h returns a value in 50-70 g/h.
- [ ] Competitive/high-intensity adjustment stays within demonstrated
  tolerance.
- [ ] First-time fueling, recurrent GI symptoms, and low effort select the low
  end.
- [ ] Unknown tested rate caps generated target at 45 g/h.
- [ ] Tested rate below guideline low becomes the race target.
- [ ] Separate gut-training advice is produced when appropriate.
- [ ] No standard target exceeds 90 g/h.
- [ ] Body mass does not directly scale the during-race target.
- [ ] Above 60 g/h requires confirmed multiple transportable carbohydrate.

## Pre-start tests

- [ ] Eligible event produces a familiar 20-30 g serving at `-10 min` by
  default.
- [ ] Short race with a recent normal meal does not automatically add a gel.
- [ ] Untested gel does not receive a normal recommendation.
- [ ] Recent large meal suppresses automatic recommendation.
- [ ] Conventional gel includes known water requirement.
- [ ] Isotonic gel does not invent a dedicated water requirement.
- [ ] Pre-start carbohydrate is counted over `-15..45 min`.
- [ ] Pre-start and first race-hour events cannot accidentally stack above the
  permitted rolling range.

## Product and composition tests

- [ ] Every supported product form validates.
- [ ] Actual serving quantity determines nutrition totals.
- [ ] Drink concentration uses carbohydrate divided by prepared volume times
  100.
- [ ] 30 g/500 mL equals 6% and 60 g/500 mL equals 12%.
- [ ] Known sucrose contributes half glucose and half fructose.
- [ ] Unknown source data remains unknown and creates a warning above 60 g/h.
- [ ] Known single-transport products cause a hard error above 60 g/h.
- [ ] Untested and poor-tolerance products are surfaced.
- [ ] Allergy and dietary conflicts are blocking.
- [ ] Caffeine, sodium, contained fluid, and water requirement are counted from
  every scheduled source.

## Inventory and reserve tests

- [ ] Expected duration determines the main schedule quantity.
- [ ] Slow duration determines available/carried supply.
- [ ] Under-3-hour reserve is one extra serving.
- [ ] Three-to-six-hour reserve is 30-60 minutes of target.
- [ ] Over-six-hour reserve is 60-90 minutes of target.
- [ ] Reliable quantified aid-station carbohydrate is subtracted.
- [ ] Unreliable or unquantified station food is not subtracted and produces an
  informational note.
- [ ] Product quantity cannot become negative.
- [ ] Powder/sachet inventory cannot become negative.
- [ ] Flask volume and carbohydrate cannot become negative.
- [ ] Arbitrary flask capacity is respected; 500 mL is never assumed.
- [ ] Refill concentration is recalculated after actual mix and volume changes.
- [ ] Insufficient slow-scenario reserve produces a prominent warning.

## Hydration tests

- [ ] Practiced range is preferred over generic context.
- [ ] Carbohydrate target does not force extra drinking.
- [ ] Low fluid need can be met with non-drink carbohydrate sources.
- [ ] High fluid need can use a lower-concentration drink without underfueling.
- [ ] Fuel flask requires a separate water plan.
- [ ] No reliable water source for a planned leg is blocking.
- [ ] Carrying capacity is checked to the next reliable source.
- [ ] Planned fluid above estimated sweat loss produces a warning.
- [ ] Planner never recommends drinking to gain body mass.
- [ ] Sodium accounting follows actual fluid/product events.

## Scheduler tests

- [ ] Internal event times are on five-minute resolution.
- [ ] User-facing events are normally 15-30 minutes apart.
- [ ] Drink intake is represented as discrete portions.
- [ ] Drink carbohydrate forms the baseline before products fill the gap.
- [ ] Preferred event size is 10-25 g.
- [ ] Tested 30 g gel is permitted.
- [ ] More than 40 g within 15 minutes produces a warning.
- [ ] Multiple products are not stacked merely to catch up a missed event.
- [ ] Fueling begins within 15-30 minutes for races over 90 minutes.
- [ ] Technical descent moves an event by no more than 10-15 minutes when a
  valid nearby slot exists.
- [ ] Unsafe terrain does not receive a feed event.
- [ ] Maximal-climb nausea preference moves a large event when possible.
- [ ] Gel requiring water is paired with available water.
- [ ] Concentrated gel and concentrated drink are separated by 10-15 minutes
  unless explicitly practiced.
- [ ] Long unsafe segment of 45-60 minutes produces a warning.
- [ ] Schedule is identical for identical inputs.
- [ ] Inventory order and product ID provide documented stable tie-breaks.

## Long-race tests

- [ ] Opening two hours remain at 90-100% of target without a spike.
- [ ] Middle and late phases maintain target when tolerated.
- [ ] Form and flavor variety increase without displacing carbohydrate.
- [ ] Night phase adds reminders.
- [ ] Easier-to-consume familiar forms are preferred late when configured.
- [ ] Planned reduction is not introduced without runner experience supporting
  it.

## Graph and metric tests

- [ ] Fifteen-minute buckets total to planned carbohydrate.
- [ ] Buckets preserve source breakdown.
- [ ] Rolling 60-minute calculation uses `t - 60 < event <= t`.
- [ ] Cumulative carbohydrate includes every event at or before time.
- [ ] Cumulative target starts at zero at the gun.
- [ ] Race-intake view excludes pre-start intake.
- [ ] Effective-fueling view includes the pre-start window.
- [ ] Drink carbohydrate uses time-bucketed sips, not distance interpolation.
- [ ] Median and range of rolling intake are correct.
- [ ] Percentage of race time in target range is correct.
- [ ] Maximum 15-minute bolus is correct.
- [ ] Source amounts and percentages sum correctly.
- [ ] Carried, collected, and reserve metrics reconcile with inventory.
- [ ] No chart labels imply glucose, glycogen, absorption, or energy remaining.

## Validation and medical-screen tests

- [ ] Diabetes/recurrent hypoglycemia triggers referral rather than a normal
  plan.
- [ ] Kidney, heart, GI, or metabolic disease triggers referral.
- [ ] Pregnancy triggers referral.
- [ ] Eating-disorder/restrictive-eating history triggers referral.
- [ ] Relevant medication triggers referral.
- [ ] Minor status triggers referral.
- [ ] Recurrent severe exercise-associated GI symptoms trigger referral.
- [ ] Standard target above 90 g/h is blocking.
- [ ] Allergy conflict is blocking.
- [ ] Missing water support is blocking.
- [ ] Low duration confidence is prominent but not necessarily blocking.
- [ ] Required emergency symptom content is always available with generated
  plans.
- [ ] Automated output never attempts diagnosis.

## Specification integration scenarios

### Scenario A: 90-minute competitive trail race

Inputs:

- Tested pre-race meal 2.5 hours before.
- Competitive effort.
- Familiar gels.

Assertions:

- Target is approximately 30 g/h and expected race total approximately 45 g.
- A pre-start option uses 20-25 g followed by another serving around 35-45
  minutes, or the no-pre-start option schedules around 20 and 55 minutes.
- Effective-first-hour calculation includes pre-start fuel.

### Scenario B: Four-hour mountain race

Inputs:

- Tested 70 g/h.
- Two 500 mL flasks.
- Expected fluid 500 mL/h.
- Prepared carbohydrate drink provides 40 g per 500 mL.
- Familiar 30 g gels.

Assertions:

- Target is 70 g/h and expected carbohydrate is 280 g.
- Drink contributes approximately 40 g/h.
- Product fills approximately 30 g/h without unsafe clustering.
- Gels use water where possible rather than a concentrated drink bolus.
- Supply covers slow scenario plus reserve.

### Scenario C: Ten-hour ultra

Inputs:

- Completion goal.
- Tested 65 g/h.
- Sweet-flavor fatigue history.
- Twelve-hour slow scenario.

Assertions:

- Target remains approximately 60-65 g/h.
- Expected total is approximately 600-650 g.
- Slow-scenario inventory and reserve are explicit.
- Middle/late schedule introduces familiar food variety without lowering the
  carbohydrate target by default.
- Night/low-attention reminders appear when configured.

### Additional safety scenarios

- [ ] Under-45-minute race generates no required carbohydrate and an info note.
- [ ] Unknown tolerance on a four-hour race is capped at 45 g/h with gut-training
  advice.
- [ ] Requested 70 g/h with known glucose-only products is blocked.
- [ ] Twelve-percent hydration drink without fuel-flask classification and
  separate water warns or blocks according to the resulting water plan.
- [ ] Conventional gel on a waterless leg is not scheduled as valid.
- [ ] Missed/blocked terrain event does not produce a double serving afterward.
- [ ] Insufficient slow-scenario supply is not hidden by an adequate expected
  schedule.

## UI acceptance checks

- [ ] Required inputs can be completed using keyboard only.
- [ ] Unknown values can be selected explicitly and explain conservative caps.
- [ ] Blocking findings are visually distinct from warnings and notes.
- [ ] Every plan shows the complete required disclaimer.
- [ ] Emergency and GI response content is easy to locate.
- [ ] Target rationale and tested-rate cap are visible before generation.
- [ ] Concentration updates as mix quantity or flask volume changes.
- [ ] Graph has an accessible textual summary.
- [ ] Desktop and mobile layouts remain usable without horizontal page overflow.
- [ ] Stale plans remain clearly marked or are hidden after relevant input
  changes.

## Regression coverage

Retain coverage for:

- GPX parsing, namespaces, route points, and disconnected segments.
- Route projection and coordinate interpolation.
- Piecewise distance/time conversion.
- Physical flask identity and refill compatibility.
- Aid-station map positioning.
- Deterministic event ordering.
- Debug report coordinate redaction.

Update or remove tests that intentionally encode superseded behavior, including:

- Accepting a carbohydrate shortfall merely because it is below half a gel.
- Crediting a merged drink only at interval completion.
- Treating average-since-start as the required carbohydrate-rate graph.
- Allowing multiple gels at one checkpoint without bolus validation.

## Release gates

Every merged work package must pass:

```bash
npm test
npm run build
```

The aligned release additionally requires:

- [ ] All specification integration scenarios pass.
- [ ] Component and browser workflow checks pass on desktop and mobile.
- [ ] No TypeScript errors or unhandled exhaustive event cases.
- [ ] No generated event exceeds inventory or flask state.
- [ ] No normal generated target violates tolerance, transport, or 90 g/h rules.
- [ ] Required safety wording has product/clinical review against the source
  specification.
- [ ] `docs/ARCHITECTURE.md` and `docs/PLANNER.md` describe implemented behavior.
- [ ] GitHub Pages production build loads with the configured base path.
