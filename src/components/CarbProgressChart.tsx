import { useState, type MouseEvent } from "react";
import type { PlanResult, RaceTiming, Route } from "../domain";
import {
  buildCarbProgressSeries,
  createTimingModel,
  estimateCarbsConsumedAtDistance,
  estimateCarbsPerHourAtDistance,
  type CarbProgressPoint,
} from "../planner";

interface Props {
  route: Route;
  timing: RaceTiming;
  result: PlanResult;
}

const WIDTH = 960;
const HEIGHT = 330;
const LEFT = 58;
const RIGHT = 64;
const TOP = 24;
const BOTTOM = 44;

function formatTime(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export function CarbProgressChart({ route, timing, result }: Props) {
  const [hovered, setHovered] = useState<CarbProgressPoint>();
  const timingModel = createTimingModel(route, timing);
  const series = buildCarbProgressSeries(result.events, timingModel, route.totalDistanceM);
  const durationHours = result.summary.durationSeconds / 3600;
  const preStartCarbsG = result.events.filter((event) => event.kind === "preStart").reduce((sum, event) => sum + event.carbsG, 0);
  const targetCarbsG = result.summary.plannedCarbsG - result.summary.carbohydrateBalanceG;
  const targetCarbsPerHour = durationHours > 0 ? targetCarbsG / durationHours : 0;
  const maxCarbsG = Math.max(1, targetCarbsG, result.summary.plannedCarbsG) * 1.12;
  const maxRate = Math.max(1, targetCarbsPerHour, ...series.map((point) => point.carbsPerHour)) * 1.12;
  const plotWidth = WIDTH - LEFT - RIGHT;
  const plotHeight = HEIGHT - TOP - BOTTOM;
  const x = (distanceM: number) => LEFT + distanceM / route.totalDistanceM * plotWidth;
  const carbsY = (carbsG: number) => TOP + plotHeight - carbsG / maxCarbsG * plotHeight;
  const rateY = (rate: number) => TOP + plotHeight - rate / maxRate * plotHeight;
  const carbsPoints = series.map((point) => `${x(point.distanceM)},${carbsY(point.carbsG)}`).join(" ");
  const ratePoints = series.map((point) => `${x(point.distanceM)},${rateY(point.carbsPerHour)}`).join(" ");
  const areaPoints = `${LEFT},${TOP + plotHeight} ${carbsPoints} ${LEFT + plotWidth},${TOP + plotHeight}`;

  const hover = (event: MouseEvent<SVGSVGElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const viewX = (event.clientX - bounds.left) / bounds.width * WIDTH;
    const fraction = Math.max(0, Math.min(1, (viewX - LEFT) / plotWidth));
    const distanceM = route.totalDistanceM * fraction;
    const elapsedSeconds = timingModel.distanceToElapsedSeconds(distanceM);
    const carbsG = estimateCarbsConsumedAtDistance(result.events, distanceM);
    setHovered({
      distanceM,
      elapsedSeconds,
      carbsG,
      carbsPerHour: estimateCarbsPerHourAtDistance(result.events, distanceM, elapsedSeconds),
    });
  };

  const active = hovered ?? series.at(-1)!;
  return (
    <section className="carb-chart" aria-labelledby="carb-chart-title">
      <div className="carb-chart-heading">
        <div><span className="card-number">CARB</span><div><h3 id="carb-chart-title">Carbohydrate progress</h3><p>{preStartCarbsG ? `Cumulative fueling includes ${Math.round(preStartCarbsG)} g before the start; average g/h uses race intake only` : "Cumulative intake and average since start"}</p></div></div>
        <div className="chart-readout" aria-live="polite"><span>km {(active.distanceM / 1000).toFixed(1)} · {formatTime(active.elapsedSeconds)}</span><strong>{Math.round(active.carbsG)} g total · {Math.round(active.carbsPerHour)} g/h</strong></div>
      </div>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label="Carbohydrate intake over route distance" onMouseMove={hover} onMouseLeave={() => setHovered(undefined)}>
        {[0, 0.25, 0.5, 0.75, 1].map((fraction) => {
          const y = TOP + plotHeight * (1 - fraction);
          return <g key={fraction}><line className="chart-grid" x1={LEFT} x2={LEFT + plotWidth} y1={y} y2={y} /><text className="chart-axis" x={LEFT - 10} y={y + 4} textAnchor="end">{Math.round(maxCarbsG * fraction)}g</text><text className="chart-axis" x={LEFT + plotWidth + 10} y={y + 4}>{Math.round(maxRate * fraction)}g/h</text></g>;
        })}
        {[0, 0.25, 0.5, 0.75, 1].map((fraction) => <text className="chart-axis" key={fraction} x={LEFT + plotWidth * fraction} y={HEIGHT - 15} textAnchor="middle">{(route.totalDistanceM / 1000 * fraction).toFixed(0)} km</text>)}
        <polygon className="chart-carb-area" points={areaPoints} />
        <polyline className="chart-carb-line" points={carbsPoints} />
        <line className="chart-target-line" x1={LEFT} x2={LEFT + plotWidth} y1={rateY(targetCarbsPerHour)} y2={rateY(targetCarbsPerHour)} />
        <polyline className="chart-rate-line" points={ratePoints} />
        {result.events.filter((event) => event.kind === "gel").map((event) => <circle className="chart-gel" key={event.id} cx={x(event.position.distanceM)} cy={carbsY(estimateCarbsConsumedAtDistance(result.events, event.position.distanceM))} r="5" />)}
        {result.events.filter((event) => event.kind === "preStart").map((event) => <circle className="chart-gel" key={event.id} cx={x(0)} cy={carbsY(event.carbsG)} r="7"><title>{event.gelName}: {Math.round(event.carbsG)} g at -10 min</title></circle>)}
        {hovered && <g className="chart-cursor"><line x1={x(hovered.distanceM)} x2={x(hovered.distanceM)} y1={TOP} y2={TOP + plotHeight} /><circle cx={x(hovered.distanceM)} cy={carbsY(hovered.carbsG)} r="5" /><circle className="rate-dot" cx={x(hovered.distanceM)} cy={rateY(hovered.carbsPerHour)} r="5" /></g>}
      </svg>
      <div className="chart-legend"><span className="carbs-key">{preStartCarbsG ? "Effective cumulative carbs" : "Cumulative carbs"}</span><span className="rate-key">Average since start</span><span className="target-key">Target g/h</span><span className="gel-key">Gel</span></div>
    </section>
  );
}
