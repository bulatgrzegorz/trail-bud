import type {
  Route,
  RoutePoint,
  RouteSegment,
  RouteWarning,
} from "../domain";
import { haversineDistanceM } from "./routeGeometry";

export const LARGE_GAP_DISTANCE_M = 1_000;

export class GpxParseError extends Error {
  readonly name = "GpxParseError";

  constructor(message: string) {
    super(message);
  }
}

function elementName(element: Element): string {
  return element.localName || element.tagName.split(":").at(-1) || "";
}

function directChildren(element: Element, name?: string): Element[] {
  return Array.from(element.children).filter(
    (child) => name === undefined || elementName(child) === name,
  );
}

function firstDirectText(element: Element, name: string): string | undefined {
  const text = directChildren(element, name)[0]?.textContent?.trim();
  return text || undefined;
}

function parsePoint(element: Element, label: string): Omit<RoutePoint, "distanceM"> {
  const latitudeText = element.getAttribute("lat");
  const longitudeText = element.getAttribute("lon");
  const latitude = !latitudeText?.trim() ? Number.NaN : Number(latitudeText);
  const longitude = !longitudeText?.trim() ? Number.NaN : Number(longitudeText);

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    throw new GpxParseError(
      `${label} has invalid latitude or longitude coordinates.`,
    );
  }

  const elevationText = firstDirectText(element, "ele");
  const elevationM = elevationText === undefined ? undefined : Number(elevationText);

  return {
    latitude,
    longitude,
    ...(Number.isFinite(elevationM) ? { elevationM } : {}),
  };
}

function collectPathElements(root: Element): Element[][] {
  const paths: Element[][] = [];

  function visit(element: Element): void {
    const name = elementName(element);
    if (name === "trkseg") {
      const points = directChildren(element, "trkpt");
      if (points.length > 0) paths.push(points);
      return;
    }
    if (name === "rte") {
      const points = directChildren(element, "rtept");
      if (points.length > 0) paths.push(points);
      return;
    }
    for (const child of directChildren(element)) visit(child);
  }

  visit(root);
  return paths;
}

function routeName(root: Element): string | undefined {
  let metadataName: string | undefined;

  function visit(element: Element): string | undefined {
    const name = elementName(element);
    if (name === "trk" || name === "rte") {
      const pathName = firstDirectText(element, "name");
      if (pathName) return pathName;
    }
    if (name === "metadata") metadataName ??= firstDirectText(element, "name");
    for (const child of directChildren(element)) {
      const result = visit(child);
      if (result) return result;
    }
    return undefined;
  }

  return visit(root) ?? metadataName;
}

/** Parse GPX XML using the browser's DOMParser. Waypoints are deliberately ignored. */
export function parseGpx(xml: string): Route {
  if (typeof xml !== "string" || xml.trim() === "") {
    throw new GpxParseError("The GPX file is empty.");
  }
  if (typeof DOMParser === "undefined") {
    throw new GpxParseError("GPX parsing requires a browser DOMParser.");
  }

  const document = new DOMParser().parseFromString(xml, "application/xml");
  const root = document.documentElement;
  const hasParserError = Array.from(document.getElementsByTagName("*")).some(
    (element) => elementName(element) === "parsererror",
  );
  if (!root || hasParserError) {
    throw new GpxParseError("The file is not valid XML.");
  }
  if (elementName(root) !== "gpx") {
    throw new GpxParseError("The XML document is not a GPX file.");
  }

  const pathElements = collectPathElements(root);
  if (pathElements.length === 0) {
    throw new GpxParseError(
      "The GPX file does not contain any track or route points.",
    );
  }

  const segments: RouteSegment[] = [];
  const warnings: RouteWarning[] = [];
  let cumulativeDistanceM = 0;
  let previousSegmentEnd: RoutePoint | undefined;

  pathElements.forEach((elements, segmentIndex) => {
    const points: RoutePoint[] = [];
    elements.forEach((element, pointIndex) => {
      const point = parsePoint(element, `Point ${pointIndex + 1} in segment ${segmentIndex + 1}`);
      const previousPoint = points.at(-1);
      if (previousPoint) {
        const gapDistanceM = haversineDistanceM(previousPoint, point);
        cumulativeDistanceM += gapDistanceM;
        if (gapDistanceM > LARGE_GAP_DISTANCE_M) {
          warnings.push({
            code: "large-gap",
            message: `Segment ${segmentIndex + 1} has a ${Math.round(gapDistanceM)} m gap between points ${pointIndex} and ${pointIndex + 1}.`,
            segmentIndex,
            pointIndex,
            gapDistanceM,
          });
        }
      }
      points.push({ ...point, distanceM: cumulativeDistanceM });
    });

    if (previousSegmentEnd) {
      const gapDistanceM = haversineDistanceM(previousSegmentEnd, points[0]);
      warnings.push({
        code: "disconnected-segment",
        message: `Segment ${segmentIndex + 1} is separate from the preceding GPX segment (${Math.round(gapDistanceM)} m endpoint gap).`,
        segmentIndex,
        gapDistanceM,
      });
    }
    segments.push({ points });
    previousSegmentEnd = points.at(-1);
  });

  const usableLineCount = segments.reduce(
    (count, segment) => count + Math.max(0, segment.points.length - 1),
    0,
  );
  if (usableLineCount === 0) {
    throw new GpxParseError(
      "The GPX file contains points but no usable path with at least two points in one segment.",
    );
  }

  return {
    name: routeName(root),
    segments,
    totalDistanceM: cumulativeDistanceM,
    warnings,
  };
}
