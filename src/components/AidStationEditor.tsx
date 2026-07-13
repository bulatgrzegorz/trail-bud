import { useState } from "react";
import type { AidStation, Route } from "../domain";

interface Props {
  route: Route;
  stations: readonly AidStation[];
  onChange(stations: readonly AidStation[]): void;
  onAdd(distanceM: number): void;
}

export function AidStationEditor({ route, stations, onChange, onAdd }: Props) {
  const [distanceKm, setDistanceKm] = useState(Math.min(10, route.totalDistanceM / 2000));
  const update = (id: string, patch: Partial<AidStation>) => onChange(stations.map((station) => station.id === id ? { ...station, ...patch } : station));

  return (
    <aside className="editor-card aid-editor" aria-labelledby="aid-editor-title">
      <div className="card-heading"><div><span className="card-number">AID</span><h3 id="aid-editor-title">Stations</h3></div><span>{stations.length} marked</span></div>
      <div className="inline-add">
        <label>Exact distance (km)<input type="number" min="0" max={route.totalDistanceM / 1000} step="0.1" value={distanceKm} onChange={(event) => setDistanceKm(Number(event.target.value))} /></label>
        <button type="button" onClick={() => Number.isFinite(distanceKm) && onAdd(distanceKm * 1000)} disabled={!Number.isFinite(distanceKm) || distanceKm < 0 || distanceKm * 1000 > route.totalDistanceM}>Add</button>
      </div>
      {stations.length === 0 ? <p className="empty-copy">No aid marked yet. Click the map or enter a distance.</p> : (
        <div className="station-list">
          {stations.map((station, index) => (
            <fieldset className="station-row" key={station.id}>
              <legend>Station {index + 1}</legend>
              <div className="field-row two-one">
                <label>Name<input value={station.name} onChange={(event) => update(station.id, { name: event.target.value })} /></label>
                <label>km<input type="number" min="0" max={route.totalDistanceM / 1000} step="0.1" value={station.distanceM / 1000} onChange={(event) => update(station.id, { distanceM: Number(event.target.value) * 1000 })} /></label>
              </div>
              <div className="check-row">
                <label><input type="checkbox" checked={station.waterAvailable} onChange={(event) => update(station.id, { waterAvailable: event.target.checked })} /> Water</label>
                <label><input type="checkbox" checked={Boolean(station.carbDrink)} onChange={(event) => update(station.id, { carbDrink: event.target.checked ? { kind: "carbDrink", name: "Course mix", carbsPer100Ml: 6 } : undefined })} /> Carb drink</label>
              </div>
              {station.carbDrink && <div className="field-row two-one"><label>Drink name<input value={station.carbDrink.name} onChange={(event) => update(station.id, { carbDrink: { ...station.carbDrink!, name: event.target.value } })} /></label><label>g / 100 ml<input type="number" min="0" step="0.1" value={station.carbDrink.carbsPer100Ml} onChange={(event) => update(station.id, { carbDrink: { ...station.carbDrink!, carbsPer100Ml: Number(event.target.value) } })} /></label></div>}
              <button className="text-button danger" type="button" onClick={() => onChange(stations.filter((item) => item.id !== station.id))}>Remove station</button>
            </fieldset>
          ))}
        </div>
      )}
    </aside>
  );
}
