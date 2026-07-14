import { describe, expect, it } from "vitest";
import { estimateDurationScenarios } from "./durationEstimate";

describe("estimateDurationScenarios", () => {
  it("prioritizes an explicit expected time and keeps scenarios ordered", () => {
    const result = estimateDurationScenarios({ expectedHours: 5, distanceKm: 40, ascentM: 2_000 });
    expect(result.expectedHours).toBe(5);
    expect(result.fastHours).toBeLessThan(result.expectedHours);
    expect(result.slowHours).toBeGreaterThan(result.expectedHours);
    expect(result.confidence).toBe("high");
  });

  it("uses kilometer effort and widens a difficult slow scenario", () => {
    const result = estimateDurationScenarios({ distanceKm: 20, ascentM: 1_000, technicalTerrain: true, heat: true });
    expect(result.expectedHours).toBe(5);
    expect(result.slowHours).toBe(6.25);
    expect(result.confidence).toBe("low");
  });
});
