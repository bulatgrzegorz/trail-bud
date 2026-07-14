import type { NutritionProduct, ScheduledNutritionEvent, TerrainSegment } from "../domain";

const fallback = "If this window is missed, resume gradually at the next safe opportunity; do not double the next serving.";

function terrainAt(timeMin: number, terrain: readonly TerrainSegment[]): TerrainSegment | undefined {
  return terrain.find((segment) => timeMin >= segment.startMin && timeMin < segment.endMin);
}

function safeTime(timeMin: number, terrain: readonly TerrainSegment[]): number | undefined {
  for (const offset of [0, -5, 5, -10, 10, -15, 15]) {
    const candidate = timeMin + offset;
    if (candidate >= 0 && terrainAt(candidate, terrain)?.feedingAccess !== "unsafe") return candidate;
  }
  return undefined;
}

export function buildCarbohydrateSchedule(products: readonly NutritionProduct[], expectedHours: number, targetGPerHour: number, terrain: readonly TerrainSegment[], preStart?: ScheduledNutritionEvent): readonly ScheduledNutritionEvent[] {
  const events: ScheduledNutritionEvent[] = preStart ? [preStart] : [];
  const remaining = products.map((product) => product.quantity);
  if (preStart) {
    const index = products.findIndex((product) => product.id === preStart.productId);
    if (index >= 0) remaining[index] -= 1;
  }
  const durationMin = Math.round(expectedHours * 60 / 5) * 5;
  let accumulated = preStart?.carbohydrateG ?? 0;
  let sequence = 0;
  for (let timeMin = 5; timeMin <= durationMin; timeMin += 5) {
    const required = targetGPerHour * timeMin / 60;
    // Products only fill the rolling gap; drink sources are intentionally handled as small five-minute sips.
    const candidates = products.map((product, index) => ({ product, index })).filter(({ index, product }) => remaining[index] > 0 && product.giTolerance !== "poor");
    const drink = candidates.find(({ product }) => product.form === "drink_mix" && product.fluidMl && product.carbohydrateG > 0);
    if (drink && timeMin % 5 === 0 && accumulated + 0.01 < required) {
      const servingDuration = Math.max(5, Math.round(expectedHours * 60 / Math.max(1, drink.product.quantity) / 5) * 5);
      if (timeMin % servingDuration === 0) {
        const carb = drink.product.carbohydrateG;
        remaining[drink.index] -= 1;
        accumulated += carb;
        events.push({ id: `drink-${++sequence}`, timeMin, productId: drink.product.id, productName: drink.product.name, source: "drink", carbohydrateG: carb, fluidMl: drink.product.fluidMl ?? 0, sodiumMg: drink.product.sodiumMg ?? 0, caffeineMg: drink.product.caffeineMg ?? 0, terrainNote: "Small planned drink sip.", fallback });
        continue;
      }
    }
    if (timeMin < 15 || timeMin % 20 !== 0 || accumulated >= required - 5) continue;
    const slot = safeTime(timeMin, terrain);
    if (slot === undefined) continue;
    const available = candidates.filter(({ product }) => product.form !== "drink_mix" && product.carbohydrateG <= 40);
    const selected = available.sort((a, b) => Math.abs(a.product.carbohydrateG - (required - accumulated)) - Math.abs(b.product.carbohydrateG - (required - accumulated)) || a.index - b.index || a.product.id.localeCompare(b.product.id))[0];
    if (!selected) continue;
    remaining[selected.index] -= 1;
    accumulated += selected.product.carbohydrateG;
    const terrainSegment = terrainAt(slot, terrain);
    events.push({ id: `fuel-${++sequence}`, timeMin: slot, productId: selected.product.id, productName: selected.product.name, source: "product", carbohydrateG: selected.product.carbohydrateG, fluidMl: selected.product.isotonicGel ? 0 : selected.product.waterRequiredMl ?? 0, sodiumMg: selected.product.sodiumMg ?? 0, caffeineMg: selected.product.caffeineMg ?? 0, terrainNote: terrainSegment ? `${terrainSegment.type}; ${terrainSegment.feedingAccess} feeding access.` : "Safe feeding window.", deadlineMin: slot + 15, fallback });
  }
  return events.sort((a, b) => a.timeMin - b.timeMin || a.id.localeCompare(b.id));
}
