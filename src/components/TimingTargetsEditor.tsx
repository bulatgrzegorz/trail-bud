import { useState } from "react";
import type { PlannerTargets, RaceTiming, Route, TimingAnchor } from "../domain";

interface Props {
  route: Route;
  timing: RaceTiming;
  targets: PlannerTargets;
  onTimingChange(timing: RaceTiming): void;
  onTargetsChange(targets: PlannerTargets): void;
}

export function TimingTargetsEditor({ route, timing, targets, onTimingChange, onTargetsChange }: Props) {
  const [finishText, setFinishText] = useState(() => {
    const totalMinutes = Math.round(timing.finishTimeSeconds / 60);
    return `${String(Math.floor(totalMinutes / 60)).padStart(2, "0")}:${String(totalMinutes % 60).padStart(2, "0")}`;
  });
  const updateFinish = (value: string) => {
    setFinishText(value);
    const match = /^(\d{1,3}):([0-5]\d)$/.exec(value);
    onTimingChange({
      ...timing,
      finishTimeSeconds: match ? (Number(match[1]) * 60 + Number(match[2])) * 60 : Number.NaN,
    });
  };
  const setAnchors = (anchors: readonly TimingAnchor[]) => onTimingChange({ ...timing, anchors: [...anchors].sort((a, b) => a.distanceM - b.distanceM) });
  const addAnchor = () => {
    const previous = timing.anchors.at(-1);
    const fraction = Math.min(0.85, previous ? previous.distanceM / route.totalDistanceM + 0.15 : 0.5);
    setAnchors([...timing.anchors, { distanceM: route.totalDistanceM * fraction, elapsedSeconds: timing.finishTimeSeconds * fraction }]);
  };
  const updateAnchor = (index: number, patch: Partial<TimingAnchor>) => setAnchors(timing.anchors.map((anchor, itemIndex) => itemIndex === index ? { ...anchor, ...patch } : anchor));

  return (
    <div className="editor-card timing-card">
      <div className="card-heading"><div><span className="card-number">TIME</span><h3>Timing & targets</h3></div></div>
      <div className="field-row target-fields">
        <label>Estimated finish (HH:MM)<input type="text" inputMode="numeric" placeholder="08:00" pattern="[0-9]{1,3}:[0-5][0-9]" value={finishText} onChange={(event) => updateFinish(event.target.value)} /></label>
        <label>Carbohydrate (g / hour)<input type="number" min="0" step="5" value={targets.carbsPerHour} onChange={(event) => onTargetsChange({ ...targets, carbsPerHour: Number(event.target.value) })} /></label>
        <label>Fluid (ml / hour, optional)<input type="number" min="0" step="50" placeholder="Not set" value={targets.fluidMlPerHour ?? ""} onChange={(event) => onTargetsChange({ ...targets, fluidMlPerHour: event.target.value === "" ? undefined : Number(event.target.value) })} /></label>
      </div>
      <div className="subsection-heading"><div><h4>Arrival anchors</h4><p>Optional known arrival estimates refine pacing between points.</p></div><button className="small-button" type="button" onClick={addAnchor}>Add anchor</button></div>
      {timing.anchors.length === 0 ? <p className="empty-copy compact">No anchors. Pace is distributed evenly by distance.</p> : (
        <div className="anchor-list">
          {timing.anchors.map((anchor, index) => (
            <div className="anchor-row" key={index}>
              <label>Distance km<input aria-label={`Anchor ${index + 1} distance in kilometers`} type="number" min="0" max={route.totalDistanceM / 1000} step="0.1" value={anchor.distanceM / 1000} onChange={(event) => updateAnchor(index, { distanceM: Number(event.target.value) * 1000 })} /></label>
              <label>Elapsed hours<input aria-label={`Anchor ${index + 1} elapsed hours`} type="number" min="0" step="0.25" value={anchor.elapsedSeconds / 3600} onChange={(event) => updateAnchor(index, { elapsedSeconds: Number(event.target.value) * 3600 })} /></label>
              <button className="icon-button" aria-label={`Remove anchor ${index + 1}`} type="button" onClick={() => setAnchors(timing.anchors.filter((_, itemIndex) => itemIndex !== index))}>×</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
