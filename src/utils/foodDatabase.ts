/**
 * Food Database helpers — pure functions for the Food Database page.
 *
 * The Canadian Nutrient File data in Firestore carries, per food:
 * - FoodID / FoodDescription
 * - FoodGroupID (the CNF food group number, e.g. "9" for Fruits and
 *   fruit juices) — and a FoodGroupName field that is stored EMPTY
 *   on the documents (verified Dec 2026: the transfer that populated
 *   the `foods` collection never filled it in), so the category
 *   filter cannot read the name from the document.
 * - Nutrients[] with NutrientID / NutrientValue (values per 100 g).
 *
 * The group names therefore come from the official CNF FOOD GROUP
 * list instead: public/cnf-fcen-csv/FOOD GROUP.csv in this repo
 * (Health Canada, Canadian Nutrient File), keyed by FoodGroupID
 * below. A stored non-empty FoodGroupName still wins if a document
 * ever carries one. Foods with no (or an unknown) group ID fall
 * under "Other" rather than disappearing from the list.
 *
 * Nothing here touches Firestore, so it is unit-testable in isolation.
 */

export interface DatabaseNutrient {
  NutrientID: string;
  NutrientName: string;
  NutrientSymbol: string;
  Unit: string;
  NutrientValue: string;
}

export interface DatabaseFood {
  FoodID: string;
  FoodDescription: string;
  FoodGroupID?: string;
  FoodGroupName?: string;
  Nutrients: DatabaseNutrient[];
}

/** Category shown for foods that carry no food-group name. */
export const UNKNOWN_CATEGORY = "Other";

/** The CNF nutrient IDs for the macros the food log records. */
export const MACRO_NUTRIENT_IDS = {
  calories: "208", // Energy (kcal)
  protein: "203", // Protein (g)
  carbs: "205", // Carbohydrate (g)
  fat: "204", // Total fat (g)
} as const;

/**
 * Official CNF food-group names by FoodGroupID, transcribed from
 * public/cnf-fcen-csv/FOOD GROUP.csv (Health Canada, Canadian
 * Nutrient File). IDs are not contiguous: there is no group 23 or
 * 24 in the CNF list.
 */
export const CNF_FOOD_GROUPS: Record<string, string> = {
  "1": "Dairy and Egg Products",
  "2": "Spices and Herbs",
  "3": "Babyfoods",
  "4": "Fats and Oils",
  "5": "Poultry Products",
  "6": "Soups, Sauces and Gravies",
  "7": "Sausages and Luncheon meats",
  "8": "Breakfast cereals",
  "9": "Fruits and fruit juices",
  "10": "Pork Products",
  "11": "Vegetables and Vegetable Products",
  "12": "Nuts and Seeds",
  "13": "Beef Products",
  "14": "Beverages",
  "15": "Finfish and Shellfish Products",
  "16": "Legumes and Legume Products",
  "17": "Lamb, Veal and Game",
  "18": "Baked Products",
  "19": "Sweets",
  "20": "Cereals, Grains and Pasta",
  "21": "Fast Foods",
  "22": "Mixed Dishes",
  "25": "Snacks",
};

/** Category a food belongs to for the filter; never empty. */
export function getFoodCategory(food: DatabaseFood): string {
  const storedName = food.FoodGroupName?.trim();
  if (storedName) {
    return storedName;
  }
  const groupId = food.FoodGroupID?.trim();
  if (groupId) {
    return CNF_FOOD_GROUPS[groupId] ?? UNKNOWN_CATEGORY;
  }
  return UNKNOWN_CATEGORY;
}

export interface FoodCategory {
  name: string;
  count: number;
}

/**
 * Distinct categories present in the loaded foods, alphabetically
 * sorted, each with its food count. "Other" (foods with no group)
 * sorts with the rest instead of first.
 */
export function deriveCategories(foods: DatabaseFood[]): FoodCategory[] {
  const counts = new Map<string, number>();
  foods.forEach((food) => {
    const category = getFoodCategory(food);
    counts.set(category, (counts.get(category) ?? 0) + 1);
  });
  return Array.from(counts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * A food's value for one nutrient (per 100 g), or null when the food
 * lists no value for it.
 */
export function getNutrientValue(
  food: DatabaseFood,
  nutrientId: string
): number | null {
  const found = (food.Nutrients || []).find(
    (n) => n.NutrientID === nutrientId
  );
  if (!found || found.NutrientValue === "") {
    return null;
  }
  const value = parseFloat(found.NutrientValue);
  return Number.isNaN(value) ? null : value;
}

export type SortDirection = "asc" | "desc";

/**
 * Sort foods by Food Code (numeric), Description (alphabetical), or
 * one nutrient column (numeric, per 100 g). Foods with no value for
 * a nutrient sort last in both directions; ties break by Food Code
 * so the order is stable across pages.
 */
export function sortFoods(
  foods: DatabaseFood[],
  sortKey: string,
  direction: SortDirection
): DatabaseFood[] {
  const multiplier = direction === "asc" ? 1 : -1;
  const byCode = (a: DatabaseFood, b: DatabaseFood) =>
    Number(a.FoodID) - Number(b.FoodID);

  return foods.slice().sort((a, b) => {
    if (sortKey === "FoodID") {
      return multiplier * byCode(a, b);
    }
    if (sortKey === "FoodDescription") {
      const cmp = (a.FoodDescription || "").localeCompare(
        b.FoodDescription || ""
      );
      return cmp !== 0 ? multiplier * cmp : byCode(a, b);
    }
    const valueA = getNutrientValue(a, sortKey);
    const valueB = getNutrientValue(b, sortKey);
    if (valueA === null && valueB === null) {
      return byCode(a, b);
    }
    if (valueA === null) {
      return 1;
    }
    if (valueB === null) {
      return -1;
    }
    if (valueA === valueB) {
      return byCode(a, b);
    }
    return multiplier * (valueA - valueB);
  });
}

export interface FoodLogEntryInput {
  userId: string;
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  date: string;
  time: string;
}

const roundTo = (value: number, precision: number): number => {
  const factor = Math.pow(10, precision);
  return Math.round((value + Number.EPSILON) * factor) / factor;
};

/**
 * Build the food-log entry for a database food at a chosen quantity.
 * Database values are per 100 g, so they scale linearly; precision
 * matches the Calorie Tracker (whole calories, 1 decimal for macros).
 */
export function buildFoodLogEntry(
  food: DatabaseFood,
  grams: number,
  userId: string,
  date: string,
  time: string
): FoodLogEntryInput {
  const scale = grams / 100;
  const scaled = (nutrientId: string): number =>
    (getNutrientValue(food, nutrientId) ?? 0) * scale;
  return {
    userId,
    name: food.FoodDescription,
    calories: roundTo(scaled(MACRO_NUTRIENT_IDS.calories), 0),
    protein: roundTo(scaled(MACRO_NUTRIENT_IDS.protein), 1),
    carbs: roundTo(scaled(MACRO_NUTRIENT_IDS.carbs), 1),
    fat: roundTo(scaled(MACRO_NUTRIENT_IDS.fat), 1),
    date,
    time,
  };
}
