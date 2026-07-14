import { describe, expect, it } from "vitest";
import { guidelineRange, selectCarbohydrateTarget } from "./targetSelection";

const runner = { goal: "completion" as const, effort: "moderate" as const, preRaceMeal: "adequate" as const };

describe("selectCarbohydrateTarget", () => {
  it("uses exact duration bands", () => {
    expect(guidelineRange(0.74)).toEqual([0, 0]);
    expect(guidelineRange(0.75)).toEqual([0, 30]);
    expect(guidelineRange(1.25)).toEqual([30, 45]);
    expect(guidelineRange(2)).toEqual([45, 60]);
    expect(guidelineRange(3)).toEqual([60, 75]);
    expect(guidelineRange(12)).toEqual([50, 70]);
  });

  it("caps an unknown tested rate and provides training guidance below the range", () => {
    expect(selectCarbohydrateTarget(runner, 4).selectedGPerHour).toBe(45);
    const result = selectCarbohydrateTarget({ ...runner, highestTestedCarbohydrateGPerHour: 40 }, 4);
    expect(result.selectedGPerHour).toBe(40);
    expect(result.trainingRecommendation).toContain("5-10 g/h");
  });
});
