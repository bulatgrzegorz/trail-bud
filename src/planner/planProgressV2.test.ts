import { describe, expect, it } from "vitest";
import { buildNutritionGraph } from "./planProgressV2";

describe("buildNutritionGraph", () => {
  it("uses the strict rolling 60-minute event window and excludes pre-start from race cumulative", () => {
    const graph = buildNutritionGraph([
      { id: "pre", timeMin: -10, productName: "Gel", source: "pre_start", carbohydrateG: 25, fluidMl: 0, sodiumMg: 0, caffeineMg: 0, terrainNote: "", fallback: "" },
      { id: "zero", timeMin: 0, productName: "Gel", source: "product", carbohydrateG: 10, fluidMl: 0, sodiumMg: 0, caffeineMg: 0, terrainNote: "", fallback: "" },
      { id: "sixty", timeMin: 60, productName: "Gel", source: "product", carbohydrateG: 20, fluidMl: 0, sodiumMg: 0, caffeineMg: 0, terrainNote: "", fallback: "" },
    ], 30, 1);
    expect(graph.at(-1)).toMatchObject({ cumulativeCarbohydrateG: 30, rolling60CarbohydrateG: 20, targetCumulativeG: 30 });
  });
});
