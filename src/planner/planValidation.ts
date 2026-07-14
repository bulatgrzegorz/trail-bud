import type { NutritionProduct, PlanFinding, RunnerContext, ScheduledNutritionEvent, SupplyRequirement, TargetRecommendation } from "../domain";

export function validateNutritionPlan(runner: RunnerContext, products: readonly NutritionProduct[], target: TargetRecommendation, supply: SupplyRequirement, schedule: readonly ScheduledNutritionEvent[]): readonly PlanFinding[] {
  const findings: PlanFinding[] = [];
  const add = (code: string, level: PlanFinding["level"]) => findings.push({ code, level });
  if (runner.medicalReferralRequired || runner.adultConfirmed === false) add("medical-referral-required", "error");
  if (target.selectedGPerHour > 90) add("target-above-standard-maximum", "error");
  if (supply.carriedCarbohydrateG + supply.reliableAidStationCarbohydrateG < supply.requiredCarbohydrateG) add("insufficient-slow-scenario-supply", "warning");
  if (supply.excludedUnreliableAidStationCarbohydrateG > 0) add("unreliable-aid-carbohydrate-excluded", "info");
  const hasKnownGlucose = products.some((item) => (item.glucoseSourceG ?? 0) + (item.sucroseSourceG ?? 0) / 2 > 0);
  const hasKnownFructose = products.some((item) => (item.fructoseSourceG ?? 0) + (item.sucroseSourceG ?? 0) / 2 > 0);
  if (target.selectedGPerHour > 60 && (!hasKnownGlucose || !hasKnownFructose)) {
    add(products.some((item) => item.glucoseSourceG !== undefined || item.fructoseSourceG !== undefined || item.sucroseSourceG !== undefined)
      ? "single-transport-carbohydrate-above-60" : "unknown-carbohydrate-composition-above-60", hasKnownGlucose || hasKnownFructose ? "error" : "warning");
  }
  if (products.some((item) => !item.testedByRunner || item.giTolerance === "poor")) add("untested-or-poor-tolerance-product", "warning");
  if (runner.considerPreStartGel && runner.preRaceMeal === "recent_large") add("pre-start-gel-after-recent-large-meal", "warning");
  if (schedule.some((event) => event.source !== "drink" && event.fluidMl > 0 && !products.find((item) => item.id === event.productId)?.isotonicGel)) add("gel-water-pairing-required", "info");
  for (const event of schedule) {
    const bolus = schedule.filter((other) => other.timeMin > event.timeMin - 15 && other.timeMin <= event.timeMin).reduce((sum, other) => sum + other.carbohydrateG, 0);
    if (bolus > 40) { add("carbohydrate-bolus-over-40g", "warning"); break; }
  }
  return findings;
}
