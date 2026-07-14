import type { DurationEstimateInput, DurationScenario } from "../domain";

const round = (value: number) => Math.round(value * 100) / 100;

export function estimateDurationScenarios(input: DurationEstimateInput): DurationScenario {
  const factors = {
    course: input.courseFactor ?? 1,
    weather: input.weatherFactor ?? 1,
    altitude: input.altitudeFactor ?? 1,
    aidStops: input.aidStopHours ?? 0,
  };
  let expected: number;
  let confidence: DurationScenario["confidence"];
  const explanation: string[] = [];
  if (input.expectedHours && input.expectedHours > 0) {
    expected = input.expectedHours;
    confidence = "high";
    explanation.push("Uses your entered comparable-race finish estimate.");
  } else if (input.comparableTrailHours && input.comparableTrailHours > 0) {
    expected = input.comparableTrailHours;
    confidence = "medium";
    explanation.push("Uses your comparable trail result.");
  } else {
    const speed = input.comparableEffortSpeedKmPerHour ?? 6;
    expected = (input.distanceKm + input.ascentM / 100) / speed
      * factors.course * factors.weather * factors.altitude + factors.aidStops;
    confidence = input.comparableEffortSpeedKmPerHour ? "medium" : "low";
    explanation.push(input.comparableEffortSpeedKmPerHour
      ? "Uses a course-adjusted kilometer-effort estimate."
      : "Uses a generic kilometer-effort estimate; confirm this finish time.");
  }
  const slowMargin = 0.15 + ([input.technicalTerrain, input.heat, input.altitude, input.darkness, input.firstTimeUltra].filter(Boolean).length >= 2 ? 0.1 : 0);
  return {
    fastHours: round(Math.max(0.05, expected * 0.9)),
    expectedHours: round(expected),
    slowHours: round(expected * (1 + slowMargin)),
    confidence,
    explanation,
    factors,
  };
}
