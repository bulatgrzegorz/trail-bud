import { useState } from "react";
import type { PlanEvent, PlannerInputs, PlanResult } from "../domain";
import type { PlannerValidationResult } from "../planner";

interface Props {
  inputs: PlannerInputs;
  validation: PlannerValidationResult;
  result?: PlanResult;
  stale: boolean;
  generationError: string;
}

function position(positionValue: { distanceM: number; elapsedSeconds: number }) {
  return {
    distanceM: positionValue.distanceM,
    elapsedSeconds: positionValue.elapsedSeconds,
  };
}

function sanitizeEvent(event: PlanEvent) {
  if (event.kind === "drink") {
    return { ...event, from: position(event.from), to: position(event.to) };
  }
  if (event.kind === "warning") {
    return {
      ...event,
      position: event.position ? position(event.position) : undefined,
      endPosition: event.endPosition ? position(event.endPosition) : undefined,
    };
  }
  return { ...event, position: position(event.position) };
}

function createReport({ inputs, validation, result, stale, generationError }: Props) {
  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    app: {
      mode: import.meta.env.MODE,
      userAgent: navigator.userAgent,
    },
    route: {
      totalDistanceM: inputs.route.totalDistanceM,
      segments: inputs.route.segments.map((segment) => ({
        pointCount: segment.points.length,
        fromDistanceM: segment.points[0]?.distanceM,
        toDistanceM: segment.points.at(-1)?.distanceM,
      })),
      warnings: inputs.route.warnings,
      coordinatesOmitted: true,
    },
    inputs: {
      timing: inputs.timing,
      targets: inputs.targets,
      inventory: inputs.inventory,
      aidStations: inputs.aidStations,
      guidanceIntervalSeconds: inputs.guidanceIntervalSeconds,
    },
    validation,
    generationError: generationError || undefined,
    planStale: stale,
    result: result ? {
      summary: result.summary,
      events: result.events.map(sanitizeEvent),
    } : undefined,
  };
}

export function DebugPanel(props: Props) {
  const [status, setStatus] = useState("");
  const report = JSON.stringify(createReport(props), null, 2);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(report);
      setStatus("Copied to clipboard.");
    } catch {
      setStatus("Clipboard access failed. Select the report text or download it instead.");
    }
  };

  const download = () => {
    const url = URL.createObjectURL(new Blob([report], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `trail-fuel-debug-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setStatus("Debug report downloaded.");
  };

  return (
    <section className="debug-panel section-wrap" aria-labelledby="debug-title">
      <div>
        <p className="step-label">Developer diagnostics</p>
        <h2 id="debug-title">Debug report</h2>
        <p>Route coordinates and the uploaded filename are omitted. Review the report before sharing it.</p>
      </div>
      <div className="debug-actions">
        <button className="small-button" type="button" onClick={copy}>Copy report</button>
        <button className="small-button" type="button" onClick={download}>Download JSON</button>
        <span role="status">{status}</span>
      </div>
      <textarea aria-label="Debug report JSON" readOnly value={report} rows={16} />
    </section>
  );
}
