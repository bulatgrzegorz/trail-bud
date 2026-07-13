import { describe, expect, it } from "vitest";
import type { PlanEvent } from "../domain";
import type { TimingModel } from "./timingModel";
import { buildCarbProgressSeries, estimateCarbsConsumedAtDistance, estimateCarbsPerHourAtDistance } from "./planProgress";

const events: PlanEvent[] = [
  {
    id: "drink",
    kind: "drink",
    from: { latitude: 0, longitude: 0, distanceM: 1_000, elapsedSeconds: 600 },
    to: { latitude: 0, longitude: 0.1, distanceM: 3_000, elapsedSeconds: 1_800 },
    allocations: [{
      flaskId: "mix",
      flaskName: "Mix",
      flaskColor: "red",
      liquid: { kind: "carbDrink", name: "Mix", carbsPer100Ml: 10 },
      volumeMl: 400,
      carbsG: 40,
    }],
  },
  {
    id: "gel",
    kind: "gel",
    position: { latitude: 0, longitude: 0.2, distanceM: 2_000, elapsedSeconds: 1_200 },
    gelTypeId: "gel",
    gelName: "Gel",
    carbsG: 25,
  },
];

describe("estimateCarbsConsumedAtDistance", () => {
  it("interpolates continuous drink carbs and includes passed gels", () => {
    expect(estimateCarbsConsumedAtDistance(events, 500)).toBe(0);
    expect(estimateCarbsConsumedAtDistance(events, 1_500)).toBe(10);
    expect(estimateCarbsConsumedAtDistance(events, 2_000)).toBe(45);
    expect(estimateCarbsConsumedAtDistance(events, 3_500)).toBe(65);
  });

  it("shows a gel-driven rate spike that declines as time passes", () => {
    expect(estimateCarbsPerHourAtDistance(events, 2_000, 1_200)).toBe(135);
    expect(estimateCarbsPerHourAtDistance(events, 2_500, 1_500)).toBe(132);
  });

  it("builds a chart series containing event and route boundaries", () => {
    const timingModel: TimingModel = {
      durationSeconds: 4_000,
      distanceToElapsedSeconds: (distanceM) => distanceM,
      elapsedSecondsToDistance: (elapsedSeconds) => elapsedSeconds,
      coordinateAtDistance: () => ({ latitude: 0, longitude: 0 }),
    };
    const series = buildCarbProgressSeries(events, timingModel, 4_000, 4);

    expect(series.map((point) => point.distanceM)).toEqual([0, 1_000, 2_000, 3_000, 4_000]);
    expect(series.at(-1)?.carbsG).toBe(65);
  });
});
