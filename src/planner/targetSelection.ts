import type { RunnerContext, TargetRecommendation } from "../domain";

export function guidelineRange(expectedHours: number): readonly [number, number] {
  if (expectedHours < 0.75) return [0, 0];
  if (expectedHours < 1.25) return [0, 30];
  if (expectedHours < 2) return [30, 45];
  if (expectedHours < 3) return [45, 60];
  if (expectedHours < 12) return [60, 75];
  return [50, 70];
}

export function selectCarbohydrateTarget(runner: RunnerContext, expectedHours: number): TargetRecommendation {
  const [low, high] = guidelineRange(expectedHours);
  const adjustments: string[] = [];
  const caps: string[] = [];
  if (high === 0) return { guidelineLowGPerHour: low, guidelineHighGPerHour: high, selectedGPerHour: 0, adjustments, caps };
  let target = low;
  if (runner.goal === "competitive_performance" && runner.effort === "high") {
    target = Math.min(high, low + 10);
    adjustments.push("Competitive high-intensity effort moved the target toward the guideline high end.");
  }
  if (runner.firstTimeFueling || runner.recurrentGiSymptoms || runner.effort === "low") {
    target = low;
    adjustments.push("Tolerance or effort context selected the guideline low end.");
  }
  const tested = runner.highestTestedCarbohydrateGPerHour;
  if (tested === undefined) {
    target = Math.min(target, 45);
    caps.push("Unknown tested rate caps this first plan at 45 g/h.");
  } else if (target > tested) {
    target = tested;
    caps.push("Target is capped at the highest repeatedly tolerated rate.");
  }
  target = Math.min(target, 90);
  if (target === 90) caps.push("Standard plans never exceed 90 g/h.");
  const trainingRecommendation = tested !== undefined && tested < low
    ? `For a future event, progress from ${tested} g/h by 5-10 g/h in race-like training over at least two weeks.`
    : undefined;
  return { guidelineLowGPerHour: low, guidelineHighGPerHour: high, selectedGPerHour: target, adjustments, caps, trainingRecommendation };
}
