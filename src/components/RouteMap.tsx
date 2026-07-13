import { useEffect, useState } from "react";
import { CircleMarker, MapContainer, Polyline, Popup, TileLayer, useMap, useMapEvents } from "react-leaflet";
import type { AidStation, Route } from "../domain";
import { coordinateAtDistance, projectCoordinateOntoRoute } from "../gpx";
import { SlopeProfile } from "./SlopeProfile";

interface RouteMapProps {
  route: Route;
  aidStations: readonly AidStation[];
  onAddStation(distanceM: number): void;
}

function FitRoute({ route }: { route: Route }) {
  const map = useMap();
  useEffect(() => {
    const bounds = route.segments.flatMap((segment) => segment.points.map((point) => [point.latitude, point.longitude] as [number, number]));
    if (bounds.length > 0) map.fitBounds(bounds, { padding: [28, 28], maxZoom: 16 });
  }, [map, route]);
  return null;
}

function AddStationOnClick({ route, onAdd }: { route: Route; onAdd(distanceM: number): void }) {
  useMapEvents({
    click(event) {
      const projection = projectCoordinateOntoRoute(route, { latitude: event.latlng.lat, longitude: event.latlng.lng });
      onAdd(projection.routeDistanceM);
    },
  });
  return null;
}

export function RouteMap({ route, aidStations, onAddStation }: RouteMapProps) {
  const [view, setView] = useState<"map" | "slope">("map");
  const first = route.segments[0].points[0];
  return (
    <div className="route-viewer">
      <div className="route-view-tabs" role="tablist" aria-label="Route view">
        <button type="button" role="tab" aria-selected={view === "map"} onClick={() => setView("map")}>Map</button>
        <button type="button" role="tab" aria-selected={view === "slope"} onClick={() => setView("slope")}>Slope profile</button>
      </div>
      {view === "map" ? <div className="map-frame setup-map">
        <MapContainer center={[first.latitude, first.longitude]} zoom={13} scrollWheelZoom className="leaflet-map" aria-label="Route map. Click near the route to add an aid station.">
          <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
          <FitRoute route={route} />
          <AddStationOnClick route={route} onAdd={onAddStation} />
          {route.segments.map((segment, index) => <Polyline key={index} positions={segment.points.map((point) => [point.latitude, point.longitude])} pathOptions={{ color: "#a3472c", weight: 5, opacity: 0.9 }} />)}
          {aidStations.map((station) => {
            const point = coordinateAtDistance(route, station.distanceM);
            return <CircleMarker key={station.id} center={[point.latitude, point.longitude]} radius={8} pathOptions={{ color: "#f8f5e9", weight: 3, fillColor: "#183029", fillOpacity: 1 }} bubblingMouseEvents={false}><Popup><strong>{station.name}</strong><br />km {(station.distanceM / 1000).toFixed(1)}</Popup></CircleMarker>;
          })}
        </MapContainer>
        <div className="map-instruction">Click map to snap aid to route</div>
      </div> : <SlopeProfile route={route} />}
    </div>
  );
}
