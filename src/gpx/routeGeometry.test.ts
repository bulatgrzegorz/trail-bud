import { describe, expect, it } from "vitest";
import type { Route } from "../domain";
import {
  coordinateAtDistance,
  flattenRoutePoints,
  projectCoordinateOntoRoute,
} from "./routeGeometry";

const route: Route = {
  segments: [
    {
      points: [
        { latitude: 0, longitude: 0, distanceM: 0 },
        { latitude: 0, longitude: 0.01, distanceM: 1_000 },
      ],
    },
    {
      points: [
        { latitude: 0.01, longitude: 0.01, distanceM: 1_000 },
        { latitude: 0.01, longitude: 0.02, distanceM: 2_000 },
      ],
    },
  ],
  totalDistanceM: 2_000,
  warnings: [],
};

describe("route geometry", () => {
  it("flattens points in segment order", () => {
    expect(flattenRoutePoints(route).map((point) => point.distanceM)).toEqual([
      0, 1_000, 1_000, 2_000,
    ]);
  });

  it("interpolates a coordinate at an exact route distance", () => {
    const first = coordinateAtDistance(route, 250);
    expect(first.latitude).toBe(0);
    expect(first.longitude).toBeCloseTo(0.0025, 10);

    const second = coordinateAtDistance(route, 1_500);
    expect(second.latitude).toBe(0.01);
    expect(second.longitude).toBeCloseTo(0.015, 10);
  });

  it("rejects distances outside the route", () => {
    expect(() => coordinateAtDistance(route, -1)).toThrow(RangeError);
    expect(() => coordinateAtDistance(route, 2_001)).toThrow(RangeError);
  });

  it("projects onto line interiors and returns route distance", () => {
    const projection = projectCoordinateOntoRoute(route, {
      latitude: 0.001,
      longitude: 0.005,
    });

    expect(projection.latitude).toBeCloseTo(0, 8);
    expect(projection.longitude).toBeCloseTo(0.005, 8);
    expect(projection.routeDistanceM).toBeCloseTo(500, 5);
    expect(projection.distanceFromRouteM).toBeCloseTo(111.2, 0);
    expect(projection.segmentIndex).toBe(0);
  });

  it("does not project onto an artificial line between segments", () => {
    const projection = projectCoordinateOntoRoute(route, {
      latitude: 0.005,
      longitude: 0.01,
    });

    expect(projection.routeDistanceM).toBe(1_000);
    expect(projection.distanceFromRouteM).toBeGreaterThan(500);
  });
});
