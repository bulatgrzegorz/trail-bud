import type { Coordinate, RaceTiming, Route, TimingAnchor } from "../domain";

export interface TimingModel {
  readonly durationSeconds: number;
  distanceToElapsedSeconds(distanceM: number): number;
  elapsedSecondsToDistance(elapsedSeconds: number): number;
  coordinateAtDistance(distanceM: number): Coordinate;
}

function interpolate(value: number, from: TimingAnchor, to: TimingAnchor, key: "distanceM" | "elapsedSeconds"): number {
  const otherKey = key === "distanceM" ? "elapsedSeconds" : "distanceM";
  const ratio = (value - from[key]) / (to[key] - from[key]);
  return from[otherKey] + ratio * (to[otherKey] - from[otherKey]);
}

function bracket(anchors: readonly TimingAnchor[], value: number, key: "distanceM" | "elapsedSeconds"): readonly [TimingAnchor, TimingAnchor] {
  for (let index = 1; index < anchors.length; index += 1) {
    if (value <= anchors[index][key]) return [anchors[index - 1], anchors[index]];
  }
  return [anchors[anchors.length - 2], anchors[anchors.length - 1]];
}

export function createTimingModel(route: Route, timing: RaceTiming): TimingModel {
  if (!Number.isFinite(route.totalDistanceM) || route.totalDistanceM <= 0) {
    throw new RangeError("Route total distance must be a positive finite number.");
  }
  if (!Number.isFinite(timing.finishTimeSeconds) || timing.finishTimeSeconds <= 0) {
    throw new RangeError("Finish time must be a positive finite number.");
  }

  const userAnchors = [...timing.anchors];
  let previous = { distanceM: 0, elapsedSeconds: 0 };
  for (const anchor of userAnchors) {
    if (!Number.isFinite(anchor.distanceM) || !Number.isFinite(anchor.elapsedSeconds)) {
      throw new RangeError("Timing anchors must contain finite values.");
    }
    if (anchor.distanceM <= previous.distanceM || anchor.distanceM >= route.totalDistanceM) {
      throw new RangeError("Timing anchor distances must increase and lie strictly inside the route.");
    }
    if (anchor.elapsedSeconds <= previous.elapsedSeconds || anchor.elapsedSeconds >= timing.finishTimeSeconds) {
      throw new RangeError("Timing anchor times must increase and lie strictly before the finish time.");
    }
    previous = anchor;
  }

  const anchors: readonly TimingAnchor[] = [
    { distanceM: 0, elapsedSeconds: 0 },
    ...userAnchors,
    { distanceM: route.totalDistanceM, elapsedSeconds: timing.finishTimeSeconds },
  ];
  const points = route.segments.flatMap((segment) => segment.points);
  if (points.length === 0) throw new RangeError("Route must contain at least one point.");

  return {
    durationSeconds: timing.finishTimeSeconds,
    distanceToElapsedSeconds(distanceM) {
      if (!Number.isFinite(distanceM) || distanceM < 0 || distanceM > route.totalDistanceM) {
        throw new RangeError("Distance must lie on the route.");
      }
      if (distanceM === 0) return 0;
      if (distanceM === route.totalDistanceM) return timing.finishTimeSeconds;
      const [from, to] = bracket(anchors, distanceM, "distanceM");
      return interpolate(distanceM, from, to, "distanceM");
    },
    elapsedSecondsToDistance(elapsedSeconds) {
      if (!Number.isFinite(elapsedSeconds) || elapsedSeconds < 0 || elapsedSeconds > timing.finishTimeSeconds) {
        throw new RangeError("Elapsed time must lie within the race duration.");
      }
      if (elapsedSeconds === 0) return 0;
      if (elapsedSeconds === timing.finishTimeSeconds) return route.totalDistanceM;
      const [from, to] = bracket(anchors, elapsedSeconds, "elapsedSeconds");
      return interpolate(elapsedSeconds, from, to, "elapsedSeconds");
    },
    coordinateAtDistance(distanceM) {
      if (!Number.isFinite(distanceM) || distanceM < 0 || distanceM > route.totalDistanceM) {
        throw new RangeError("Distance must lie on the route.");
      }
      for (const segment of route.segments) {
        for (let index = 1; index < segment.points.length; index += 1) {
          const from = segment.points[index - 1];
          const to = segment.points[index];
          if (distanceM >= from.distanceM && distanceM <= to.distanceM) {
            if (to.distanceM === from.distanceM) return to;
            const ratio = (distanceM - from.distanceM) / (to.distanceM - from.distanceM);
            return {
              latitude: from.latitude + ratio * (to.latitude - from.latitude),
              longitude: from.longitude + ratio * (to.longitude - from.longitude),
            };
          }
        }
      }
      // Never draw an artificial line across a gap between GPX segments.
      return points.reduce((nearest, point) =>
        Math.abs(point.distanceM - distanceM) < Math.abs(nearest.distanceM - distanceM) ? point : nearest,
      );
    },
  };
}
