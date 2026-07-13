import { describe, expect, it } from "vitest";
import type { PlanEvent } from "../domain";
import type { TimingModel } from "./timingModel";
import { buildNutritionDraftSeries, createNutritionDraft, estimateDraftCarbsAtDistance, totalDraftCarbs } from "./nutritionExperiment";

const events: PlanEvent[] = [
  {
    id: "drink",
    kind: "drink",
    from: { latitude: 0, longitude: 0, distanceM: 1_000, elapsedSeconds: 600 },
    to: { latitude: 0, longitude: 0, distanceM: 3_000, elapsedSeconds: 1_800 },
    allocations: [{ flaskId: "mix", flaskName: "Mix", flaskColor: "red", liquid: { kind: "carbDrink", name: "Mix", carbsPer100Ml: 10 }, volumeMl: 400, carbsG: 40 }],
  },
  {
    id: "water",
    kind: "drink",
    from: { latitude: 0, longitude: 0, distanceM: 3_000, elapsedSeconds: 1_800 },
    to: { latitude: 0, longitude: 0, distanceM: 4_000, elapsedSeconds: 2_400 },
    allocations: [{ flaskId: "water", flaskName: "Water", flaskColor: "blue", liquid: { kind: "water", name: "Water", carbsPer100Ml: 0 }, volumeMl: 200, carbsG: 0 }],
  },
  { id: "gel", kind: "gel", position: { latitude: 0, longitude: 0, distanceM: 2_000, elapsedSeconds: 1_200 }, gelTypeId: "gel", gelName: "Gel", carbsG: 25 },
];

describe("nutrition experiment", () => {
  it("copies carb drinks and gels while omitting water-only intervals", () => {
    const draft = createNutritionDraft(events);
    expect(draft).toHaveLength(2);
    expect(draft.map((item) => item.kind)).toEqual(["drink", "gel"]);
  });

  it("interpolates carb mix and applies gels at their selected position", () => {
    const draft = createNutritionDraft(events);
    expect(estimateDraftCarbsAtDistance(draft, 1_500)).toBe(10);
    expect(estimateDraftCarbsAtDistance(draft, 2_000)).toBe(45);
    expect(estimateDraftCarbsAtDistance(draft, 4_000)).toBe(65);
  });

  it("keeps whole-race carbs unchanged when a gel is moved", () => {
    const draft = createNutritionDraft(events);
    const moved = draft.map((item) => item.kind === "gel" ? { ...item, distanceM: 3_500 } : item);

    expect(totalDraftCarbs(moved)).toBe(totalDraftCarbs(draft));
    expect(totalDraftCarbs(moved)).toBe(65);
  });

  it("includes editable item boundaries in the graph series", () => {
    const timingModel: TimingModel = {
      durationSeconds: 4_000,
      distanceToElapsedSeconds: (distanceM) => distanceM,
      elapsedSecondsToDistance: (elapsedSeconds) => elapsedSeconds,
      coordinateAtDistance: () => ({ latitude: 0, longitude: 0 }),
    };
    const series = buildNutritionDraftSeries(createNutritionDraft(events), timingModel, 4_000, 4);
    expect(series.map((point) => point.distanceM)).toEqual([0, 1_000, 2_000, 3_000, 4_000]);
    expect(series.at(-1)?.carbsG).toBe(65);
  });
});
