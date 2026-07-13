import { describe, expect, it } from "vitest";
import type { Route } from "../domain";
import { createTimingModel } from "./timingModel";

const route: Route = {
  totalDistanceM: 10_000,
  warnings: [],
  segments: [{ points: [
    { latitude: 50, longitude: 10, distanceM: 0 },
    { latitude: 51, longitude: 11, distanceM: 5_000 },
    { latitude: 52, longitude: 12, distanceM: 10_000 },
  ] }],
};

describe("createTimingModel", () => {
  it("converts in both directions across piecewise anchors", () => {
    const model = createTimingModel(route, { finishTimeSeconds: 7_200, anchors: [{ distanceM: 4_000, elapsedSeconds: 3_600 }] });
    expect(model.distanceToElapsedSeconds(2_000)).toBe(1_800);
    expect(model.distanceToElapsedSeconds(7_000)).toBe(5_400);
    expect(model.elapsedSecondsToDistance(900)).toBe(1_000);
    expect(model.elapsedSecondsToDistance(5_400)).toBe(7_000);
    expect(model.coordinateAtDistance(7_500)).toEqual({ latitude: 51.5, longitude: 11.5 });
  });

  it("rejects unordered and out-of-range anchors", () => {
    expect(() => createTimingModel(route, {
      finishTimeSeconds: 7_200,
      anchors: [{ distanceM: 6_000, elapsedSeconds: 2_000 }, { distanceM: 4_000, elapsedSeconds: 3_000 }],
    })).toThrow(/distances must increase/);
    expect(() => createTimingModel(route, { finishTimeSeconds: 7_200, anchors: [{ distanceM: 4_000, elapsedSeconds: 8_000 }] })).toThrow(/before the finish/);
    expect(() => createTimingModel(route, { finishTimeSeconds: 0, anchors: [] })).toThrow(/Finish time/);
  });

  it("does not interpolate an artificial coordinate across route segments", () => {
    const segmented: Route = {
      totalDistanceM: 10_000,
      warnings: [],
      segments: [
        { points: [{ latitude: 1, longitude: 1, distanceM: 0 }, { latitude: 2, longitude: 2, distanceM: 4_000 }] },
        { points: [{ latitude: 8, longitude: 8, distanceM: 6_000 }, { latitude: 9, longitude: 9, distanceM: 10_000 }] },
      ],
    };
    const model = createTimingModel(segmented, { finishTimeSeconds: 3_600, anchors: [] });
    expect(model.coordinateAtDistance(4_500)).toMatchObject({ latitude: 2, longitude: 2 });
    expect(model.coordinateAtDistance(5_500)).toMatchObject({ latitude: 8, longitude: 8 });
  });
});
