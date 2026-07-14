import type { NutritionProduct, PlanEvent, PlannerInputs, PlanResult, RunnerContext } from "../domain";
import { buildCarbohydratePlan } from "./carbohydratePlan";
import { estimateDurationScenarios } from "./durationEstimate";
import { buildHydrationPlan } from "./hydrationPlan";
import { calculateSupplyRequirement } from "./inventoryPlan";
import { validateNutritionPlan } from "./planValidation";
import { buildNutritionGraph } from "./planProgressV2";
import { selectPreStartStrategy } from "./preStartPlan";
import { buildCarbohydrateSchedule } from "./nutritionScheduler";
import { selectCarbohydrateTarget } from "./targetSelection";
import { createTimingModel } from "./timingModel";
import { validatePlannerInputs } from "./validation";

function eventTime(event: PlanEvent): number {
  if (event.kind === "drink") return event.from.elapsedSeconds;
  if (event.kind === "warning") return event.position?.elapsedSeconds ?? Number.POSITIVE_INFINITY;
  return event.position.elapsedSeconds;
}

function legacyProducts(inputs: PlannerInputs): readonly NutritionProduct[] {
  return inputs.products ?? [
    ...inputs.inventory.gels.map((gel) => ({ id: gel.id, name: gel.name, form: "gel" as const, carbohydrateG: gel.carbsG, quantity: gel.quantity, testedByRunner: true, giTolerance: "good" as const, waterRequiredMl: 200 })),
    ...inputs.inventory.flasks.filter((flask) => flask.liquid.kind === "carbDrink").map((flask) => ({ id: `flask-${flask.id}`, name: flask.liquid.name, form: "drink_mix" as const, carbohydrateG: flask.liquid.carbsPer100Ml * flask.startingVolumeMl / 100, fluidMl: flask.startingVolumeMl, quantity: 1, testedByRunner: true, giTolerance: "good" as const })),
  ];
}

function defaultRunner(inputs: PlannerInputs): RunnerContext {
  return inputs.runner ?? { goal: "completion", effort: "moderate", highestTestedCarbohydrateGPerHour: inputs.targets.carbsPerHour, preRaceMeal: "unknown", adultConfirmed: true };
}

export function generatePlan(inputs: PlannerInputs): PlanResult {
  const validation = validatePlannerInputs(inputs);
  if (!validation.valid) {
    throw new TypeError(`Invalid planner inputs: ${validation.errors.map((error) => `${error.field}: ${error.message}`).join("; ")}`);
  }

  const durationHours = inputs.timing.finishTimeSeconds / 3600;
  const runner = defaultRunner(inputs);
  const duration = estimateDurationScenarios(inputs.durationEstimate ?? {
    expectedHours: durationHours,
    distanceKm: inputs.route.totalDistanceM / 1000,
    ascentM: 0,
  });
  const target = selectCarbohydrateTarget(runner, duration.expectedHours);
  const products = legacyProducts(inputs);
  const preStart = selectPreStartStrategy(runner, duration.expectedHours, target, products);
  const preStartGelIndex = preStart ? inputs.inventory.gels.findIndex((gel) => gel.id === preStart.productId) : -1;
  const raceInputs = preStartGelIndex < 0 ? inputs : {
    ...inputs,
    inventory: {
      ...inputs.inventory,
      gels: inputs.inventory.gels.map((gel, index) => index === preStartGelIndex ? { ...gel, quantity: gel.quantity - 1 } : gel),
    },
  };
  const model = createTimingModel(inputs.route, inputs.timing);
  const hydration = buildHydrationPlan(raceInputs, model);
  const carbohydrate = buildCarbohydratePlan(raceInputs, model, hydration.drinkEvents, preStart?.carbohydrateG ?? 0);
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

  const supply = calculateSupplyRequirement(products, duration.slowHours, target.selectedGPerHour);
  const schedule = buildCarbohydrateSchedule(products, duration.expectedHours, target.selectedGPerHour, inputs.terrain ?? [], preStart);
  const findings = [...validateNutritionPlan(runner, products, target, supply, schedule)];
  if (duration.confidence === "low") findings.push({ code: "low-duration-confidence", level: "warning" });
  if (target.selectedGPerHour === 0) findings.push({ code: "race-too-short-to-require-fueling", level: "info" });

  const displayedEvents: PlanEvent[] = [
    ...hydration.events,
    ...carbohydrate.events,
    ...(preStart ? [
    {
      id: "pre-start-gel",
      kind: "preStart" as const,
      position: { ...model.coordinateAtDistance(0), distanceM: 0, elapsedSeconds: preStart.timeMin * 60 },
      gelTypeId: preStart.productId ?? "pre-start",
      gelName: preStart.productName,
      carbsG: preStart.carbohydrateG,
      waterMl: preStart.fluidMl,
    },
    ] : []),
  ];
  const indexedEvents = displayedEvents.map((event, index) => ({ event, index }));
  indexedEvents.sort((a, b) => eventTime(a.event) - eventTime(b.event) || a.index - b.index);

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
        used: carbohydrate.gelUsage[index] + (index === preStartGelIndex ? 1 : 0),
        remaining: gel.quantity - carbohydrate.gelUsage[index] - (index === preStartGelIndex ? 1 : 0),
      })),
      longestLegWithoutRefillM,
      assumptions: [
        inputs.targets.fluidMlPerHour === undefined
          ? "No fluid target was set. Carb drink is consumed before each aid station and by the finish; compatible carb flasks are refilled to capacity. Hydration adequacy and water needs are not assessed."
          : `Fluid is allocated from carb-dense flask contents first, with inventory order breaking ties, in intervals no longer than ${(inputs.guidanceIntervalSeconds ?? 900) / 60} minutes.`,
        "Compatible flask contents are preserved during refills; carb-dense matching contents are refilled before water. Gel selection minimizes the remaining cumulative carbohydrate deficit.",
        "Changing an incompatible flask liquid requires consuming or discarding its prior contents.",
      ],
      feasible: !hydration.hasError && !carbohydrate.hasError && !findings.some((finding) => finding.level === "error") && fluidBalanceMl >= -1e-7,
    },
    nutrition: {
      duration,
      target,
      supply,
      schedule,
      graph: buildNutritionGraph(schedule, target.selectedGPerHour, duration.expectedHours),
      findings,
    },
  };
}
