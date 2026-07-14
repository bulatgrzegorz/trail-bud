import type { NutritionProduct, RunnerContext, ScheduledNutritionEvent, TargetRecommendation } from "../domain";

export function selectPreStartStrategy(runner: RunnerContext, expectedHours: number, target: TargetRecommendation, products: readonly NutritionProduct[]): ScheduledNutritionEvent | undefined {
  if (runner.considerPreStartGel !== true) return undefined;
  const product = products.find((item) => item.form === "gel" && item.testedByRunner && item.giTolerance !== "poor" && item.carbohydrateG >= 20 && item.carbohydrateG <= 30);
  if (!product || target.selectedGPerHour === 0) return undefined;
  return {
    id: "pre-start", timeMin: -10, productId: product.id, productName: product.name, source: "pre_start",
    carbohydrateG: product.carbohydrateG, fluidMl: product.isotonicGel ? 0 : product.waterRequiredMl ?? 200,
    sodiumMg: product.sodiumMg ?? 0, caffeineMg: product.caffeineMg ?? 0, terrainNote: "Pre-start; use familiar race-day routine.",
    deadlineMin: -5, fallback: "Skip rather than doubling the first race serving.",
  };
}
