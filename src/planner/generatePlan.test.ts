import { describe, expect, it } from "vitest";
import type { PlannerInputs, Route } from "../domain";
import { generatePlan } from "./generatePlan";
import { validatePlannerInputs } from "./validation";

const route: Route = {
  totalDistanceM: 20_000,
  warnings: [],
  segments: [{ points: [
    { latitude: 50, longitude: 10, distanceM: 0 },
    { latitude: 50.1, longitude: 10.1, distanceM: 10_000 },
    { latitude: 50.2, longitude: 10.2, distanceM: 20_000 },
  ] }],
};

function normalInputs(): PlannerInputs {
  return {
    route,
    timing: { finishTimeSeconds: 7_200, anchors: [] },
    targets: { fluidMlPerHour: 500, carbsPerHour: 50 },
    inventory: {
      flasks: [
        { id: "water", name: "Water flask", color: "blue", capacityMl: 500, startingVolumeMl: 250, liquid: { kind: "water", name: "Water", carbsPer100Ml: 0 } },
        { id: "mix", name: "Mix flask", color: "red", capacityMl: 500, startingVolumeMl: 500, liquid: { kind: "carbDrink", name: "Mix", carbsPer100Ml: 5 } },
      ],
      gels: [
        { id: "gel-20", name: "Small gel", carbsG: 20, quantity: 4 },
        { id: "gel-30", name: "Large gel", carbsG: 30, quantity: 4 },
      ],
    },
    aidStations: [{ id: "aid", name: "Halfway", distanceM: 10_000, waterAvailable: true, carbDrink: { kind: "carbDrink", name: "Mix", carbsPer100Ml: 5 } }],
  };
}

describe("generatePlan", () => {
  it("produces deterministic intervals, refills, carb accounting, and balances", () => {
    const result = generatePlan(normalInputs());
    const drinks = result.events.filter((event) => event.kind === "drink");
    const refills = result.events.filter((event) => event.kind === "refill");
    const gels = result.events.filter((event) => event.kind === "gel");

    expect(drinks).toHaveLength(3);
    expect(drinks.map((event) => [
      event.from.elapsedSeconds,
      event.to.elapsedSeconds,
      event.allocations.map((allocation) => [allocation.flaskId, allocation.volumeMl]),
    ])).toEqual([
      [0, 3_600, [["mix", 500]]],
      [3_600, 5_400, [["mix", 250]]],
      [5_400, 7_200, [["water", 250]]],
    ]);
    expect(refills.map((event) => [event.flaskId, event.volumeMl])).toEqual([["mix", 250]]);
    expect(gels.map((event) => event.gelTypeId)).toEqual(["gel-20", "gel-20", "gel-20"]);
    expect(gels.at(-1)?.position.elapsedSeconds).toBe(6_300);
    expect(result.summary.plannedFluidMl).toBe(1_000);
    expect(result.summary.refilledFluidMl).toBe(250);
    expect(result.summary.plannedCarbsG).toBe(97.5);
    expect(result.summary.carbohydrateBalanceG).toBe(-2.5);
    expect(result.summary.fluidBalanceMl).toBe(0);
    expect(result.summary.gels).toEqual([
      { gelTypeId: "gel-20", gelName: "Small gel", used: 3, remaining: 1 },
      { gelTypeId: "gel-30", gelName: "Large gel", used: 0, remaining: 4 },
    ]);
    expect(result.summary.feasible).toBe(true);
    const times = result.events.map((event) => event.kind === "drink" ? event.from.elapsedSeconds : event.kind === "warning" ? event.position?.elapsedSeconds ?? Infinity : event.position.elapsedSeconds);
    expect(times).toEqual([...times].sort((a, b) => a - b));
  });

  it("never invents supplies and reports an infeasible plan explicitly", () => {
    const inputs = normalInputs();
    const result = generatePlan({
      ...inputs,
      targets: { fluidMlPerHour: 1_000, carbsPerHour: 90 },
      inventory: {
        flasks: [{ ...inputs.inventory.flasks[0], startingVolumeMl: 250 }],
        gels: [{ id: "only", name: "Only gel", carbsG: 25, quantity: 1 }],
      },
      aidStations: [{ id: "dry", name: "Dry station", distanceM: 10_000, waterAvailable: false }],
    });

    expect(result.events.filter((event) => event.kind === "gel")).toHaveLength(1);
    expect(result.events.filter((event) => event.kind === "refill")).toHaveLength(0);
    const warningCodes = result.events.filter((event) => event.kind === "warning").map((event) => event.code);
    expect(warningCodes).toContain("infeasible-leg");
    expect(warningCodes).toContain("missing-refill-option");
    expect(warningCodes).toContain("insufficient-fluid");
    expect(warningCodes).toContain("insufficient-carbohydrates");
    expect(result.summary.plannedFluidMl).toBe(250);
    expect(result.summary.gels[0].remaining).toBe(0);
    expect(result.summary.feasible).toBe(false);
  });

  it("uses and refills carb drink when the fluid target is omitted", () => {
    const inputs = normalInputs();
    const result = generatePlan({
      ...inputs,
      targets: { carbsPerHour: inputs.targets.carbsPerHour },
    });

    const drinks = result.events.filter((event) => event.kind === "drink");
    expect(drinks.length).toBeGreaterThan(0);
    expect(drinks.flatMap((event) => event.allocations).every((allocation) => allocation.liquid.kind === "carbDrink")).toBe(true);
    expect(drinks.at(-1)?.to.elapsedSeconds).toBe(inputs.timing.finishTimeSeconds);
    expect(drinks.flatMap((event) => event.allocations).reduce((sum, allocation) => sum + allocation.carbsG, 0)).toBe(50);
    expect(result.events.filter((event) => event.kind === "warning").map((event) => event.code)).not.toContain("insufficient-fluid");
    expect(result.events.filter((event) => event.kind === "refill").map((event) => [event.flaskId, event.volumeMl])).toEqual([["mix", 500]]);
    expect(result.summary.plannedFluidMl).toBe(1_000);
    expect(result.summary.fluidBalanceMl).toBe(0);
  });

  it("uses the carried carb mix recipe for station carb-drink refills", () => {
    const inputs = normalInputs();
    const result = generatePlan({
      ...inputs,
      inventory: {
        flasks: [{ id: "water", name: "Water flask", color: "blue", capacityMl: 500, startingVolumeMl: 0, liquid: { kind: "water", name: "Water", carbsPer100Ml: 0 } }],
        gels: [],
        carbMix: { name: "My mix", portionSizeG: 40, carbsPerPortionG: 32, preparedVolumeMl: 500 },
      },
      aidStations: [{ id: "aid", name: "Halfway", distanceM: 10_000, waterAvailable: false, carbDrink: { kind: "carbDrink", name: "Old mix", carbsPer100Ml: 5 } }],
    });

    const refill = result.events.find((event) => event.kind === "refill");
    expect(refill).toMatchObject({ liquid: { kind: "carbDrink", name: "My mix", carbsPer100Ml: 6.4 } });
  });

  it("spreads multiple carried carb flasks across the full race", () => {
    const inputs = normalInputs();
    const carbLiquid = { kind: "carbDrink" as const, name: "Carb mix", carbsPer100Ml: 6.34 };
    const result = generatePlan({
      ...inputs,
      timing: { finishTimeSeconds: 4 * 3600, anchors: [] },
      targets: { carbsPerHour: 60 },
      inventory: {
        ...inputs.inventory,
        flasks: [
          { id: "mix-500", name: "500 ml", color: "red", capacityMl: 500, startingVolumeMl: 500, liquid: carbLiquid },
          { id: "mix-250-a", name: "250 ml A", color: "orange", capacityMl: 250, startingVolumeMl: 250, liquid: carbLiquid },
          { id: "mix-250-b", name: "250 ml B", color: "yellow", capacityMl: 250, startingVolumeMl: 250, liquid: carbLiquid },
        ],
      },
      aidStations: [],
    });
    const drinks = result.events.filter((event) => event.kind === "drink");

    expect(result.summary.plannedFluidMl).toBe(1_000);
    expect(drinks[0].to.elapsedSeconds).toBe(2 * 3600);
    expect(drinks.at(-1)?.to.elapsedSeconds).toBe(4 * 3600);
  });

  it("does not add a gel at the finish for a deficit smaller than half a gel", () => {
    const inputs = normalInputs();
    const raceDistanceM = 33_030.17769327803;
    const carbLiquid = { kind: "carbDrink" as const, name: "Carb mix", carbsPer100Ml: 6.34 };
    const result = generatePlan({
      ...inputs,
      route: {
        totalDistanceM: raceDistanceM,
        warnings: [],
        segments: [{ points: [
          { latitude: 50, longitude: 10, distanceM: 0 },
          { latitude: 50.2, longitude: 10.2, distanceM: raceDistanceM },
        ] }],
      },
      timing: { finishTimeSeconds: 13_500, anchors: [] },
      targets: { carbsPerHour: 60, fluidMlPerHour: 500 },
      inventory: {
        flasks: [
          { id: "mix-500", name: "500 ml", color: "red", capacityMl: 500, startingVolumeMl: 500, liquid: carbLiquid },
          { id: "mix-250-a", name: "250 ml A", color: "orange", capacityMl: 250, startingVolumeMl: 250, liquid: carbLiquid },
          { id: "mix-250-b", name: "250 ml B", color: "yellow", capacityMl: 250, startingVolumeMl: 250, liquid: carbLiquid },
        ],
        gels: [{ id: "gel-40", name: "Gel", carbsG: 40, quantity: 8 }],
      },
      aidStations: [
        { id: "aid-1", name: "Aid 1", distanceM: 9_000, waterAvailable: true },
        { id: "aid-2", name: "Aid 2", distanceM: 25_000, waterAvailable: true },
      ],
    });
    const gels = result.events.filter((event) => event.kind === "gel");

    expect(gels.every((event) => event.position.elapsedSeconds < 13_500)).toBe(true);
    expect(gels).toHaveLength(4);
    expect(result.summary.carbohydrateBalanceG).toBeCloseTo(-1.6);
    expect(result.events.filter((event) => event.kind === "warning").map((event) => event.code)).not.toContain("insufficient-carbohydrates");
    expect(result.summary.feasible).toBe(true);
  });

  it("returns detailed validation errors and generatePlan rejects invalid input", () => {
    const inputs = normalInputs();
    const invalid = { ...inputs, timing: { finishTimeSeconds: -1, anchors: [] }, inventory: { ...inputs.inventory, flasks: [{ ...inputs.inventory.flasks[0], startingVolumeMl: 501 }] } };
    const validation = validatePlannerInputs(invalid);
    expect(validation.valid).toBe(false);
    expect(validation.errors.map((error) => error.field)).toContain("timing.finishTimeSeconds");
    expect(validation.errors.map((error) => error.field)).toContain("inventory.flasks[0].startingVolumeMl");
    expect(() => generatePlan(invalid)).toThrow(TypeError);
  });

  it("shows an explicitly selected pre-start gel at the start and does not relabel it as a 15-minute race gel", () => {
    const inputs = normalInputs();
    const result = generatePlan({
      ...inputs,
      runner: {
        goal: "performance",
        effort: "high",
        highestTestedCarbohydrateGPerHour: 50,
        preRaceMeal: "adequate",
        considerPreStartGel: true,
        adultConfirmed: true,
      },
    });

    const preStart = result.events.find((event) => event.kind === "preStart");
    expect(preStart?.position).toMatchObject({ distanceM: 0, elapsedSeconds: -600 });
    expect(result.events.filter((event) => event.kind === "gel").some((event) => event.position.elapsedSeconds === 900)).toBe(false);
    expect(result.nutrition?.schedule.find((event) => event.source === "pre_start")?.timeMin).toBe(-10);
  });

  it("continues using a 40 g gel type after a separate 25 g pre-start gel is consumed", () => {
    const inputs = normalInputs();
    const result = generatePlan({
      ...inputs,
      timing: { finishTimeSeconds: 13_500, anchors: [] },
      targets: { carbsPerHour: 60, fluidMlPerHour: 500 },
      inventory: {
        ...inputs.inventory,
        gels: [
          { id: "gel-40", name: "Race gel", carbsG: 40, quantity: 8 },
          { id: "gel-25", name: "Pre-start gel", carbsG: 25, quantity: 1 },
        ],
      },
      runner: {
        goal: "performance",
        effort: "high",
        highestTestedCarbohydrateGPerHour: 60,
        preRaceMeal: "adequate",
        considerPreStartGel: true,
        adultConfirmed: true,
      },
    });

    expect(result.events.find((event) => event.kind === "preStart")?.gelTypeId).toBe("gel-25");
    expect(result.events.filter((event) => event.kind === "gel").some((event) => event.gelTypeId === "gel-40")).toBe(true);
    expect(result.summary.gels).toEqual(expect.arrayContaining([
      expect.objectContaining({ gelTypeId: "gel-40", used: expect.any(Number) }),
      expect.objectContaining({ gelTypeId: "gel-25", used: 1, remaining: 0 }),
    ]));
    expect(result.summary.averageCarbsPerHour).toBeGreaterThan(40);
  });
});
