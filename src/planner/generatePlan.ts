import type { PlanEvent, PlannerInputs, PlanResult } from "../domain";
import { buildCarbohydratePlan } from "./carbohydratePlan";
import { buildHydrationPlan } from "./hydrationPlan";
import { createTimingModel } from "./timingModel";
import { validatePlannerInputs } from "./validation";

function eventTime(event: PlanEvent): number {
  if (event.kind === "drink") return event.from.elapsedSeconds;
  if (event.kind === "warning") return event.position?.elapsedSeconds ?? Number.POSITIVE_INFINITY;
  return event.position.elapsedSeconds;
}

export function generatePlan(inputs: PlannerInputs): PlanResult {
  const validation = validatePlannerInputs(inputs);
  if (!validation.valid) {
    throw new TypeError(`Invalid planner inputs: ${validation.errors.map((error) => `${error.field}: ${error.message}`).join("; ")}`);
  }

  const model = createTimingModel(inputs.route, inputs.timing);
  const hydration = buildHydrationPlan(inputs, model);
  const carbohydrate = buildCarbohydratePlan(inputs, model, hydration.drinkEvents);
  const indexedEvents = [...hydration.events, ...carbohydrate.events].map((event, index) => ({ event, index }));
  indexedEvents.sort((a, b) => eventTime(a.event) - eventTime(b.event) || a.index - b.index);

  const durationHours = inputs.timing.finishTimeSeconds / 3600;
  const targetFluidMl = durationHours * (inputs.targets.fluidMlPerHour ?? 0);
  const targetCarbsG = durationHours * inputs.targets.carbsPerHour;
  const plannedCarbsG = hydration.drinkCarbsG + carbohydrate.gelCarbsG;
  const stations = inputs.aidStations.map((station) => station.distanceM);
  const legBoundaries = [0, ...stations, inputs.route.totalDistanceM];
  let longestLegWithoutRefillM = 0;
  for (let index = 1; index < legBoundaries.length; index += 1) {
    longestLegWithoutRefillM = Math.max(longestLegWithoutRefillM, legBoundaries[index] - legBoundaries[index - 1]);
  }
  const carbohydrateBalanceG = plannedCarbsG - targetCarbsG;
  const fluidBalanceMl = inputs.targets.fluidMlPerHour === undefined
    ? 0
    : hydration.plannedFluidMl - targetFluidMl;

  return {
    events: indexedEvents.map(({ event }) => event),
    summary: {
      routeDistanceM: inputs.route.totalDistanceM,
      durationSeconds: inputs.timing.finishTimeSeconds,
      plannedCarbsG,
      plannedFluidMl: hydration.plannedFluidMl,
      averageCarbsPerHour: plannedCarbsG / durationHours,
      averageFluidMlPerHour: hydration.plannedFluidMl / durationHours,
      carbohydrateBalanceG,
      fluidBalanceMl,
      startingFluidMl: inputs.inventory.flasks.reduce((sum, flask) => sum + flask.startingVolumeMl, 0),
      refilledFluidMl: hydration.refilledFluidMl,
      gels: inputs.inventory.gels.map((gel, index) => ({
        gelTypeId: gel.id,
        gelName: gel.name,
        used: carbohydrate.gelUsage[index],
        remaining: gel.quantity - carbohydrate.gelUsage[index],
      })),
      longestLegWithoutRefillM,
      assumptions: [
        inputs.targets.fluidMlPerHour === undefined
          ? "No fluid target was set. Carb drink is consumed before each aid station and by the finish; compatible carb flasks are refilled to capacity. Hydration adequacy and water needs are not assessed."
          : `Fluid is allocated from carb-dense flask contents first, with inventory order breaking ties, in intervals no longer than ${(inputs.guidanceIntervalSeconds ?? 900) / 60} minutes.`,
        "Compatible flask contents are preserved during refills; carb-dense matching contents are refilled before water. Gel selection minimizes the remaining cumulative carbohydrate deficit.",
        "Changing an incompatible flask liquid requires consuming or discarding its prior contents.",
      ],
      feasible: !hydration.hasError && !carbohydrate.hasError && fluidBalanceMl >= -1e-7,
    },
  };
}
