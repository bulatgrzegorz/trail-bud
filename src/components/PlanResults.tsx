import { useEffect, useState } from "react";
import type { LeafletMouseEvent } from "leaflet";
import { CircleMarker, MapContainer, Polyline, Popup, TileLayer, useMap } from "react-leaflet";
import type { AidStation, DrinkEvent, PlanEvent, PlanResult, RaceTiming, Route, WarningEvent } from "../domain";
import { coordinateAtDistance, projectCoordinateOntoRoute } from "../gpx";
import { createTimingModel, estimateCarbsConsumedAtDistance, estimateCarbsPerHourAtDistance } from "../planner";
import { CarbProgressChart } from "./CarbProgressChart";
import { NutritionExperiment } from "./NutritionExperiment";

interface Props {
  route: Route;
  timing: RaceTiming;
  aidStations: readonly AidStation[];
  result: PlanResult;
  stale: boolean;
}

function formatTime(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function eventPosition(event: PlanEvent) {
  if (event.kind === "drink") return event.from;
  if (event.kind === "warning") return event.position;
  return event.position;
}

function eventLabel(event: PlanEvent): string {
  if (event.kind === "drink") {
    const allocations = event.allocations.map((allocation) => `${Math.round(allocation.volumeMl)} ml from ${allocation.flaskName}`).join(" + ");
    return `Drink ${allocations}`;
  }
  if (event.kind === "gel") return `Take ${event.gelName} (${Math.round(event.carbsG)} g carbs)`;
  if (event.kind === "refill") return `At ${event.aidStationName}, refill ${event.flaskName} with ${Math.round(event.volumeMl)} ml ${event.liquid.name}${event.requiresEmptyFlask ? "; empty it first" : ""}`;
  return event.message;
}

function routeSections(route: Route, fromM: number, toM: number): [number, number][][] {
  const sections: [number, number][][] = [];
  route.segments.forEach((segment) => {
    const first = segment.points[0];
    const last = segment.points.at(-1);
    if (!first || !last || toM < first.distanceM || fromM > last.distanceM) return;
    const startM = Math.max(fromM, first.distanceM);
    const endM = Math.min(toM, last.distanceM);
    if (endM < startM) return;
    const start = coordinateAtDistance(route, startM);
    const end = coordinateAtDistance(route, endM);
    const points: [number, number][] = [[start.latitude, start.longitude]];
    segment.points.forEach((point) => {
      if (point.distanceM > startM && point.distanceM < endM) points.push([point.latitude, point.longitude]);
    });
    points.push([end.latitude, end.longitude]);
    sections.push(points);
  });
  return sections;
}

function MapController({ route, selected }: { route: Route; selected?: PlanEvent }) {
  const map = useMap();
  useEffect(() => {
    if (selected?.kind === "drink") {
      map.fitBounds([[selected.from.latitude, selected.from.longitude], [selected.to.latitude, selected.to.longitude]], { padding: [70, 70], maxZoom: 15 });
      return;
    }
    const point = selected ? eventPosition(selected) : undefined;
    if (point) map.flyTo([point.latitude, point.longitude], Math.max(map.getZoom(), 14), { duration: 0.5 });
    else {
      const bounds = route.segments.flatMap((segment) => segment.points.map((item) => [item.latitude, item.longitude] as [number, number]));
      map.fitBounds(bounds, { padding: [28, 28], maxZoom: 15 });
    }
  }, [map, route, selected]);
  return null;
}

function DrinkLines({ route, event, selected, onSelect, onHover, onLeave }: { route: Route; event: DrinkEvent; selected: boolean; onSelect(): void; onHover(event: LeafletMouseEvent): void; onLeave(): void }) {
  return <>{event.allocations.flatMap((allocation, allocationIndex) => routeSections(route, event.from.distanceM, event.to.distanceM).map((positions, sectionIndex) => (
    <Polyline key={`${allocation.flaskId}-${allocationIndex}-${sectionIndex}`} positions={positions} pathOptions={{ color: allocation.flaskColor, weight: selected ? 10 : 6, opacity: selected ? 1 : 0.76, dashArray: allocationIndex ? "3 9" : undefined }} bubblingMouseEvents={false} eventHandlers={{ click: onSelect, mousemove: onHover, mouseout: onLeave }} />
  )))}</>;
}

function PlanMap({ route, timing, aidStations, events, selectedId, onSelect }: { route: Route; timing: RaceTiming; aidStations: readonly AidStation[]; events: readonly PlanEvent[]; selectedId?: string; onSelect(id: string): void }) {
  const [hovered, setHovered] = useState<{ distanceM: number; elapsedSeconds: number; carbsG: number; carbsPerHour: number }>();
  const timingModel = createTimingModel(route, timing);
  const first = route.segments[0].points[0];
  const selected = events.find((event) => event.id === selectedId);
  const selectedAidStationId = selected?.kind === "refill" ? selected.aidStationId : undefined;
  const showProgress = (event: LeafletMouseEvent) => {
    const projection = projectCoordinateOntoRoute(route, {
      latitude: event.latlng.lat,
      longitude: event.latlng.lng,
    });
    const elapsedSeconds = timingModel.distanceToElapsedSeconds(projection.routeDistanceM);
    setHovered({
      distanceM: projection.routeDistanceM,
      elapsedSeconds,
      carbsG: estimateCarbsConsumedAtDistance(events, projection.routeDistanceM),
      carbsPerHour: estimateCarbsPerHourAtDistance(events, projection.routeDistanceM, elapsedSeconds),
    });
  };
  return (
    <div className="map-frame plan-map">
      <MapContainer center={[first.latitude, first.longitude]} zoom={13} scrollWheelZoom className="leaflet-map" aria-label="Generated nutrition plan map">
        <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <MapController route={route} selected={selected} />
        {route.segments.map((segment, index) => <Polyline key={`base-${index}`} positions={segment.points.map((point) => [point.latitude, point.longitude])} pathOptions={{ color: "#183029", weight: 6, opacity: 0.35 }} eventHandlers={{ mousemove: showProgress, mouseout: () => setHovered(undefined) }} />)}
        {events.filter((event): event is DrinkEvent => event.kind === "drink").map((event) => <DrinkLines key={event.id} route={route} event={event} selected={event.id === selectedId} onSelect={() => onSelect(event.id)} onHover={showProgress} onLeave={() => setHovered(undefined)} />)}
        {aidStations.map((station) => {
          const point = coordinateAtDistance(route, station.distanceM);
          const refill = events.find((event) => event.kind === "refill" && event.aidStationId === station.id);
          return <CircleMarker key={station.id} center={[point.latitude, point.longitude]} radius={station.id === selectedAidStationId ? 11 : 8} pathOptions={{ color: "#f8f5e9", weight: 3, fillColor: "#183029", fillOpacity: 1 }} bubblingMouseEvents={false} eventHandlers={refill ? { click: () => onSelect(refill.id) } : undefined}><Popup><strong>{station.name}</strong><br />km {(station.distanceM / 1000).toFixed(1)}</Popup></CircleMarker>;
        })}
        {events.filter((event) => event.kind === "gel").map((event) => <CircleMarker key={event.id} center={[event.position.latitude, event.position.longitude]} radius={event.id === selectedId ? 10 : 7} pathOptions={{ color: "#fff7d6", weight: 3, fillColor: "#d89b24", fillOpacity: 1 }} bubblingMouseEvents={false} eventHandlers={{ click: () => onSelect(event.id) }}><Popup><strong>{event.gelName}</strong><br />km {(event.position.distanceM / 1000).toFixed(1)} · {formatTime(event.position.elapsedSeconds)}<br />{Math.round(event.carbsG)} g carbohydrate</Popup></CircleMarker>)}
        {events.filter((event): event is WarningEvent & { position: NonNullable<WarningEvent["position"]> } => event.kind === "warning" && Boolean(event.position)).map((event) => <CircleMarker key={event.id} center={[event.position.latitude, event.position.longitude]} radius={event.id === selectedId ? 10 : 7} pathOptions={{ color: "#fff", weight: 2, fillColor: event.severity === "error" ? "#a33a2b" : "#d2693c", fillOpacity: 1 }} bubblingMouseEvents={false} eventHandlers={{ click: () => onSelect(event.id) }}><Popup>{event.message}</Popup></CircleMarker>)}
      </MapContainer>
      <div className={`map-progress${hovered ? " is-active" : ""}`} aria-live="polite">
        {hovered ? <><span>km {(hovered.distanceM / 1000).toFixed(1)} · {formatTime(hovered.elapsedSeconds)} elapsed</span><strong>{Math.round(hovered.carbsG)} g consumed · {Math.round(hovered.carbsPerHour)} g/h average</strong></> : <span>Hover route for progress</span>}
      </div>
      <div className="map-legend"><span><i className="legend-dot aid-dot" /> Aid</span><span><i className="legend-dot gel-dot" /> Gel</span><span>Route color = flask</span></div>
    </div>
  );
}

export function PlanResults({ route, timing, aidStations, result, stale }: Props) {
  const [selectedId, setSelectedId] = useState<string>();
  const warnings = result.events.filter((event) => event.kind === "warning");
  useEffect(() => {
    if (selectedId) document.getElementById(`timeline-${selectedId}`)?.scrollIntoView({ block: "nearest" });
  }, [selectedId]);
  return (
    <section id="plan-results" className="results section-wrap" aria-labelledby="results-title">
      <div className="section-heading results-heading">
        <div><p className="step-label">04 / Course plan</p><h2 id="results-title">Your trail fuel plan</h2></div>
        <span className={`feasibility ${result.summary.feasible ? "is-feasible" : "is-infeasible"}`}>{result.summary.feasible ? "Targets covered" : "Needs attention"}</span>
      </div>
      {stale && <div className="alert alert-warning" role="status"><strong>Inputs changed.</strong> These results show the last generated plan. Generate again to update them.</div>}
      <div className="summary-grid">
        <div><span>Carbohydrate</span><strong>{Math.round(result.summary.averageCarbsPerHour)} <small>g/h</small></strong><em className={result.summary.carbohydrateBalanceG < 0 ? "negative" : ""}>{result.summary.carbohydrateBalanceG >= 0 ? "+" : ""}{Math.round(result.summary.carbohydrateBalanceG)} g balance</em></div>
        <div><span>Fluid</span><strong>{Math.round(result.summary.averageFluidMlPerHour)} <small>ml/h</small></strong><em className={result.summary.fluidBalanceMl < 0 ? "negative" : ""}>{result.summary.fluidBalanceMl >= 0 ? "+" : ""}{Math.round(result.summary.fluidBalanceMl)} ml balance</em></div>
        <div><span>Race duration</span><strong>{formatTime(result.summary.durationSeconds)}</strong><em>{(result.summary.routeDistanceM / 1000).toFixed(1)} km course</em></div>
        <div><span>Longest dry leg</span><strong>{(result.summary.longestLegWithoutRefillM / 1000).toFixed(1)} <small>km</small></strong><em>{Math.round(result.summary.refilledFluidMl)} ml refilled</em></div>
      </div>
      <div className="results-grid">
        <PlanMap route={route} timing={timing} aidStations={aidStations} events={result.events} selectedId={selectedId} onSelect={setSelectedId} />
        <div className="timeline-panel">
          <div className="card-heading"><div><span className="card-number">ORDER</span><h3>Course timeline</h3></div><span>{result.events.length} events</span></div>
          <ol className="timeline">
            {result.events.map((event) => {
              const point = eventPosition(event);
              const type = event.kind === "drink" ? "DRINK" : event.kind === "gel" ? "GEL" : event.kind === "refill" ? "AID" : event.severity.toUpperCase();
              return <li key={event.id} id={`timeline-${event.id}`}><button type="button" className={`${event.kind}${selectedId === event.id ? " selected" : ""}`} onClick={() => setSelectedId(event.id)} aria-pressed={selectedId === event.id}><span className="timeline-meta"><b>{type}</b>{point ? `${formatTime(point.elapsedSeconds)} · km ${(point.distanceM / 1000).toFixed(1)}` : "General warning"}</span><span>{eventLabel(event)}</span>{event.kind === "drink" && <small>to km {(event.to.distanceM / 1000).toFixed(1)} · {formatTime(event.to.elapsedSeconds)}</small>}</button></li>;
            })}
          </ol>
        </div>
      </div>
      <CarbProgressChart route={route} timing={timing} result={result} />
      <NutritionExperiment route={route} timing={timing} result={result} />
      <div className="detail-grid">
        <article className="detail-card"><h3>Inventory usage</h3><p>Starting fluid: <strong>{Math.round(result.summary.startingFluidMl)} ml</strong> · Refilled: <strong>{Math.round(result.summary.refilledFluidMl)} ml</strong></p>{result.summary.gels.length ? <ul>{result.summary.gels.map((gel) => <li key={gel.gelTypeId}><span>{gel.gelName}</span><strong>{gel.used} used / {gel.remaining} left</strong></li>)}</ul> : <p>No gels configured.</p>}</article>
        <article className={`detail-card warning-card${warnings.length ? " has-warnings" : ""}`}><h3>Warnings</h3>{warnings.length ? <ul>{warnings.map((warning) => <li key={warning.id}><button type="button" onClick={() => setSelectedId(warning.id)}>{warning.message}</button></li>)}</ul> : <p>No planner warnings. Conditions and your needs can still change on race day.</p>}</article>
        <article className="detail-card"><h3>Model assumptions</h3><ul>{result.summary.assumptions.map((assumption) => <li key={assumption}>{assumption}</li>)}</ul></article>
      </div>
    </section>
  );
}
