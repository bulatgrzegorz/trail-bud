import type { NutritionProduct, SupplyRequirement } from "../domain";

export function calculateSupplyRequirement(products: readonly NutritionProduct[], slowHours: number, targetGPerHour: number): SupplyRequirement {
  const carried = products.filter((item) => item.source !== "aid_station").reduce((sum, item) => sum + item.carbohydrateG * item.quantity, 0);
  const reliableAid = products.filter((item) => item.source === "aid_station" && item.quantity > 0 && item.testedByRunner).reduce((sum, item) => sum + item.carbohydrateG * item.quantity, 0);
  const excluded = products.filter((item) => item.source === "aid_station" && (!item.testedByRunner || item.quantity === 0)).reduce((sum, item) => sum + item.carbohydrateG * item.quantity, 0);
  const reserve = slowHours < 3 ? 25 : targetGPerHour * (slowHours <= 6 ? 0.75 : 1.25);
  return { requiredCarbohydrateG: targetGPerHour * slowHours + reserve - reliableAid, reserveCarbohydrateG: reserve, reliableAidStationCarbohydrateG: reliableAid, carriedCarbohydrateG: carried, excludedUnreliableAidStationCarbohydrateG: excluded };
}
