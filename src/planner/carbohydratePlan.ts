import type { DrinkEvent, GelEvent, PlannerInputs, WarningEvent } from "../domain";
import type { TimingModel } from "./timingModel";

export interface CarbohydratePlanResult {
  readonly events: readonly (GelEvent | WarningEvent)[];
  readonly gelCarbsG: number;
  readonly gelUsage: readonly number[];
  readonly hasError: boolean;
}

export function buildCarbohydratePlan(inputs: PlannerInputs, model: TimingModel, drinkEvents: readonly DrinkEvent[], effectiveFirstHourPreStartCarbsG = 0): CarbohydratePlanResult {
  const remaining = inputs.inventory.gels.map((gel) => gel.quantity);
  const used = inputs.inventory.gels.map(() => 0);
  const events: (GelEvent | WarningEvent)[] = [];
  let gelCarbsG = 0;
  let drinkCarbsG = 0;
  let gelNumber = 0;
  let warningNumber = 0;

  const interval = inputs.guidanceIntervalSeconds ?? 900;
  const checkpointSet = new Set<number>([inputs.timing.finishTimeSeconds]);
  for (let time = interval; time < inputs.timing.finishTimeSeconds; time += interval) checkpointSet.add(time);
  drinkEvents.forEach((drink) => checkpointSet.add(drink.to.elapsedSeconds));
  const checkpoints = [...checkpointSet].sort((a, b) => a - b);

  for (const checkpoint of checkpoints) {
    for (const drink of drinkEvents.filter((event) => event.to.elapsedSeconds === checkpoint)) {
      drinkCarbsG += drink.allocations.reduce((sum, allocation) => sum + allocation.carbsG, 0);
    }
    const targetG = checkpoint * inputs.targets.carbsPerHour / 3600;
    const preStartCreditG = checkpoint <= 45 * 60 ? effectiveFirstHourPreStartCarbsG : 0;
    let deficitG = targetG - drinkCarbsG - gelCarbsG - preStartCreditG;
    while (deficitG > 0) {
      const available = inputs.inventory.gels
        .map((gel, index) => ({ gel, index }))
        .filter(({ index }) => remaining[index] > 0);
      if (available.length === 0) break;
      const smallest = Math.min(...available.map(({ gel }) => gel.carbsG));
      if (deficitG + 1e-7 < smallest / 2) break;
      let selected = available[0];
      for (const candidate of available.slice(1)) {
        if (Math.abs(candidate.gel.carbsG - deficitG) < Math.abs(selected.gel.carbsG - deficitG)) selected = candidate;
      }
      remaining[selected.index] -= 1;
      used[selected.index] += 1;
      gelCarbsG += selected.gel.carbsG;
      deficitG -= selected.gel.carbsG;
      const gelTime = checkpoint === inputs.timing.finishTimeSeconds
        ? Math.max(0, checkpoint - interval)
        : checkpoint;
      const gelDistanceM = model.elapsedSecondsToDistance(gelTime);
      events.push({
        id: `gel-${++gelNumber}`,
        kind: "gel",
        position: {
          ...model.coordinateAtDistance(gelDistanceM),
          distanceM: gelDistanceM,
          elapsedSeconds: gelTime,
        },
        gelTypeId: selected.gel.id,
        gelName: selected.gel.name,
        carbsG: selected.gel.carbsG,
      });
    }
  }

  const targetG = inputs.timing.finishTimeSeconds * inputs.targets.carbsPerHour / 3600;
  const balanceG = drinkCarbsG + gelCarbsG - targetG;
  const smallestGelG = Math.min(...inputs.inventory.gels.map((gel) => gel.carbsG));
  const acceptableShortfallG = Number.isFinite(smallestGelG) ? smallestGelG / 2 : 0;
  const hasError = balanceG + acceptableShortfallG < -1e-7;
  if (hasError) {
    const distanceM = inputs.route.totalDistanceM;
    events.push({
      id: `carb-warning-${++warningNumber}`,
      kind: "warning",
      code: "insufficient-carbohydrates",
      severity: "error",
      message: `Available carbohydrate is ${Math.round(-balanceG)} g below the race target.`,
      position: { ...model.coordinateAtDistance(distanceM), distanceM, elapsedSeconds: inputs.timing.finishTimeSeconds },
    });
  } else if (balanceG > Math.max(10, targetG * 0.1)) {
    const distanceM = inputs.route.totalDistanceM;
    events.push({
      id: `carb-warning-${++warningNumber}`,
      kind: "warning",
      code: "carbohydrate-oversupply",
      severity: "warning",
      message: `The plan supplies ${Math.round(balanceG)} g above the race target.`,
      position: { ...model.coordinateAtDistance(distanceM), distanceM, elapsedSeconds: inputs.timing.finishTimeSeconds },
    });
  }

  return { events, gelCarbsG, gelUsage: used, hasError };
}
