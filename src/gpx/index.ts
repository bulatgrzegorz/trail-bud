export {
  GpxParseError,
  LARGE_GAP_DISTANCE_M,
  parseGpx,
} from "./parseGpx";
export {
  coordinateAtDistance,
  flattenRoutePoints,
  haversineDistanceM,
  projectCoordinateOntoRoute,
} from "./routeGeometry";
export type { RouteProjection } from "./routeGeometry";
