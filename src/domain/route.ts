export interface Coordinate {
  readonly latitude: number;
  readonly longitude: number;
}

export interface RoutePoint extends Coordinate {
  readonly elevationM?: number;
  /** Cumulative distance from the beginning of the complete route. */
  readonly distanceM: number;
}

export interface RouteSegment {
  readonly points: readonly RoutePoint[];
}

export type RouteWarningCode = "large-gap" | "disconnected-segment";

export interface RouteWarning {
  readonly code: RouteWarningCode;
  readonly message: string;
  readonly segmentIndex: number;
  readonly pointIndex?: number;
  readonly gapDistanceM?: number;
}

export interface Route {
  readonly name?: string;
  /** GPX track or route segments, retained in source-file order. */
  readonly segments: readonly RouteSegment[];
  readonly totalDistanceM: number;
  readonly warnings: readonly RouteWarning[];
}
