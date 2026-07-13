import type {
  AidStation,
  CarbMixRecipe,
  DrinkEvent,
  Flask,
  Liquid,
  PlannerInputs,
  PlanPosition,
  RefillEvent,
  WarningEvent,
} from "../domain";
import type { TimingModel } from "./timingModel";

interface FlaskState {
  readonly flask: Flask;
  liquid: Liquid;
  volumeMl: number;
}

export interface HydrationPlanResult {
  readonly events: readonly (DrinkEvent | RefillEvent | WarningEvent)[];
  readonly drinkEvents: readonly DrinkEvent[];
  readonly plannedFluidMl: number;
  readonly drinkCarbsG: number;
  readonly refilledFluidMl: number;
  readonly hasError: boolean;
}

const EPSILON = 1e-7;

function sameLiquid(a: Liquid, b: Liquid): boolean {
  return a.kind === "water" && b.kind === "water"
    || a.kind === "carbDrink" && b.kind === "carbDrink" && a.name === b.name && a.carbsPer100Ml === b.carbsPer100Ml;
}

function carbPriority(a: FlaskState, b: FlaskState): number {
  return b.liquid.carbsPer100Ml - a.liquid.carbsPer100Ml;
}

function stationLiquids(station: AidStation, carbMix?: CarbMixRecipe): Liquid[] {
  const liquids: Liquid[] = [];
  if (station.waterAvailable) liquids.push({ kind: "water", name: "Water", carbsPer100Ml: 0 });
  if (station.carbDrink) {
    liquids.push(carbMix
      ? { kind: "carbDrink", name: carbMix.name, carbsPer100Ml: carbMix.carbsPerPortionG / carbMix.preparedVolumeMl * 100 }
      : station.carbDrink);
  }
  return liquids;
}

function position(model: TimingModel, distanceM: number, elapsedSeconds?: number): PlanPosition {
  return {
    ...model.coordinateAtDistance(distanceM),
    distanceM,
    elapsedSeconds: elapsedSeconds ?? model.distanceToElapsedSeconds(distanceM),
  };
}

function sameAllocationSources(a: DrinkEvent, b: DrinkEvent): boolean {
  return a.allocations.length === b.allocations.length && a.allocations.every((allocation, index) => {
    const other = b.allocations[index];
    return allocation.flaskId === other.flaskId && sameLiquid(allocation.liquid, other.liquid);
  });
}

function combineDrinkEvents(a: DrinkEvent, b: DrinkEvent): DrinkEvent {
  return {
    ...a,
    to: b.to,
    allocations: a.allocations.map((allocation, index) => ({
      ...allocation,
      volumeMl: allocation.volumeMl + b.allocations[index].volumeMl,
      carbsG: allocation.carbsG + b.allocations[index].carbsG,
    })),
  };
}

export function buildHydrationPlan(inputs: PlannerInputs, model: TimingModel): HydrationPlanResult {
  const hasFluidTarget = inputs.targets.fluidMlPerHour !== undefined;
  const startingCarbDrinkMl = inputs.inventory.flasks.reduce(
    (total, flask) => total + (flask.liquid.kind === "carbDrink" ? flask.startingVolumeMl : 0),
    0,
  );
  const durationHours = inputs.timing.finishTimeSeconds / 3600;
  let fluidMlPerHour = inputs.targets.fluidMlPerHour
    ?? (durationHours > 0 ? startingCarbDrinkMl / durationHours : 0);
  const interval = inputs.guidanceIntervalSeconds ?? 900;
  const stations = inputs.aidStations.map((station) => ({ station, time: model.distanceToElapsedSeconds(station.distanceM) }));
  const boundaries = new Set<number>([0, inputs.timing.finishTimeSeconds]);
  for (let time = interval; time < inputs.timing.finishTimeSeconds; time += interval) boundaries.add(time);
  stations.forEach(({ time }) => boundaries.add(time));
  const times = [...boundaries].sort((a, b) => a - b);
  const states: FlaskState[] = inputs.inventory.flasks.map((flask) => ({ flask, liquid: flask.liquid, volumeMl: flask.startingVolumeMl }));
  const planningStates = hasFluidTarget
    ? states
    : states.filter((state) => state.liquid.kind === "carbDrink");
  const events: (DrinkEvent | RefillEvent | WarningEvent)[] = [];
  const drinkEvents: DrinkEvent[] = [];
  let drinkNumber = 0;
  let refillNumber = 0;
  let warningNumber = 0;
  let plannedFluidMl = 0;
  let drinkCarbsG = 0;
  let refilledFluidMl = 0;
  let hasError = false;

  const warn = (code: WarningEvent["code"], message: string, start: PlanPosition, end?: PlanPosition, severity: WarningEvent["severity"] = "error") => {
    if (severity === "error") hasError = true;
    events.push({ id: `hydration-warning-${++warningNumber}`, kind: "warning", code, severity, message, position: start, endPosition: end });
  };

  const prepareLeg = (fromTime: number, stationEntry?: typeof stations[number]) => {
    const nextStation = stations.find(({ time }) => time > fromTime + EPSILON);
    const toTime = nextStation?.time ?? inputs.timing.finishTimeSeconds;
    const availableMl = planningStates.reduce((sum, state) => sum + state.volumeMl, 0);
    const demandMl = hasFluidTarget
      ? Math.max(0, (toTime - fromTime) * fluidMlPerHour / 3600)
      : stationEntry?.station.carbDrink
        ? planningStates.reduce((sum, state) => sum + state.flask.capacityMl, 0)
        : availableMl;
    const startDistance = model.elapsedSecondsToDistance(fromTime);
    const startPosition = position(model, startDistance, fromTime);
    const endPosition = position(model, model.elapsedSecondsToDistance(toTime), toTime);

    if (stationEntry) {
      let neededMl = Math.max(0, demandMl - availableMl);
      const liquids = stationLiquids(stationEntry.station, inputs.inventory.carbMix).filter(
        (liquid) => hasFluidTarget || liquid.kind === "carbDrink",
      );
      let incompatibleWasCleared = false;
      const refill = (state: FlaskState, selected: Liquid, requiresEmptyFlask: boolean) => {
        const volumeMl = Math.min(neededMl, state.flask.capacityMl - state.volumeMl);
        if (volumeMl <= EPSILON) return;
        state.volumeMl += volumeMl;
        neededMl -= volumeMl;
        refilledFluidMl += volumeMl;
        const carbsG = volumeMl * selected.carbsPer100Ml / 100;
        events.push({
          id: `refill-${++refillNumber}`,
          kind: "refill",
          position: startPosition,
          aidStationId: stationEntry.station.id,
          aidStationName: stationEntry.station.name,
          flaskId: state.flask.id,
          flaskName: state.flask.name,
          liquid: selected,
          volumeMl,
          carbsG,
          requiresEmptyFlask,
        });
      };

      // Preserve existing contents first, then use empty flasks, and only then propose discarding an incompatible remainder.
      for (const state of [...planningStates].sort(carbPriority)) {
        const selected = liquids.find((liquid) => sameLiquid(liquid, state.liquid));
        if (selected && neededMl > EPSILON) refill(state, selected, false);
      }
      for (const state of [...planningStates].sort(carbPriority)) {
        if (neededMl <= EPSILON) break;
        if (state.volumeMl > EPSILON || liquids.some((liquid) => sameLiquid(liquid, state.liquid))) continue;
        const selected = inputs.targets.carbsPerHour > 0
          ? liquids.find((liquid) => liquid.kind === "carbDrink") ?? liquids[0]
          : liquids.find((liquid) => liquid.kind === "water") ?? liquids[0];
        if (!selected) continue;
        state.liquid = selected;
        refill(state, selected, false);
      }
      for (const state of [...planningStates].sort(carbPriority)) {
        if (neededMl <= EPSILON) break;
        if (liquids.some((liquid) => sameLiquid(liquid, state.liquid)) || liquids.length === 0) continue;
        const selected = inputs.targets.carbsPerHour > 0
          ? liquids.find((liquid) => liquid.kind === "carbDrink") ?? liquids[0]
          : liquids.find((liquid) => liquid.kind === "water") ?? liquids[0];
        neededMl += state.volumeMl;
        state.volumeMl = 0;
        state.liquid = selected;
        incompatibleWasCleared = true;
        refill(state, selected, true);
      }
      if (incompatibleWasCleared) {
        warn("liquid-switch-requires-empty-flask", `At ${stationEntry.station.name}, consume or discard the remaining incompatible liquid before refilling.`, startPosition, undefined, "warning");
      }
      if (hasFluidTarget && neededMl > EPSILON) {
        if (liquids.length === 0) warn("missing-refill-option", `${stationEntry.station.name} has no declared compatible fluid refill option.`, startPosition);
      }
    }

    const availableAfterRefillMl = planningStates.reduce((sum, state) => sum + state.volumeMl, 0);
    if (!hasFluidTarget) {
      fluidMlPerHour = toTime > fromTime
        ? availableAfterRefillMl / ((toTime - fromTime) / 3600)
        : 0;
    }
    if (hasFluidTarget && availableAfterRefillMl + EPSILON < demandMl) {
      warn("infeasible-leg", `The leg requires ${Math.round(demandMl)} ml but only ${Math.round(availableAfterRefillMl)} ml is available after refilling.`, startPosition, endPosition);
    }
  };

  prepareLeg(0, stations.find(({ time }) => Math.abs(time) <= EPSILON));
  for (let index = 0; index < times.length - 1; index += 1) {
    const fromTime = times[index];
    if (fromTime > EPSILON) {
      const stationEntry = stations.find(({ time }) => Math.abs(time - fromTime) <= EPSILON);
      if (stationEntry) prepareLeg(fromTime, stationEntry);
    }
    const toTime = times[index + 1];
    let requiredMl = (toTime - fromTime) * fluidMlPerHour / 3600;
    const allocations: DrinkEvent["allocations"][number][] = [];
    for (const state of [...planningStates].sort(carbPriority)) {
      if (requiredMl <= EPSILON) break;
      const volumeMl = Math.min(requiredMl, state.volumeMl);
      if (volumeMl <= EPSILON) continue;
      const carbsG = volumeMl * state.liquid.carbsPer100Ml / 100;
      allocations.push({
        flaskId: state.flask.id,
        flaskName: state.flask.name,
        flaskColor: state.flask.color,
        liquid: state.liquid,
        volumeMl,
        carbsG,
      });
      state.volumeMl -= volumeMl;
      requiredMl -= volumeMl;
      plannedFluidMl += volumeMl;
      drinkCarbsG += carbsG;
    }
    if (allocations.length > 0) {
      const event: DrinkEvent = {
        id: `drink-${++drinkNumber}`,
        kind: "drink",
        from: position(model, model.elapsedSecondsToDistance(fromTime), fromTime),
        to: position(model, model.elapsedSecondsToDistance(toTime), toTime),
        allocations,
      };
      const previous = drinkEvents.at(-1);
      const stationAtBoundary = stations.some(({ time }) => Math.abs(time - fromTime) <= EPSILON);
      if (
        previous
        && !stationAtBoundary
        && Math.abs(previous.to.elapsedSeconds - event.from.elapsedSeconds) <= EPSILON
        && sameAllocationSources(previous, event)
      ) {
        const combined = combineDrinkEvents(previous, event);
        drinkEvents[drinkEvents.length - 1] = combined;
        const eventIndex = events.findIndex((item) => item.id === previous.id);
        events[eventIndex] = combined;
      } else {
        events.push(event);
        drinkEvents.push(event);
      }
    }
    if (hasFluidTarget && requiredMl > EPSILON) {
      warn(
        "insufficient-fluid",
        `Fluid supply is ${Math.round(requiredMl)} ml short for this guidance interval.`,
        position(model, model.elapsedSecondsToDistance(fromTime), fromTime),
        position(model, model.elapsedSecondsToDistance(toTime), toTime),
      );
    }
  }

  return { events, drinkEvents, plannedFluidMl, drinkCarbsG, refilledFluidMl, hasError };
}
