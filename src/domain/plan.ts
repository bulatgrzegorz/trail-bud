import type { AidStation, Inventory, Liquid, PlannerTargets } from "./nutrition";
import type { DurationEstimateInput, NutritionProduct, RunnerContext, TerrainSegment } from "./nutrition";
import type { Coordinate, Route } from "./route";

export interface TimingAnchor {
  readonly distanceM: number;
  readonly elapsedSeconds: number;
}

export interface RaceTiming {
  readonly finishTimeSeconds: number;
  readonly anchors: readonly TimingAnchor[];
}

export interface PlannerInputs {
  readonly route: Route;
  readonly timing: RaceTiming;
  readonly targets: PlannerTargets;
  readonly inventory: Inventory;
  readonly aidStations: readonly AidStation[];
  /** Defaults to 15 minutes when omitted. */
  readonly guidanceIntervalSeconds?: number;
  /** Optional upgraded planner inputs. Legacy route/flask inputs remain supported. */
  readonly runner?: RunnerContext;
  readonly durationEstimate?: DurationEstimateInput;
  readonly products?: readonly NutritionProduct[];
  readonly terrain?: readonly TerrainSegment[];
}

export type FindingLevel = "error" | "warning" | "info";
export interface PlanFinding {
  readonly code: string;
  readonly level: FindingLevel;
  readonly field?: string;
  readonly eventId?: string;
}

export interface DurationScenario {
  readonly fastHours: number;
  readonly expectedHours: number;
  readonly slowHours: number;
  readonly confidence: "low" | "medium" | "high";
  readonly explanation: readonly string[];
  readonly factors: Readonly<Record<string, number>>;
}

export interface TargetRecommendation {
  readonly guidelineLowGPerHour: number;
  readonly guidelineHighGPerHour: number;
  readonly selectedGPerHour: number;
  readonly adjustments: readonly string[];
  readonly caps: readonly string[];
  readonly trainingRecommendation?: string;
}

export interface SupplyRequirement {
  readonly requiredCarbohydrateG: number;
  readonly reserveCarbohydrateG: number;
  readonly reliableAidStationCarbohydrateG: number;
  readonly carriedCarbohydrateG: number;
  readonly excludedUnreliableAidStationCarbohydrateG: number;
}

export interface ScheduledNutritionEvent {
  readonly id: string;
  readonly timeMin: number;
  readonly productId?: string;
  readonly productName: string;
  readonly source: "product" | "drink" | "pre_start";
  readonly carbohydrateG: number;
  readonly fluidMl: number;
  readonly sodiumMg: number;
  readonly caffeineMg: number;
  readonly terrainNote: string;
  readonly deadlineMin?: number;
  readonly fallback: string;
}

export interface GraphPoint {
  readonly timeMin: number;
  readonly cumulativeCarbohydrateG: number;
  readonly rolling60CarbohydrateG: number;
  readonly targetCumulativeG: number;
}

export interface NutritionPlanDetails {
  readonly duration: DurationScenario;
  readonly target: TargetRecommendation;
  readonly supply: SupplyRequirement;
  readonly schedule: readonly ScheduledNutritionEvent[];
  readonly graph: readonly GraphPoint[];
  readonly findings: readonly PlanFinding[];
}

export interface PlanPosition extends Coordinate {
  readonly distanceM: number;
  readonly elapsedSeconds: number;
}

export interface DrinkAllocation {
  readonly flaskId: string;
  readonly flaskName: string;
  readonly flaskColor: string;
  readonly liquid: Liquid;
  readonly volumeMl: number;
  readonly carbsG: number;
}

interface PlanEventBase {
  readonly id: string;
}

export interface DrinkEvent extends PlanEventBase {
  readonly kind: "drink";
  readonly from: PlanPosition;
  readonly to: PlanPosition;
  readonly allocations: readonly DrinkAllocation[];
}

export interface GelEvent extends PlanEventBase {
  readonly kind: "gel";
  readonly position: PlanPosition;
  readonly gelTypeId: string;
  readonly gelName: string;
  readonly carbsG: number;
}

export interface PreStartEvent extends PlanEventBase {
  readonly kind: "preStart";
  readonly position: PlanPosition;
  readonly gelTypeId: string;
  readonly gelName: string;
  readonly carbsG: number;
  readonly waterMl: number;
}

export interface RefillEvent extends PlanEventBase {
  readonly kind: "refill";
  readonly position: PlanPosition;
  readonly aidStationId: string;
  readonly aidStationName: string;
  readonly flaskId: string;
  readonly flaskName: string;
  readonly liquid: Liquid;
  readonly volumeMl: number;
  readonly carbsG: number;
  /** True when existing contents must be consumed or discarded first. */
  readonly requiresEmptyFlask: boolean;
}

export type PlanWarningCode =
  | "insufficient-fluid"
  | "insufficient-carbohydrates"
  | "missing-refill-option"
  | "carbohydrate-oversupply"
  | "liquid-switch-requires-empty-flask"
  | "infeasible-leg";

export interface WarningEvent extends PlanEventBase {
  readonly kind: "warning";
  readonly code: PlanWarningCode;
  readonly severity: "warning" | "error";
  readonly message: string;
  readonly position?: PlanPosition;
  readonly endPosition?: PlanPosition;
}

export type PlanEvent = DrinkEvent | GelEvent | PreStartEvent | RefillEvent | WarningEvent;

export interface GelUsageSummary {
  readonly gelTypeId: string;
  readonly gelName: string;
  readonly used: number;
  readonly remaining: number;
}

export interface PlanSummary {
  readonly routeDistanceM: number;
  readonly durationSeconds: number;
  readonly plannedCarbsG: number;
  readonly plannedFluidMl: number;
  readonly averageCarbsPerHour: number;
  readonly averageFluidMlPerHour: number;
  /** Positive means oversupply; negative means shortfall. */
  readonly carbohydrateBalanceG: number;
  /** Positive means oversupply; negative means shortfall. */
  readonly fluidBalanceMl: number;
  readonly startingFluidMl: number;
  readonly refilledFluidMl: number;
  readonly gels: readonly GelUsageSummary[];
  readonly longestLegWithoutRefillM: number;
  readonly assumptions: readonly string[];
  readonly feasible: boolean;
}

export interface PlanResult {
  /** Events are ordered by elapsed time, then by planner generation order. */
  readonly events: readonly PlanEvent[];
  readonly summary: PlanSummary;
  readonly nutrition?: NutritionPlanDetails;
}
