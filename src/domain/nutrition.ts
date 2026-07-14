export interface WaterLiquid {
  readonly kind: "water";
  readonly name: string;
  readonly carbsPer100Ml: 0;
}

export interface CarbDrinkLiquid {
  readonly kind: "carbDrink";
  readonly name: string;
  readonly carbsPer100Ml: number;
}

export type Liquid = WaterLiquid | CarbDrinkLiquid;

export interface Flask {
  readonly id: string;
  readonly name: string;
  readonly color: string;
  readonly capacityMl: number;
  readonly startingVolumeMl: number;
  readonly liquid: Liquid;
}

export interface GelType {
  readonly id: string;
  readonly name: string;
  readonly carbsG: number;
  readonly quantity: number;
}

export interface CarbMixRecipe {
  readonly name: string;
  readonly portionSizeG: number;
  readonly carbsPerPortionG: number;
  readonly preparedVolumeMl: number;
}

export function carbMixLiquid(recipe: CarbMixRecipe): CarbDrinkLiquid {
  return {
    kind: "carbDrink",
    name: recipe.name,
    carbsPer100Ml: recipe.carbsPerPortionG / recipe.preparedVolumeMl * 100,
  };
}

export interface Inventory {
  /** Array order is the deterministic tie-break order used by the planner. */
  readonly flasks: readonly Flask[];
  readonly gels: readonly GelType[];
  readonly carbMix?: CarbMixRecipe;
}

export interface AidStation {
  readonly id: string;
  readonly name: string;
  readonly distanceM: number;
  readonly waterAvailable: boolean;
  readonly carbDrink?: CarbDrinkLiquid;
}

export interface PlannerTargets {
  readonly carbsPerHour: number;
  /** When omitted, hydration planning and fluid-shortfall warnings are disabled. */
  readonly fluidMlPerHour?: number;
}

/** Nutrition data used by the duration-aware planner. Values are per serving. */
export type ProductForm = "gel" | "drink_mix" | "chew" | "bar" | "food" | "aid_station";
export type GiTolerance = "good" | "moderate" | "poor" | "unknown";
export type RunnerGoal = "completion" | "performance" | "competitive_performance";
export type Effort = "low" | "moderate" | "high";

export interface NutritionProduct {
  readonly id: string;
  readonly name: string;
  readonly form: ProductForm;
  readonly carbohydrateG: number;
  readonly servingSize?: number;
  readonly glucoseSourceG?: number;
  readonly fructoseSourceG?: number;
  readonly sucroseSourceG?: number;
  readonly caffeineMg?: number;
  readonly sodiumMg?: number;
  readonly fluidMl?: number;
  readonly waterRequiredMl?: number;
  readonly isotonicGel?: boolean;
  readonly testedByRunner: boolean;
  readonly giTolerance: GiTolerance;
  readonly dietaryTags?: readonly string[];
  readonly allergens?: readonly string[];
  readonly quantity: number;
  readonly source?: "carried" | "aid_station";
}

export interface RunnerContext {
  readonly goal: RunnerGoal;
  readonly effort: Effort;
  readonly usualCarbohydrateGPerHour?: number;
  readonly highestTestedCarbohydrateGPerHour?: number;
  readonly longestRecentRunHours?: number;
  readonly recurrentGiSymptoms?: boolean;
  readonly firstTimeFueling?: boolean;
  readonly preRaceMeal: "recent_large" | "adequate" | "unknown";
  /** Whether the runner wants a familiar pre-start gel considered. */
  readonly considerPreStartGel?: boolean;
  readonly dietaryRestrictions?: readonly string[];
  readonly allergies?: readonly string[];
  readonly medicalReferralRequired?: boolean;
  readonly adultConfirmed?: boolean;
  readonly practicedFluidMlPerHour?: readonly [number, number];
  readonly estimatedSweatMlPerHour?: number;
  readonly nightRunning?: boolean;
  readonly caffeineOptIn?: boolean;
  readonly bodyMassKg?: number;
}

export interface DurationEstimateInput {
  readonly expectedHours?: number;
  readonly comparableTrailHours?: number;
  readonly distanceKm: number;
  readonly ascentM: number;
  readonly comparableEffortSpeedKmPerHour?: number;
  readonly courseFactor?: number;
  readonly weatherFactor?: number;
  readonly altitudeFactor?: number;
  readonly aidStopHours?: number;
  readonly technicalTerrain?: boolean;
  readonly heat?: boolean;
  readonly altitude?: boolean;
  readonly darkness?: boolean;
  readonly firstTimeUltra?: boolean;
}

export interface TerrainSegment {
  readonly startMin: number;
  readonly endMin: number;
  readonly type: "climb" | "runnable" | "technical_descent" | "aid_station" | "exposed_hot" | "high_altitude";
  readonly feedingAccess: "good" | "limited" | "unsafe";
}
