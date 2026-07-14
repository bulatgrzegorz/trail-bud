import type { PlannerInputs } from "../domain";

export interface PlannerValidationError {
  readonly field: string;
  readonly message: string;
}

export interface PlannerValidationResult {
  readonly valid: boolean;
  readonly errors: readonly PlannerValidationError[];
}

export function validatePlannerInputs(inputs: PlannerInputs): PlannerValidationResult {
  const errors: PlannerValidationError[] = [];
  const positive = (value: number, field: string) => {
    if (!Number.isFinite(value) || value <= 0) errors.push({ field, message: "Must be a positive finite number." });
  };
  const nonNegative = (value: number, field: string) => {
    if (!Number.isFinite(value) || value < 0) errors.push({ field, message: "Must be a non-negative finite number." });
  };
  const nonEmpty = (value: string, field: string) => {
    if (value.trim() === "") errors.push({ field, message: "Must not be empty." });
  };

  positive(inputs.route.totalDistanceM, "route.totalDistanceM");
  const points = inputs.route.segments.flatMap((segment) => segment.points);
  if (points.length < 2) errors.push({ field: "route.segments", message: "Route must contain at least two points." });
  let previousDistance = -Infinity;
  points.forEach((point, index) => {
    if (![point.latitude, point.longitude, point.distanceM].every(Number.isFinite)) {
      errors.push({ field: `route.points[${index}]`, message: "Coordinates and distance must be finite." });
    }
    if (point.latitude < -90 || point.latitude > 90 || point.longitude < -180 || point.longitude > 180) {
      errors.push({ field: `route.points[${index}]`, message: "Coordinates must use valid latitude and longitude ranges." });
    }
    if (point.distanceM < 0 || point.distanceM > inputs.route.totalDistanceM) {
      errors.push({ field: `route.points[${index}].distanceM`, message: "Must lie within the route distance." });
    }
    if (point.distanceM < previousDistance) {
      errors.push({ field: `route.points[${index}].distanceM`, message: "Route point distances must not decrease." });
    }
    previousDistance = point.distanceM;
  });
  if (points.length > 0 && (points[0].distanceM !== 0 || points[points.length - 1].distanceM !== inputs.route.totalDistanceM)) {
    errors.push({ field: "route.segments", message: "Route points must span zero through the declared total distance." });
  }

  positive(inputs.timing.finishTimeSeconds, "timing.finishTimeSeconds");
  let priorDistance = 0;
  let priorTime = 0;
  inputs.timing.anchors.forEach((anchor, index) => {
    if (!Number.isFinite(anchor.distanceM) || anchor.distanceM <= priorDistance || anchor.distanceM >= inputs.route.totalDistanceM) {
      errors.push({ field: `timing.anchors[${index}].distanceM`, message: "Must increase and lie strictly inside the route." });
    }
    if (!Number.isFinite(anchor.elapsedSeconds) || anchor.elapsedSeconds <= priorTime || anchor.elapsedSeconds >= inputs.timing.finishTimeSeconds) {
      errors.push({ field: `timing.anchors[${index}].elapsedSeconds`, message: "Must increase and lie strictly before finish." });
    }
    priorDistance = anchor.distanceM;
    priorTime = anchor.elapsedSeconds;
  });

  nonNegative(inputs.targets.carbsPerHour, "targets.carbsPerHour");
  if (inputs.targets.fluidMlPerHour !== undefined) {
    nonNegative(inputs.targets.fluidMlPerHour, "targets.fluidMlPerHour");
  }
  if (inputs.guidanceIntervalSeconds !== undefined) positive(inputs.guidanceIntervalSeconds, "guidanceIntervalSeconds");

  const ids = new Set<string>();
  inputs.inventory.flasks.forEach((flask, index) => {
    nonEmpty(flask.id, `inventory.flasks[${index}].id`);
    nonEmpty(flask.name, `inventory.flasks[${index}].name`);
    nonEmpty(flask.color, `inventory.flasks[${index}].color`);
    nonEmpty(flask.liquid.name, `inventory.flasks[${index}].liquid.name`);
    positive(flask.capacityMl, `inventory.flasks[${index}].capacityMl`);
    nonNegative(flask.startingVolumeMl, `inventory.flasks[${index}].startingVolumeMl`);
    if (flask.startingVolumeMl > flask.capacityMl) errors.push({ field: `inventory.flasks[${index}].startingVolumeMl`, message: "Must not exceed capacity." });
    if (flask.liquid.kind === "carbDrink") positive(flask.liquid.carbsPer100Ml, `inventory.flasks[${index}].liquid.carbsPer100Ml`);
    else nonNegative(flask.liquid.carbsPer100Ml, `inventory.flasks[${index}].liquid.carbsPer100Ml`);
    if (flask.liquid.kind === "water" && flask.liquid.carbsPer100Ml !== 0) errors.push({ field: `inventory.flasks[${index}].liquid`, message: "Water cannot contain carbohydrates." });
    if (ids.has(flask.id)) errors.push({ field: `inventory.flasks[${index}].id`, message: "IDs must be unique." });
    ids.add(flask.id);
  });
  inputs.inventory.gels.forEach((gel, index) => {
    nonEmpty(gel.id, `inventory.gels[${index}].id`);
    nonEmpty(gel.name, `inventory.gels[${index}].name`);
    positive(gel.carbsG, `inventory.gels[${index}].carbsG`);
    if (!Number.isSafeInteger(gel.quantity) || gel.quantity < 0) errors.push({ field: `inventory.gels[${index}].quantity`, message: "Must be a non-negative integer." });
    if (ids.has(gel.id)) errors.push({ field: `inventory.gels[${index}].id`, message: "IDs must be unique." });
    ids.add(gel.id);
  });
  if (inputs.inventory.carbMix) {
    nonEmpty(inputs.inventory.carbMix.name, "inventory.carbMix.name");
    positive(inputs.inventory.carbMix.portionSizeG, "inventory.carbMix.portionSizeG");
    positive(inputs.inventory.carbMix.carbsPerPortionG, "inventory.carbMix.carbsPerPortionG");
    positive(inputs.inventory.carbMix.preparedVolumeMl, "inventory.carbMix.preparedVolumeMl");
  }
  let stationDistance = -Infinity;
  inputs.aidStations.forEach((station, index) => {
    nonEmpty(station.id, `aidStations[${index}].id`);
    nonEmpty(station.name, `aidStations[${index}].name`);
    if (!Number.isFinite(station.distanceM) || station.distanceM < 0 || station.distanceM > inputs.route.totalDistanceM) {
      errors.push({ field: `aidStations[${index}].distanceM`, message: "Must lie on the route." });
    }
    if (station.distanceM <= stationDistance) errors.push({ field: `aidStations[${index}].distanceM`, message: "Aid stations must be in strictly increasing route order." });
    stationDistance = station.distanceM;
    if (station.carbDrink) {
      nonEmpty(station.carbDrink.name, `aidStations[${index}].carbDrink.name`);
      positive(station.carbDrink.carbsPer100Ml, `aidStations[${index}].carbDrink.carbsPer100Ml`);
    }
    if (ids.has(station.id)) errors.push({ field: `aidStations[${index}].id`, message: "IDs must be unique." });
    ids.add(station.id);
  });

  if (inputs.runner?.medicalReferralRequired || inputs.runner?.adultConfirmed === false) {
    errors.push({ field: "runner.medicalReferralRequired", message: "A standard automated plan is not available; seek professional guidance." });
  }
  inputs.products?.forEach((product, index) => {
    nonEmpty(product.id, `products[${index}].id`);
    nonEmpty(product.name, `products[${index}].name`);
    nonNegative(product.carbohydrateG, `products[${index}].carbohydrateG`);
    if (!Number.isSafeInteger(product.quantity) || product.quantity < 0) errors.push({ field: `products[${index}].quantity`, message: "Must be a non-negative integer." });
    const restrictions = inputs.runner?.dietaryRestrictions ?? [];
    const allergies = inputs.runner?.allergies ?? [];
    if (product.dietaryTags && restrictions.some((restriction) => !product.dietaryTags!.includes(restriction))) errors.push({ field: `products[${index}]`, message: "Product conflicts with a dietary restriction." });
    if (product.allergens && allergies.some((allergy) => product.allergens!.includes(allergy))) errors.push({ field: `products[${index}]`, message: "Product conflicts with an allergy." });
  });
  if (inputs.targets.carbsPerHour > 90) errors.push({ field: "targets.carbsPerHour", message: "Standard mode cannot exceed 90 g/h." });

  return { valid: errors.length === 0, errors };
}
