import type { CarbMixRecipe, Flask, GelType } from "../domain";

interface Props {
  carbMix: CarbMixRecipe;
  flasks: readonly Flask[];
  gels: readonly GelType[];
  onFlasksChange(flasks: readonly Flask[]): void;
  onGelsChange(gels: readonly GelType[]): void;
  onCarbMixChange(carbMix: CarbMixRecipe): void;
}

function uid(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function InventoryEditor({ carbMix, flasks, gels, onCarbMixChange, onFlasksChange, onGelsChange }: Props) {
  const mixCarbsPer100Ml = carbMix.preparedVolumeMl > 0 ? carbMix.carbsPerPortionG / carbMix.preparedVolumeMl * 100 : Number.NaN;
  const updateFlask = (id: string, patch: Partial<Flask>) => onFlasksChange(flasks.map((flask) => flask.id === id ? { ...flask, ...patch } : flask));
  const updateGel = (id: string, patch: Partial<GelType>) => onGelsChange(gels.map((gel) => gel.id === id ? { ...gel, ...patch } : gel));
  const addFlask = () => onFlasksChange([...flasks, { id: uid("flask"), name: `Flask ${flasks.length + 1}`, color: "#6b8e62", capacityMl: 500, startingVolumeMl: 500, liquid: { kind: "water", name: "Water", carbsPer100Ml: 0 } }]);
  const addGel = () => onGelsChange([...gels, { id: uid("gel"), name: `Gel ${gels.length + 1}`, carbsG: 25, quantity: 4 }]);

  return (
    <div className="editor-card inventory-card">
      <div className="card-heading"><div><span className="card-number">PACK</span><h3>Carried inventory</h3></div></div>
      <div className="subsection-heading"><div><h4>Carb mix recipe</h4><p>Portions scale automatically to each flask volume.</p></div></div>
      <div className="field-row mix-fields">
        <label>Product name<input value={carbMix.name} onChange={(event) => onCarbMixChange({ ...carbMix, name: event.target.value })} /></label>
        <label>Portion weight (g)<input type="number" min="0" step="0.1" value={carbMix.portionSizeG} onChange={(event) => onCarbMixChange({ ...carbMix, portionSizeG: Number(event.target.value) })} /></label>
        <label>Carbs / portion (g)<input type="number" min="0" step="0.1" value={carbMix.carbsPerPortionG} onChange={(event) => onCarbMixChange({ ...carbMix, carbsPerPortionG: Number(event.target.value) })} /></label>
        <label>Portion makes (ml)<input type="number" min="0" step="50" value={carbMix.preparedVolumeMl} onChange={(event) => onCarbMixChange({ ...carbMix, preparedVolumeMl: Number(event.target.value) })} /></label>
      </div>
      <div className="subsection-heading"><h4>Flasks</h4><button className="small-button" type="button" onClick={addFlask}>Add flask</button></div>
      <div className="inventory-list">
        {flasks.map((flask, index) => (
          <fieldset className="inventory-item" key={flask.id}>
            <legend><span className="color-chip" style={{ backgroundColor: flask.color }} />Flask {index + 1}</legend>
            <button className="icon-button remove-button" aria-label={`Remove ${flask.name || `flask ${index + 1}`}`} title="Remove flask" type="button" onClick={() => onFlasksChange(flasks.filter((item) => item.id !== flask.id))}>
              <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 7h16M9 7V5h6v2m-8 0 1 12h8l1-12m-7 3v6m4-6v6" /></svg>
            </button>
            <div className="field-row flask-main"><label>Name<input value={flask.name} onChange={(event) => updateFlask(flask.id, { name: event.target.value })} /></label><label>Color<input aria-label={`${flask.name} color`} className="color-input" type="color" value={flask.color} onChange={(event) => updateFlask(flask.id, { color: event.target.value })} /></label></div>
             <div className="field-row three"><label>Capacity ml<input type="number" min="0" step="50" value={flask.capacityMl} onChange={(event) => updateFlask(flask.id, { capacityMl: Number(event.target.value) })} /></label><label>Start ml<input type="number" min="0" step="50" value={flask.startingVolumeMl} onChange={(event) => updateFlask(flask.id, { startingVolumeMl: Number(event.target.value) })} /></label><label>Contents<select value={flask.liquid.kind} onChange={(event) => updateFlask(flask.id, { liquid: event.target.value === "water" ? { kind: "water", name: "Water", carbsPer100Ml: 0 } : { kind: "carbDrink", name: carbMix.name, carbsPer100Ml: mixCarbsPer100Ml } })}><option value="water">Water</option><option value="carbDrink">Carb mix</option></select></label></div>
             {flask.liquid.kind === "carbDrink" && carbMix.preparedVolumeMl > 0 && <p className="mix-dose">Starting mix: {(flask.startingVolumeMl / carbMix.preparedVolumeMl * carbMix.portionSizeG).toFixed(1)} g powder, {(flask.startingVolumeMl / carbMix.preparedVolumeMl * carbMix.carbsPerPortionG).toFixed(1)} g carbs</p>}
           </fieldset>
        ))}
      </div>
      <div className="subsection-heading gel-heading"><h4>Gels</h4><button className="small-button" type="button" onClick={addGel}>Add gel type</button></div>
      <div className="gel-list">
        {gels.map((gel, index) => (
          <fieldset className="gel-row" key={gel.id}><legend>Gel {index + 1}</legend><label>Name<input value={gel.name} onChange={(event) => updateGel(gel.id, { name: event.target.value })} /></label><label>Carbs g<input type="number" min="0" step="1" value={gel.carbsG} onChange={(event) => updateGel(gel.id, { carbsG: Number(event.target.value) })} /></label><label>Quantity<input type="number" min="0" step="1" value={gel.quantity} onChange={(event) => updateGel(gel.id, { quantity: Number(event.target.value) })} /></label><button className="icon-button" aria-label={`Remove ${gel.name}`} type="button" onClick={() => onGelsChange(gels.filter((item) => item.id !== gel.id))}>×</button></fieldset>
        ))}
      </div>
    </div>
  );
}
