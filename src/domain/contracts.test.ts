import { describe, expect, it } from "vitest";
import type { PlanEvent, PlanResult } from ".";

function eventLabel(event: PlanEvent): string {
  switch (event.kind) {
    case "drink":
      return `${event.allocations.length} flask allocation`;
    case "gel":
      return event.gelName;
    case "preStart":
      return event.gelName;
    case "refill":
      return event.aidStationName;
    case "warning":
      return event.code;
  }
}

describe("domain contracts", () => {
  it("supports exhaustive generated event handling", () => {
    const result = {
      events: [
        {
          id: "warning-1",
          kind: "warning",
          code: "infeasible-leg",
          severity: "error",
          message: "Not enough carrying capacity for this leg.",
        },
      ],
      summary: {
        routeDistanceM: 42_000,
        durationSeconds: 18_000,
        plannedCarbsG: 0,
        plannedFluidMl: 0,
        averageCarbsPerHour: 0,
        averageFluidMlPerHour: 0,
        carbohydrateBalanceG: -300,
        fluidBalanceMl: -2_500,
        startingFluidMl: 0,
        refilledFluidMl: 0,
        gels: [],
        longestLegWithoutRefillM: 42_000,
        assumptions: [],
        feasible: false,
      },
    } satisfies PlanResult;

    expect(result.events.map(eventLabel)).toEqual(["infeasible-leg"]);
  });
});
