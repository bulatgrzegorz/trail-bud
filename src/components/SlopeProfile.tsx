import { useEffect, useRef, useState } from "react";
import {
  Chart,
  Filler,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
  type ChartConfiguration,
} from "chart.js";
import zoomPlugin from "chartjs-plugin-zoom";
import type { Route } from "../domain";
import { flattenRoutePoints } from "../gpx/routeGeometry";
import { buildSlopeProfile, type SlopeProfileOptions } from "../gpx/slopeProfile";

Chart.register(LineController, LineElement, PointElement, LinearScale, Tooltip, Filler, zoomPlugin);

interface ProfilePoint {
  readonly x: number;
  readonly y: number;
  readonly gradePercent: number;
  readonly sectionLengthM: number;
}

function distanceLabel(distanceM: number): string {
  return `${(distanceM / 1000).toFixed(distanceM < 10_000 ? 1 : 0)} km`;
}

export function SlopeProfile({ route }: { route: Route }) {
  const [options, setOptions] = useState<Required<SlopeProfileOptions>>({
    minimumDistanceM: 200,
    combineDifferencePercent: 3,
  });
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const chartRef = useRef<Chart<"line"> | null>(null);
  const profile = buildSlopeProfile(route, options);
  const elevationPoints = flattenRoutePoints(route).filter((point) => Number.isFinite(point.elevationM));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || profile.length === 0) return;

    const configuration: ChartConfiguration<"line", ProfilePoint[]> = {
      type: "line",
      data: {
        datasets: profile.map((segment) => {
          const sectionLengthM = segment.end.distanceM - segment.start.distanceM;
          return {
            data: elevationPoints
              .filter((point) => point.distanceM >= segment.start.distanceM && point.distanceM <= segment.end.distanceM)
              .map((point) => ({
                x: point.distanceM,
                y: point.elevationM!,
                gradePercent: segment.gradePercent,
                sectionLengthM,
              })),
            borderColor: segment.color,
            backgroundColor: `${segment.color}99`,
            borderWidth: 3,
            fill: "origin",
            pointRadius: 0,
            pointHoverRadius: 5,
            pointHoverBackgroundColor: segment.color,
            pointHoverBorderColor: "#fcfaf1",
            pointHoverBorderWidth: 2,
          };
        }),
      },
      options: {
        animation: false,
        maintainAspectRatio: false,
        interaction: { mode: "nearest", axis: "x", intersect: false },
        scales: {
          x: {
            type: "linear",
            title: { display: true, text: "Distance" },
            ticks: { callback: (value) => distanceLabel(Number(value)) },
          },
          y: { title: { display: true, text: "Elevation (m)" } },
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            filter: (_item, index) => index === 0,
            callbacks: {
              title: (items) => `Distance: ${distanceLabel(Number(items[0].parsed.x))}`,
              label: (item) => `Elevation: ${Math.round(Number(item.parsed.y))} m`,
              afterLabel: (item) => {
                const point = item.raw as ProfilePoint;
                return [
                  `Grade: ${point.gradePercent.toFixed(1)}%`,
                  `Slope section: ${distanceLabel(point.sectionLengthM)}`,
                ];
              },
            },
          },
          zoom: {
            limits: { x: { min: 0, max: route.totalDistanceM, minRange: 50 } },
            pan: { enabled: true, mode: "x" },
            zoom: { wheel: { enabled: true }, pinch: { enabled: true }, drag: { enabled: true }, mode: "x" },
          },
        },
      },
    };

    const chart = new Chart(canvas, configuration);
    chartRef.current = chart;
    return () => {
      chart.destroy();
      chartRef.current = null;
    };
  }, [route, options]);

  if (profile.length === 0) {
    return <div className="slope-empty">This GPX route has no elevation data to draw a slope profile.</div>;
  }

  return (
    <div className="slope-profile">
      <div className="slope-profile-heading">
        <div><strong>Slope profile</strong><span>Grade-colored elevation, segmented from the GPX route</span></div>
        <div className="slope-actions">
          <span className="slope-profile-summary">{profile.length} grade sections</span>
          <button type="button" onClick={() => chartRef.current?.zoom(1.25)}>Zoom in</button>
          <button type="button" onClick={() => chartRef.current?.zoom(0.8)}>Zoom out</button>
          <button type="button" onClick={() => chartRef.current?.resetZoom()}>Reset</button>
        </div>
      </div>
      <div className="slope-settings">
        <label>Minimum segment distance (m)<input type="number" min="1" step="10" value={options.minimumDistanceM} onChange={(event) => setOptions((current) => ({ ...current, minimumDistanceM: Math.max(1, Number(event.target.value) || 1) }))} /></label>
        <label>Merge grade difference (%)<input type="number" min="0" step="0.5" value={options.combineDifferencePercent} onChange={(event) => setOptions((current) => ({ ...current, combineDifferencePercent: Math.max(0, Number(event.target.value) || 0) }))} /></label>
        <span>Scroll, pinch, or drag to zoom and pan. Hover a section for its grade and length.</span>
      </div>
      <div className="slope-chart-wrap"><canvas ref={canvasRef} aria-label="Interactive elevation profile colored by route slope" role="img" /></div>
      <div className="slope-legend"><span>Descent</span><i aria-hidden="true" /><span>Flat</span><i aria-hidden="true" /><span>Climb</span></div>
    </div>
  );
}
