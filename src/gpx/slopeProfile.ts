import type { Route, RoutePoint } from "../domain";
import { flattenRoutePoints } from "./routeGeometry";

export interface SlopeSegment {
  readonly start: RoutePoint;
  readonly end: RoutePoint;
  readonly gradePercent: number;
  readonly color: string;
}

export const SLOPE_DISTANCE_THRESHOLD_M = 200;
export const COMBINE_SLOPE_DIFFERENCE_THRESHOLD = 3;

export interface SlopeProfileOptions {
  readonly minimumDistanceM?: number;
  readonly combineDifferencePercent?: number;
}

function percentile(values: readonly number[], percentileValue: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  const position = (sorted.length - 1) * percentileValue;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower);
}

function isLocalExtreme(values: readonly number[], index: number): boolean {
  const start = Math.max(0, index - 3);
  const end = Math.min(values.length - 1, index + 3);
  const value = values[index];
  let maximum = true;
  let minimum = true;
  for (let current = start; current <= end; current += 1) {
    maximum &&= value >= values[current];
    minimum &&= value <= values[current];
  }
  return maximum || minimum;
}

export function slopeColor(gradePercent: number): string {
  if (gradePercent < -40) return "#488f31";
  if (gradePercent < -35) return "#3f9668";
  if (gradePercent < -25) return "#66a464";
  if (gradePercent < -15) return "#8cb161";
  if (gradePercent < -5) return "#b3bd61";
  if (gradePercent < 0) return "#dbc667";
  if (gradePercent < 5) return "#e2af55";
  if (gradePercent < 15) return "#e6964b";
  if (gradePercent < 25) return "#e87b4a";
  if (gradePercent < 35) return "#e65f50";
  return "#de425b";
}

function createSegment(start: RoutePoint, end: RoutePoint): SlopeSegment {
  const distanceM = end.distanceM - start.distanceM;
  const gradePercent = distanceM === 0 ? 0 : 100 * (end.elevationM! - start.elevationM!) / distanceM;
  return { start, end, gradePercent, color: slopeColor(gradePercent) };
}

/**
 * Port of gpx-bud's grade segmentation: a 200 m minimum run, 95th-percentile
 * elevation curvature/extrema breakpoints, and merging grades within 3 percent.
 */
export function buildSlopeProfile(route: Route, options: SlopeProfileOptions = {}): readonly SlopeSegment[] {
  const minimumDistanceM = options.minimumDistanceM ?? SLOPE_DISTANCE_THRESHOLD_M;
  const combineDifferencePercent = options.combineDifferencePercent ?? COMBINE_SLOPE_DIFFERENCE_THRESHOLD;
  const points = flattenRoutePoints(route).filter((point): point is RoutePoint & { elevationM: number } =>
    Number.isFinite(point.elevationM),
  );
  if (points.length < 2) return [];

  const elevations = points.map((point) => point.elevationM);
  const secondDerivative = elevations.map((elevation, index) =>
    index < 2 ? 0 : elevation - 2 * elevations[index - 1] + elevations[index - 2],
  );
  const curvatureThreshold = percentile(secondDerivative, 0.95);
  const segments: SlopeSegment[] = [];
  let segmentStartIndex = 0;

  for (let index = 1; index < points.length - 1; index += 1) {
    const start = points[segmentStartIndex];
    const current = points[index];
    if (current.distanceM - start.distanceM < minimumDistanceM) continue;
    if (Math.abs(secondDerivative[index]) < curvatureThreshold && !isLocalExtreme(elevations, index)) continue;

    const next = createSegment(start, current);
    const previous = segments.at(-1);
    if (previous && Math.abs(previous.gradePercent - next.gradePercent) < combineDifferencePercent) {
      segments[segments.length - 1] = createSegment(previous.start, current);
    } else {
      segments.push(next);
    }
    segmentStartIndex = index;
  }

  const last = points.at(-1)!;
  const start = points[segmentStartIndex];
  if (last.distanceM > start.distanceM) {
    const tail = createSegment(start, last);
    const previous = segments.at(-1);
    if (previous && Math.abs(previous.gradePercent - tail.gradePercent) < combineDifferencePercent) {
      segments[segments.length - 1] = createSegment(previous.start, last);
    } else {
      segments.push(tail);
    }
  }
  return segments;
}
