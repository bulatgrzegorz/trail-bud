import { useState, type ChangeEvent } from "react";
import type {
  AidStation,
  CarbMixRecipe,
  Flask,
  GelType,
  PlanResult,
  PlannerInputs,
  PlannerTargets,
  RaceTiming,
  RunnerContext,
  Route,
} from "./domain";
import { carbMixLiquid } from "./domain";
import { parseGpx } from "./gpx";
import { generatePlan, validatePlannerInputs } from "./planner";
import { AidStationEditor } from "./components/AidStationEditor";
import { DebugPanel } from "./components/DebugPanel";
import { InventoryEditor } from "./components/InventoryEditor";
import { PlanResults } from "./components/PlanResults";
import { RouteMap } from "./components/RouteMap";
import { TimingTargetsEditor } from "./components/TimingTargetsEditor";

const DEFAULT_CARB_MIX: CarbMixRecipe = {
  name: "Carb mix",
  portionSizeG: 40,
  carbsPerPortionG: 31.7,
  preparedVolumeMl: 500,
};

const DEFAULT_FLASKS: readonly Flask[] = [
  {
    id: "flask-water",
    name: "Soft flask 1",
    color: "#247ba0",
    capacityMl: 500,
    startingVolumeMl: 500,
    liquid: { kind: "water", name: "Water", carbsPer100Ml: 0 },
  },
  {
    id: "flask-mix",
    name: "Soft flask 2",
    color: "#d2693c",
    capacityMl: 500,
    startingVolumeMl: 500,
    liquid: {
      kind: "carbDrink",
      name: DEFAULT_CARB_MIX.name,
      carbsPer100Ml: DEFAULT_CARB_MIX.carbsPerPortionG / DEFAULT_CARB_MIX.preparedVolumeMl * 100,
    },
  },
];

const DEFAULT_GELS: readonly GelType[] = [
  { id: "gel-standard", name: "Standard gel", carbsG: 25, quantity: 8 },
];

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function routeStats(route: Route) {
  let gainM = 0;
  let pointCount = 0;
  route.segments.forEach((segment) => {
    pointCount += segment.points.length;
    for (let index = 1; index < segment.points.length; index += 1) {
      const from = segment.points[index - 1].elevationM;
      const to = segment.points[index].elevationM;
      if (from !== undefined && to !== undefined && to > from) gainM += to - from;
    }
  });
  return { gainM, pointCount };
}

export default function App() {
  const debugEnabled = import.meta.env.DEV || new URLSearchParams(window.location.search).get("debug") === "1";
  const [route, setRoute] = useState<Route>();
  const [fileName, setFileName] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [timing, setTiming] = useState<RaceTiming>({ finishTimeSeconds: 8 * 3600, anchors: [] });
  const [targets, setTargets] = useState<PlannerTargets>({ carbsPerHour: 60 });
  const [runner, setRunner] = useState<RunnerContext>({ goal: "completion", effort: "moderate", highestTestedCarbohydrateGPerHour: 60, preRaceMeal: "adequate", considerPreStartGel: false, adultConfirmed: true });
  const [carbMix, setCarbMix] = useState<CarbMixRecipe>(DEFAULT_CARB_MIX);
  const [flasks, setFlasks] = useState<readonly Flask[]>(DEFAULT_FLASKS);
  const [gels, setGels] = useState<readonly GelType[]>(DEFAULT_GELS);
  const [aidStations, setAidStations] = useState<readonly AidStation[]>([]);
  const [plan, setPlan] = useState<PlanResult>();
  const [plannedAidStations, setPlannedAidStations] = useState<readonly AidStation[]>([]);
  const [plannedTiming, setPlannedTiming] = useState<RaceTiming>();
  const [planDirty, setPlanDirty] = useState(false);
  const [generationError, setGenerationError] = useState("");

  const changed = () => {
    if (plan) setPlanDirty(true);
    setGenerationError("");
  };

  const loadFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadError("");
    try {
      const parsed = parseGpx(await file.text());
      setRoute(parsed);
      setFileName(file.name);
      setAidStations([]);
      setTiming((current) => ({ ...current, anchors: [] }));
      setPlan(undefined);
      setPlanDirty(false);
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "The GPX file could not be read.");
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  };

  const updateTiming = (next: RaceTiming) => {
    changed();
    setTiming(next);
  };
  const updateTargets = (next: PlannerTargets) => {
    changed();
    setTargets(next);
  };
  const updateRunner = (next: RunnerContext) => {
    changed();
    setRunner(next);
  };
  const updateFlasks = (next: readonly Flask[]) => {
    changed();
    setFlasks(next);
  };
  const updateGels = (next: readonly GelType[]) => {
    changed();
    setGels(next);
  };
  const updateCarbMix = (next: CarbMixRecipe) => {
    changed();
    setCarbMix(next);
    const liquid = carbMixLiquid(next);
    setFlasks((current) => current.map((flask) => flask.liquid.kind === "carbDrink"
      ? { ...flask, liquid }
      : flask));
    setAidStations((current) => current.map((station) => station.carbDrink
      ? { ...station, carbDrink: liquid }
      : station));
  };
  const updateAidStations = (next: readonly AidStation[]) => {
    changed();
    setAidStations([...next].sort((a, b) => a.distanceM - b.distanceM));
  };

  const inputs: PlannerInputs | undefined = route
    ? { route, timing, targets, inventory: { flasks, gels, carbMix }, aidStations, runner, durationEstimate: { expectedHours: timing.finishTimeSeconds / 3600, distanceKm: route.totalDistanceM / 1000, ascentM: routeStats(route).gainM } }
    : undefined;
  const validation = inputs ? validatePlannerInputs(inputs) : undefined;
  const stats = route ? routeStats(route) : undefined;

  const addStation = (distanceM: number) => {
    const station: AidStation = {
      id: uid("aid"),
      name: `Aid ${aidStations.length + 1}`,
      distanceM,
      waterAvailable: true,
    };
    updateAidStations([...aidStations, station]);
  };

  const createPlan = () => {
    if (!inputs || !validation?.valid) return;
    try {
      setPlan(generatePlan(inputs));
      setPlannedAidStations(aidStations);
      setPlannedTiming({ ...timing, anchors: [...timing.anchors] });
      setPlanDirty(false);
      setGenerationError("");
      requestAnimationFrame(() => document.getElementById("plan-results")?.scrollIntoView({ behavior: "smooth" }));
    } catch (error) {
      setGenerationError(error instanceof Error ? error.message : "The plan could not be generated.");
    }
  };

  return (
    <div className="app-shell">
      <header className="site-header">
        <a className="brand" href="#top" aria-label="Trail Fuel Map home">
          <span className="brand-mark" aria-hidden="true">TF</span>
          <span>Trail Fuel Map</span>
        </a>
        <span className="stage-label">Race planning</span>
      </header>

      <main id="top">
        <section className="hero">
          <div>
            <p className="eyebrow">Nutrition, pinned to the trail</p>
            <h1>Know what to carry. Know where to use it.</h1>
            <p className="lede">Load your race route, mark aid, and build a timed fluid and carbohydrate plan you can follow on course.</p>
          </div>
          <label className={`upload-card${uploading ? " is-loading" : ""}`}>
            <span className="upload-kicker">01 / Route file</span>
            <strong>{uploading ? "Reading route..." : route ? "Replace GPX route" : "Choose a GPX route"}</strong>
            <span>GPX track and route points supported</span>
            <input type="file" accept=".gpx,application/gpx+xml,application/xml,text/xml" onChange={loadFile} disabled={uploading} />
          </label>
        </section>

        {uploadError && <div className="alert alert-error" role="alert"><strong>Route not loaded.</strong> {uploadError}</div>}

        {!route ? (
          <section className="empty-route" aria-label="Getting started">
            <div className="empty-contours" aria-hidden="true" />
            <p>Start with the course</p>
            <span>Your GPX and nutrition settings stay in this browser. No account or app backend is used.</span>
          </section>
        ) : (
          <>
            <section className="route-overview section-wrap" aria-labelledby="route-title">
              <div className="section-heading">
                <div><p className="step-label">01 / Route & aid</p><h2 id="route-title">{route.name || fileName || "Uploaded route"}</h2></div>
                <div className="route-stats" aria-label="Route statistics">
                  <span><strong>{(route.totalDistanceM / 1000).toFixed(1)}</strong> km</span>
                  <span><strong>{Math.round(stats!.gainM)}</strong> m gain</span>
                  <span><strong>{stats!.pointCount}</strong> points</span>
                </div>
              </div>
              {route.warnings.length > 0 && (
                <div className="alert alert-warning" role="status">
                  <strong>{route.warnings.length} route warning{route.warnings.length === 1 ? "" : "s"}.</strong>
                  <ul>{route.warnings.map((warning, index) => <li key={`${warning.code}-${index}`}>{warning.message}</li>)}</ul>
                </div>
              )}
              <div className="route-grid">
                <RouteMap route={route} aidStations={aidStations} onAddStation={addStation} />
                <AidStationEditor route={route} carbMix={carbMix} stations={aidStations} onChange={updateAidStations} onAdd={addStation} />
              </div>
            </section>

            <section className="configuration section-wrap" aria-labelledby="configuration-title">
              <div className="section-heading compact-heading">
                <div><p className="step-label">02 / Race inputs</p><h2 id="configuration-title">Build the field plan</h2></div>
                <p>Use targets you have practiced in training.</p>
              </div>
              <div className="config-grid">
                <TimingTargetsEditor route={route} timing={timing} targets={targets} runner={runner} onTimingChange={updateTiming} onTargetsChange={updateTargets} onRunnerChange={updateRunner} />
                 <InventoryEditor carbMix={carbMix} flasks={flasks} gels={gels} onCarbMixChange={updateCarbMix} onFlasksChange={updateFlasks} onGelsChange={updateGels} />
              </div>
            </section>

            <section className="generate-bar section-wrap" aria-labelledby="generate-title">
              <div>
                <p className="step-label">03 / Generate</p>
                <h2 id="generate-title">Ready for the race plan?</h2>
                <p>{validation?.valid ? "Inputs look valid. Generate a deterministic course plan." : "Resolve the input issues below before generating."}</p>
              </div>
              <button className="primary-button" type="button" onClick={createPlan} disabled={!validation?.valid}>Generate nutrition plan</button>
            </section>

            {validation && !validation.valid && (
              <div className="validation-panel section-wrap" role="alert">
                <strong>Check these inputs</strong>
                <ul>{validation.errors.map((error, index) => <li key={`${error.field}-${index}`}><code>{error.field}</code>: {error.message}</li>)}</ul>
              </div>
            )}
            {generationError && <div className="alert alert-error section-wrap" role="alert">{generationError}</div>}
            {plan && plannedTiming && <PlanResults route={route} timing={plannedTiming} aidStations={plannedAidStations} result={plan} stale={planDirty} />}
            {debugEnabled && inputs && validation && <DebugPanel inputs={inputs} validation={validation} result={plan} stale={planDirty} generationError={generationError} />}
          </>
        )}
      </main>

      <footer className="disclaimer">
        <strong>Safety note:</strong> This plan is an estimate for a healthy adult based on the information provided. Test it progressively in training. Weather, pace, illness, medications, gastrointestinal tolerance, and race conditions can change your needs. Do not use an automated plan to manage a medical condition. Seek race medical help for severe or worsening symptoms.
      </footer>
    </div>
  );
}
