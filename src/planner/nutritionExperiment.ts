import type { PlanEvent } from "../domain";
import type { TimingModel } from "./timingModel";

export type NutritionDraftItem = NutritionDraftGel | NutritionDraftDrink;

export interface NutritionDraftGel {
  readonly id: string;
  readonly kind: "gel";
  readonly distanceM: number;
  readonly carbsG: number;
  readonly name: string;
  readonly preStart?: boolean;
}

export interface NutritionDraftDrink {
  readonly id: string;
  readonly kind: "drink";
  readonly fromDistanceM: number;
  readonly toDistanceM: number;
  readonly carbsG: number;
  readonly name: string;
}

export interface NutritionDraftPoint {
  readonly distanceM: number;
  readonly elapsedSeconds: number;
  readonly carbsG: number;
  readonly carbsPerHour: number;
}

export function createNutritionDraft(events: readonly PlanEvent[]): readonly NutritionDraftItem[] {
  return events.flatMap((event): NutritionDraftItem[] => {
    if (event.kind === "gel" || event.kind === "preStart") {
      return [{ id: `draft-${event.id}`, kind: "gel", distanceM: event.position.distanceM, carbsG: event.carbsG, name: event.gelName, preStart: event.kind === "preStart" }];
    }
    if (event.kind !== "drink") return [];
    const carbsG = event.allocations.reduce((sum, allocation) => sum + allocation.carbsG, 0);
    if (carbsG <= 0) return [];
    const names = [...new Set(event.allocations.filter((allocation) => allocation.carbsG > 0).map((allocation) => allocation.liquid.name))];
    return [{
      id: `draft-${event.id}`,
      kind: "drink",
      fromDistanceM: event.from.distanceM,
      toDistanceM: event.to.distanceM,
      carbsG,
      name: names.join(" + ") || "Carb drink",
    }];
  });
}

export function estimateDraftCarbsAtDistance(items: readonly NutritionDraftItem[], distanceM: number): number {
  return items.reduce((total, item) => {
    if (item.kind === "gel") return total + (item.distanceM <= distanceM ? item.carbsG : 0);
    if (distanceM <= item.fromDistanceM) return total;
    const spanM = item.toDistanceM - item.fromDistanceM;
    const fraction = spanM <= 0 ? 1 : Math.min(1, (distanceM - item.fromDistanceM) / spanM);
    return total + item.carbsG * fraction;
  }, 0);
}

export function totalDraftCarbs(items: readonly NutritionDraftItem[]): number {
  return items.reduce((total, item) => total + item.carbsG, 0);
}

function estimateDraftRaceCarbsAtDistance(items: readonly NutritionDraftItem[], distanceM: number): number {
  const preStartCarbsG = items.reduce((sum, item) => sum + (item.kind === "gel" && item.preStart ? item.carbsG : 0), 0);
  return Math.max(0, estimateDraftCarbsAtDistance(items, distanceM) - preStartCarbsG);
}

export function buildNutritionDraftSeries(
  items: readonly NutritionDraftItem[],
  timingModel: TimingModel,
  totalDistanceM: number,
  sampleCount = 120,
): readonly NutritionDraftPoint[] {
  const distances = new Set<number>();
  for (let index = 0; index <= sampleCount; index += 1) distances.add(totalDistanceM * index / sampleCount);
  items.forEach((item) => {
    if (item.kind === "gel") distances.add(item.distanceM);
    else {
      distances.add(item.fromDistanceM);
      distances.add(item.toDistanceM);
    }
  });
  return [...distances].sort((a, b) => a - b).map((distanceM) => {
    const elapsedSeconds = timingModel.distanceToElapsedSeconds(distanceM);
    const carbsG = estimateDraftCarbsAtDistance(items, distanceM);
    return { distanceM, elapsedSeconds, carbsG, carbsPerHour: elapsedSeconds > 0 ? estimateDraftRaceCarbsAtDistance(items, distanceM) / (elapsedSeconds / 3600) : 0 };
  });
}
