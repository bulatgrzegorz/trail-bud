import type { PlanEvent } from "../domain";
import type { TimingModel } from "./timingModel";

export interface CarbProgressPoint {
  readonly distanceM: number;
  readonly elapsedSeconds: number;
  readonly carbsG: number;
  readonly carbsPerHour: number;
}

export function estimateCarbsConsumedAtDistance(
  events: readonly PlanEvent[],
  distanceM: number,
): number {
  return events.reduce((total, event) => {
    if (event.kind === "preStart") {
      return total + (distanceM >= 0 ? event.carbsG : 0);
    }
    if (event.kind === "gel") {
      return total + (event.position.distanceM <= distanceM ? event.carbsG : 0);
    }
    if (event.kind !== "drink" || distanceM <= event.from.distanceM) return total;

    const intervalDistanceM = event.to.distanceM - event.from.distanceM;
    const fraction = intervalDistanceM <= 0
      ? 1
      : Math.min(1, (distanceM - event.from.distanceM) / intervalDistanceM);
    const drinkCarbsG = event.allocations.reduce(
      (sum, allocation) => sum + allocation.carbsG,
      0,
    );
    return total + drinkCarbsG * fraction;
  }, 0);
}

export function estimateCarbsPerHourAtDistance(
  events: readonly PlanEvent[],
  distanceM: number,
  elapsedSeconds: number,
): number {
  if (elapsedSeconds <= 0) return 0;
  const preStartCarbsG = events.reduce((sum, event) => sum + (event.kind === "preStart" ? event.carbsG : 0), 0);
  return Math.max(0, estimateCarbsConsumedAtDistance(events, distanceM) - preStartCarbsG) / (elapsedSeconds / 3600);
}

export function buildCarbProgressSeries(
  events: readonly PlanEvent[],
  timingModel: TimingModel,
  totalDistanceM: number,
  sampleCount = 120,
): readonly CarbProgressPoint[] {
  const distances = new Set<number>();
  for (let index = 0; index <= sampleCount; index += 1) {
    distances.add(totalDistanceM * index / sampleCount);
  }
  events.forEach((event) => {
    if (event.kind === "drink") {
      distances.add(event.from.distanceM);
      distances.add(event.to.distanceM);
    } else if (event.kind !== "warning" || event.position) {
      const eventPosition = event.kind === "warning" ? event.position : event.position;
      if (eventPosition) distances.add(eventPosition.distanceM);
    }
  });

  return [...distances].sort((a, b) => a - b).map((distanceM) => {
    const elapsedSeconds = timingModel.distanceToElapsedSeconds(distanceM);
    const carbsG = estimateCarbsConsumedAtDistance(events, distanceM);
    return {
      distanceM,
      elapsedSeconds,
      carbsG,
      carbsPerHour: estimateCarbsPerHourAtDistance(events, distanceM, elapsedSeconds),
    };
  });
}
