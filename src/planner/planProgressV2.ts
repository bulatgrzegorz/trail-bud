import type { GraphPoint, ScheduledNutritionEvent } from "../domain";

export function buildNutritionGraph(schedule: readonly ScheduledNutritionEvent[], targetGPerHour: number, expectedHours: number): readonly GraphPoint[] {
  const points: GraphPoint[] = [];
  for (let timeMin = 0; timeMin <= Math.ceil(expectedHours * 60 / 5) * 5; timeMin += 5) {
    const raceEvents = schedule.filter((event) => event.timeMin >= 0 && event.timeMin <= timeMin);
    points.push({
      timeMin,
      cumulativeCarbohydrateG: raceEvents.reduce((sum, event) => sum + event.carbohydrateG, 0),
      rolling60CarbohydrateG: schedule.filter((event) => event.timeMin > timeMin - 60 && event.timeMin <= timeMin).reduce((sum, event) => sum + event.carbohydrateG, 0),
      targetCumulativeG: targetGPerHour * timeMin / 60,
    });
  }
  return points;
}
