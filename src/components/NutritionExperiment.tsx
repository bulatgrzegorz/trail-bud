import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { PlanResult, RaceTiming, Route } from "../domain";
import {
  buildNutritionDraftSeries,
  createNutritionDraft,
  createTimingModel,
  estimateDraftCarbsAtDistance,
  totalDraftCarbs,
  type NutritionDraftItem,
  type NutritionDraftPoint,
} from "../planner";

interface Props {
  route: Route;
  timing: RaceTiming;
  result: PlanResult;
}

const WIDTH = 960;
const HEIGHT = 360;
const LEFT = 58;
const RIGHT = 64;
const TOP = 24;
const BOTTOM = 58;

function formatTime(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function NutritionExperiment({ route, timing, result }: Props) {
  const generatedItems = () => createNutritionDraft(result.events);
  const [items, setItems] = useState<readonly NutritionDraftItem[]>(generatedItems);
  const [selectedId, setSelectedId] = useState<string>();
  const [cursorDistanceM, setCursorDistanceM] = useState(route.totalDistanceM / 2);
  const [hovered, setHovered] = useState<NutritionDraftPoint>();
  const [gelCarbsG, setGelCarbsG] = useState(25);
  const [mixCarbsG, setMixCarbsG] = useState(40);
  const [mixSpanKm, setMixSpanKm] = useState(5);
  const drag = useRef<{ id: string; pointerId: number; startDistanceM: number; item: NutritionDraftItem } | undefined>(undefined);
  const nextId = useRef(0);

  useEffect(() => {
    setItems(generatedItems());
    setSelectedId(undefined);
    setCursorDistanceM(route.totalDistanceM / 2);
  }, [result, route.totalDistanceM]);

  const timingModel = createTimingModel(route, timing);
  const series = buildNutritionDraftSeries(items, timingModel, route.totalDistanceM);
  const durationHours = result.summary.durationSeconds / 3600;
  const targetCarbsG = result.summary.plannedCarbsG - result.summary.carbohydrateBalanceG;
  const targetCarbsPerHour = durationHours > 0 ? targetCarbsG / durationHours : 0;
  const plannedCarbsG = totalDraftCarbs(items);
  const preStartCarbsG = items.filter((item) => item.kind === "gel" && item.preStart).reduce((sum, item) => sum + item.carbsG, 0);
  const racePlannedCarbsG = plannedCarbsG - preStartCarbsG;
  const maxCarbsG = Math.max(1, targetCarbsG, plannedCarbsG) * 1.12;
  const maxRate = Math.max(1, targetCarbsPerHour, ...series.map((point) => point.carbsPerHour)) * 1.12;
  const plotWidth = WIDTH - LEFT - RIGHT;
  const plotHeight = HEIGHT - TOP - BOTTOM;
  const x = (distanceM: number) => LEFT + distanceM / route.totalDistanceM * plotWidth;
  const carbsY = (carbsG: number) => TOP + plotHeight - carbsG / maxCarbsG * plotHeight;
  const rateY = (rate: number) => TOP + plotHeight - rate / maxRate * plotHeight;
  const carbsPoints = series.map((point) => `${x(point.distanceM)},${carbsY(point.carbsG)}`).join(" ");
  const ratePoints = series.map((point) => `${x(point.distanceM)},${rateY(point.carbsPerHour)}`).join(" ");
  const selected = items.find((item) => item.id === selectedId);
  const active = hovered ?? {
    distanceM: cursorDistanceM,
    elapsedSeconds: timingModel.distanceToElapsedSeconds(cursorDistanceM),
    carbsG: estimateDraftCarbsAtDistance(items, cursorDistanceM),
    carbsPerHour: cursorDistanceM > 0
      ? Math.max(0, estimateDraftCarbsAtDistance(items, cursorDistanceM) - preStartCarbsG) / (timingModel.distanceToElapsedSeconds(cursorDistanceM) / 3600)
      : 0,
  };

  const distanceFromPointer = (event: PointerEvent<SVGSVGElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const viewX = (event.clientX - bounds.left) / bounds.width * WIDTH;
    return clamp((viewX - LEFT) / plotWidth * route.totalDistanceM, 0, route.totalDistanceM);
  };
  const updateItem = (id: string, update: (item: NutritionDraftItem) => NutritionDraftItem) => {
    setItems((current) => current.map((item) => item.id === id ? update(item) : item));
  };
  const addGel = () => {
    const item: NutritionDraftItem = { id: `manual-gel-${++nextId.current}`, kind: "gel", distanceM: cursorDistanceM, carbsG: gelCarbsG, name: "Manual gel" };
    setItems((current) => [...current, item]);
    setSelectedId(item.id);
  };
  const addMix = () => {
    const spanM = Math.max(100, mixSpanKm * 1_000);
    const fromDistanceM = clamp(cursorDistanceM - spanM / 2, 0, Math.max(0, route.totalDistanceM - spanM));
    const item: NutritionDraftItem = { id: `manual-mix-${++nextId.current}`, kind: "drink", fromDistanceM, toDistanceM: Math.min(route.totalDistanceM, fromDistanceM + spanM), carbsG: mixCarbsG, name: "Manual carb mix" };
    setItems((current) => [...current, item]);
    setSelectedId(item.id);
  };
  const beginDrag = (event: PointerEvent<SVGElement>, item: NutritionDraftItem) => {
    event.stopPropagation();
    event.currentTarget.ownerSVGElement?.setPointerCapture(event.pointerId);
    setSelectedId(item.id);
    if (item.kind === "gel" && item.preStart) return;
    const bounds = event.currentTarget.ownerSVGElement!.getBoundingClientRect();
    const viewX = (event.clientX - bounds.left) / bounds.width * WIDTH;
    const distanceM = clamp((viewX - LEFT) / plotWidth * route.totalDistanceM, 0, route.totalDistanceM);
    drag.current = { id: item.id, pointerId: event.pointerId, startDistanceM: distanceM, item };
  };
  const movePointer = (event: PointerEvent<SVGSVGElement>) => {
    const distanceM = distanceFromPointer(event);
    const elapsedSeconds = timingModel.distanceToElapsedSeconds(distanceM);
    const carbsG = estimateDraftCarbsAtDistance(items, distanceM);
    setHovered({ distanceM, elapsedSeconds, carbsG, carbsPerHour: elapsedSeconds > 0 ? Math.max(0, carbsG - preStartCarbsG) / (elapsedSeconds / 3600) : 0 });
    if (!drag.current || drag.current.pointerId !== event.pointerId) return;
    const deltaM = distanceM - drag.current.startDistanceM;
    const original = drag.current.item;
    updateItem(drag.current.id, () => {
      if (original.kind === "gel") return { ...original, distanceM: clamp(original.distanceM + deltaM, 0, route.totalDistanceM) };
      const spanM = original.toDistanceM - original.fromDistanceM;
      const fromDistanceM = clamp(original.fromDistanceM + deltaM, 0, route.totalDistanceM - spanM);
      return { ...original, fromDistanceM, toDistanceM: fromDistanceM + spanM };
    });
  };
  const reset = () => {
    setItems(generatedItems());
    setSelectedId(undefined);
  };

  return (
    <section className="nutrition-lab" aria-labelledby="nutrition-lab-title">
      <div className="nutrition-lab-heading">
        <div><span className="lab-tag">EXPERIMENT</span><div><h3 id="nutrition-lab-title">Build your own carb rhythm</h3><p>Click a course position, add fuel, then drag it. This sandbox does not change the generated plan.</p></div></div>
        <div className="lab-balance"><span>Race plan {racePlannedCarbsG.toFixed(0)} g · target {targetCarbsG.toFixed(0)} g{preStartCarbsG ? ` · +${preStartCarbsG.toFixed(0)} g pre-start` : ""}</span><strong>{durationHours > 0 ? Math.round(racePlannedCarbsG / durationHours) : 0} g/h during race</strong><em className={racePlannedCarbsG < targetCarbsG ? "negative" : ""}>{racePlannedCarbsG >= targetCarbsG ? "+" : ""}{Math.round(racePlannedCarbsG - targetCarbsG)} g race balance</em></div>
      </div>
      <div className="lab-toolbar">
        <div className="lab-position"><span>Place at</span><strong>km {(cursorDistanceM / 1_000).toFixed(1)}</strong><small>{formatTime(timingModel.distanceToElapsedSeconds(cursorDistanceM))}</small></div>
        <label>Gel carbs<input type="number" min="1" step="1" value={gelCarbsG} onChange={(event) => setGelCarbsG(Math.max(1, Number(event.target.value)))} /></label>
        <button type="button" className="lab-add gel-add" onClick={addGel}>+ Add gel</button>
        <label>Mix carbs<input type="number" min="1" step="1" value={mixCarbsG} onChange={(event) => setMixCarbsG(Math.max(1, Number(event.target.value)))} /></label>
        <label>Drink over km<input type="number" min="0.1" step="0.5" value={mixSpanKm} onChange={(event) => setMixSpanKm(Math.max(0.1, Number(event.target.value)))} /></label>
        <button type="button" className="lab-add mix-add" onClick={addMix}>+ Add mix</button>
        <button type="button" className="lab-reset" onClick={reset}>Reset</button>
      </div>
      <div className="lab-chart-wrap">
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label="Interactive carbohydrate plan over route distance" onPointerDown={(event) => setCursorDistanceM(distanceFromPointer(event))} onPointerMove={movePointer} onPointerUp={() => { drag.current = undefined; }} onPointerCancel={() => { drag.current = undefined; }} onPointerLeave={() => setHovered(undefined)}>
          <rect className="lab-hit-area" x={LEFT} y={TOP} width={plotWidth} height={plotHeight} />
          {[0, 0.25, 0.5, 0.75, 1].map((fraction) => {
            const y = TOP + plotHeight * (1 - fraction);
            return <g key={fraction}><line className="chart-grid" x1={LEFT} x2={LEFT + plotWidth} y1={y} y2={y} /><text className="chart-axis" x={LEFT - 10} y={y + 4} textAnchor="end">{Math.round(maxCarbsG * fraction)}g</text><text className="chart-axis" x={LEFT + plotWidth + 10} y={y + 4}>{Math.round(maxRate * fraction)}g/h</text></g>;
          })}
          {[0, 0.25, 0.5, 0.75, 1].map((fraction) => <text className="chart-axis" key={fraction} x={LEFT + plotWidth * fraction} y={HEIGHT - 18} textAnchor="middle">{(route.totalDistanceM / 1_000 * fraction).toFixed(0)} km</text>)}
          <line className="lab-target-total" x1={LEFT} y1={TOP + plotHeight} x2={LEFT + plotWidth} y2={carbsY(targetCarbsG)} />
          <polyline className="lab-carb-line" points={carbsPoints} />
          <line className="chart-target-line" x1={LEFT} x2={LEFT + plotWidth} y1={rateY(targetCarbsPerHour)} y2={rateY(targetCarbsPerHour)} />
          <polyline className="chart-rate-line" points={ratePoints} />
          <line className="lab-place-line" x1={x(cursorDistanceM)} x2={x(cursorDistanceM)} y1={TOP} y2={TOP + plotHeight} />
          {items.filter((item) => item.kind === "drink").map((item) => <g key={item.id} className={`lab-drink${item.id === selectedId ? " selected" : ""}`} onPointerDown={(event) => beginDrag(event, item)}><line x1={x(item.fromDistanceM)} x2={x(item.toDistanceM)} y1={TOP + plotHeight + 17} y2={TOP + plotHeight + 17} /><circle cx={x(item.fromDistanceM)} cy={TOP + plotHeight + 17} r="4" /><circle cx={x(item.toDistanceM)} cy={TOP + plotHeight + 17} r="4" /></g>)}
          {items.filter((item) => item.kind === "gel").map((item) => <circle key={item.id} className={`lab-gel${item.id === selectedId ? " selected" : ""}`} cx={x(item.distanceM)} cy={carbsY(estimateDraftCarbsAtDistance(items, item.distanceM))} r={item.preStart ? 9 : 7} onPointerDown={(event) => beginDrag(event, item)}><title>{item.preStart ? `Pre-start: ${item.name}` : item.name} · {item.carbsG} g</title></circle>)}
          {hovered && <g className="chart-cursor"><line x1={x(hovered.distanceM)} x2={x(hovered.distanceM)} y1={TOP} y2={TOP + plotHeight} /><circle cx={x(hovered.distanceM)} cy={carbsY(hovered.carbsG)} r="5" /><circle className="rate-dot" cx={x(hovered.distanceM)} cy={rateY(hovered.carbsPerHour)} r="5" /></g>}
        </svg>
        <div className="lab-readout" aria-live="polite"><span>By km {(active.distanceM / 1_000).toFixed(1)} · {formatTime(active.elapsedSeconds)}</span><strong>{Math.round(active.carbsG)} g consumed by here · {Math.round(active.carbsPerHour)} g/h</strong><small>Whole-race plan remains {Math.round(plannedCarbsG)} g</small></div>
      </div>
      <div className="chart-legend lab-legend"><span className="carbs-key">Your cumulative plan</span><span className="rate-key">Average g/h</span><span className="target-key">Target g/h</span><span className="lab-target-key">Target total</span><span className="gel-key">Gel</span><span className="mix-key">Carb mix window</span></div>
      {selected && <div className="lab-selection">
        <div><span>Selected</span><strong>{selected.name} · {selected.carbsG} g</strong></div>
        <label>Carbs (g)<input type="number" min="0" step="1" value={selected.carbsG} onChange={(event) => updateItem(selected.id, (item) => ({ ...item, carbsG: Math.max(0, Number(event.target.value)) }))} /></label>
        {selected.kind === "gel" ? selected.preStart ? <span>At -10 min before the start</span> : <label>At km<input type="number" min="0" max={route.totalDistanceM / 1_000} step="0.1" value={(selected.distanceM / 1_000).toFixed(1)} onChange={(event) => updateItem(selected.id, (item) => item.kind === "gel" ? { ...item, distanceM: clamp(Number(event.target.value) * 1_000, 0, route.totalDistanceM) } : item)} /></label> : <>
          <label>From km<input type="number" min="0" max={selected.toDistanceM / 1_000} step="0.1" value={(selected.fromDistanceM / 1_000).toFixed(1)} onChange={(event) => updateItem(selected.id, (item) => item.kind === "drink" ? { ...item, fromDistanceM: clamp(Number(event.target.value) * 1_000, 0, item.toDistanceM) } : item)} /></label>
          <label>To km<input type="number" min={selected.fromDistanceM / 1_000} max={route.totalDistanceM / 1_000} step="0.1" value={(selected.toDistanceM / 1_000).toFixed(1)} onChange={(event) => updateItem(selected.id, (item) => item.kind === "drink" ? { ...item, toDistanceM: clamp(Number(event.target.value) * 1_000, item.fromDistanceM, route.totalDistanceM) } : item)} /></label>
        </>}
        <button type="button" className="lab-remove" onClick={() => { setItems((current) => current.filter((item) => item.id !== selected.id)); setSelectedId(undefined); }}>Remove</button>
      </div>}
    </section>
  );
}
