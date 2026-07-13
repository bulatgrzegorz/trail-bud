import type { Coordinate, Route, RoutePoint } from "../domain";

const EARTH_RADIUS_M = 6_371_008.8;
const DEGREES_TO_RADIANS = Math.PI / 180;
const RADIANS_TO_DEGREES = 180 / Math.PI;

export interface RouteProjection extends Coordinate {
  readonly routeDistanceM: number;
  readonly distanceFromRouteM: number;
  readonly segmentIndex: number;
}

function wrappedLongitudeDeltaDegrees(from: number, to: number): number {
  return ((to - from + 540) % 360) - 180;
}

function normalizeLongitude(longitude: number): number {
  return ((longitude + 540) % 360) - 180;
}

function assertCoordinate(coordinate: Coordinate): void {
  if (
    !Number.isFinite(coordinate.latitude) ||
    !Number.isFinite(coordinate.longitude) ||
    coordinate.latitude < -90 ||
    coordinate.latitude > 90 ||
    coordinate.longitude < -180 ||
    coordinate.longitude > 180
  ) {
    throw new RangeError("Coordinate latitude or longitude is invalid.");
  }
}

export function haversineDistanceM(a: Coordinate, b: Coordinate): number {
  const latitudeDelta = (b.latitude - a.latitude) * DEGREES_TO_RADIANS;
  const longitudeDelta =
    wrappedLongitudeDeltaDegrees(a.longitude, b.longitude) * DEGREES_TO_RADIANS;
  const latitudeA = a.latitude * DEGREES_TO_RADIANS;
  const latitudeB = b.latitude * DEGREES_TO_RADIANS;
  const sinLatitude = Math.sin(latitudeDelta / 2);
  const sinLongitude = Math.sin(longitudeDelta / 2);
  const haversine =
    sinLatitude * sinLatitude +
    Math.cos(latitudeA) * Math.cos(latitudeB) * sinLongitude * sinLongitude;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(Math.min(1, haversine)));
}

export function flattenRoutePoints(route: Route): RoutePoint[] {
  return route.segments.flatMap((segment) => segment.points);
}

function interpolateCoordinate(a: Coordinate, b: Coordinate, fraction: number): Coordinate {
  return {
    latitude: a.latitude + (b.latitude - a.latitude) * fraction,
    longitude: normalizeLongitude(
      a.longitude + wrappedLongitudeDeltaDegrees(a.longitude, b.longitude) * fraction,
    ),
  };
}

export function coordinateAtDistance(route: Route, distanceM: number): Coordinate {
  if (!Number.isFinite(distanceM) || distanceM < 0 || distanceM > route.totalDistanceM) {
    throw new RangeError(
      `Route distance must be between 0 and ${route.totalDistanceM} metres.`,
    );
  }

  const points = flattenRoutePoints(route);
  if (points.length === 0) throw new RangeError("Cannot interpolate an empty route.");

  for (const segment of route.segments) {
    for (let index = 1; index < segment.points.length; index += 1) {
      const start = segment.points[index - 1];
      const end = segment.points[index];
      if (distanceM >= start.distanceM && distanceM <= end.distanceM) {
        const lengthM = end.distanceM - start.distanceM;
        return interpolateCoordinate(
          start,
          end,
          lengthM === 0 ? 0 : (distanceM - start.distanceM) / lengthM,
        );
      }
    }
  }

  const exactPoint = points.find((point) => point.distanceM === distanceM);
  if (exactPoint) return { latitude: exactPoint.latitude, longitude: exactPoint.longitude };
  const last = points.at(-1)!;
  return { latitude: last.latitude, longitude: last.longitude };
}

function projectOntoSegment(
  start: RoutePoint,
  end: RoutePoint,
  coordinate: Coordinate,
  segmentIndex: number,
): RouteProjection {
  const meanLatitude =
    ((start.latitude + end.latitude + coordinate.latitude) / 3) * DEGREES_TO_RADIANS;
  const xScale = Math.max(Math.abs(Math.cos(meanLatitude)), 1e-12);
  const startX = wrappedLongitudeDeltaDegrees(coordinate.longitude, start.longitude) * xScale;
  const startY = start.latitude - coordinate.latitude;
  const endX = wrappedLongitudeDeltaDegrees(coordinate.longitude, end.longitude) * xScale;
  const endY = end.latitude - coordinate.latitude;
  const lineX = endX - startX;
  const lineY = endY - startY;
  const lengthSquared = lineX * lineX + lineY * lineY;
  const fraction =
    lengthSquared === 0
      ? 0
      : Math.max(0, Math.min(1, -(startX * lineX + startY * lineY) / lengthSquared));
  const projected = interpolateCoordinate(start, end, fraction);

  return {
    ...projected,
    routeDistanceM: start.distanceM + (end.distanceM - start.distanceM) * fraction,
    distanceFromRouteM: haversineDistanceM(coordinate, projected),
    segmentIndex,
  };
}

export function projectCoordinateOntoRoute(
  route: Route,
  coordinate: Coordinate,
): RouteProjection {
  assertCoordinate(coordinate);
  let best: RouteProjection | undefined;

  route.segments.forEach((segment, segmentIndex) => {
    if (segment.points.length === 1) {
      const point = segment.points[0];
      const candidate: RouteProjection = {
        latitude: point.latitude,
        longitude: point.longitude,
        routeDistanceM: point.distanceM,
        distanceFromRouteM: haversineDistanceM(coordinate, point),
        segmentIndex,
      };
      if (!best || candidate.distanceFromRouteM < best.distanceFromRouteM) best = candidate;
    }
    for (let index = 1; index < segment.points.length; index += 1) {
      const candidate = projectOntoSegment(
        segment.points[index - 1],
        segment.points[index],
        coordinate,
        segmentIndex,
      );
      if (!best || candidate.distanceFromRouteM < best.distanceFromRouteM) best = candidate;
    }
  });

  if (!best) throw new RangeError("Cannot project onto an empty route.");
  return best;
}
