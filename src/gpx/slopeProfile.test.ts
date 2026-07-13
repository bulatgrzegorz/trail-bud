import { describe, expect, it } from "vitest";
import type { Route } from "../domain";
import { buildSlopeProfile, slopeColor } from "./slopeProfile";

function route(elevations: readonly number[]): Route {
  return {
    totalDistanceM: (elevations.length - 1) * 100,
    warnings: [],
    segments: [{ points: elevations.map((elevationM, index) => ({ latitude: 0, longitude: index / 100_000, elevationM, distanceM: index * 100 })) }],
  };
}

describe("buildSlopeProfile", () => {
  it("creates a grade segment that covers the complete elevated route", () => {
    const profile = buildSlopeProfile(route([100, 110, 120, 130, 140]));

    expect(profile).toHaveLength(1);
    expect(profile[0].start.distanceM).toBe(0);
    expect(profile[0].end.distanceM).toBe(400);
    expect(profile[0].gradePercent).toBe(10);
  });

  it("does not generate a profile when elevations are unavailable", () => {
    expect(buildSlopeProfile({ totalDistanceM: 100, warnings: [], segments: [{ points: [{ latitude: 0, longitude: 0, distanceM: 0 }, { latitude: 0, longitude: 0.01, distanceM: 100 }] }] })).toEqual([]);
  });

  it("uses the gpx-bud color bands", () => {
    expect(slopeColor(-6)).toBe("#b3bd61");
    expect(slopeColor(16)).toBe("#e87b4a");
  });
});
