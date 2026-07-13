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
