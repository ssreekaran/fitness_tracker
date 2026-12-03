import { describe, it, expect } from "vitest";
import {
  UNKNOWN_CATEGORY,
  buildFoodLogEntry,
  deriveCategories,
  getFoodCategory,
  getNutrientValue,
  sortFoods,
  DatabaseFood,
} from "../foodDatabase";

const food = (
  overrides: Partial<DatabaseFood> & { nutrients?: Record<string, string> }
): DatabaseFood => {
  const { nutrients = {}, ...rest } = overrides;
  return {
    FoodID: "1",
    FoodDescription: "Test food",
    Nutrients: Object.entries(nutrients).map(([id, value]) => ({
      NutrientID: id,
      NutrientName: `Nutrient ${id}`,
      NutrientSymbol: id,
      Unit: "g",
      NutrientValue: value,
    })),
    ...rest,
  };
};

describe("getFoodCategory", () => {
  it("uses the stored CNF food group name", () => {
    expect(
      getFoodCategory(food({ FoodGroupName: "Fruits and Fruit Juices" }))
    ).toBe("Fruits and Fruit Juices");
  });

  it("falls back to Other when no group is stored", () => {
    expect(getFoodCategory(food({}))).toBe(UNKNOWN_CATEGORY);
    expect(getFoodCategory(food({ FoodGroupName: "  " }))).toBe(
      UNKNOWN_CATEGORY
    );
  });

  it("maps a food with only a FoodGroupID to the official group name", () => {
    expect(getFoodCategory(food({ FoodGroupID: "9" }))).toBe(
      "Fruits and fruit juices"
    );
    expect(getFoodCategory(food({ FoodGroupID: "22" }))).toBe("Mixed Dishes");
    expect(getFoodCategory(food({ FoodGroupID: "25" }))).toBe("Snacks");
    expect(getFoodCategory(food({ FoodGroupID: "1" }))).toBe(
      "Dairy and Egg Products"
    );
  });

  it("falls back to the ID lookup when the stored name is empty, as on the live documents", () => {
    expect(
      getFoodCategory(food({ FoodGroupID: "1", FoodGroupName: "" }))
    ).toBe("Dairy and Egg Products");
  });

  it("falls back to Other for an unknown or missing group ID", () => {
    expect(getFoodCategory(food({ FoodGroupID: "99" }))).toBe(
      UNKNOWN_CATEGORY
    );
    // There is no group 23 or 24 in the CNF list.
    expect(getFoodCategory(food({ FoodGroupID: "23" }))).toBe(
      UNKNOWN_CATEGORY
    );
  });

  it("prefers a stored group name over the ID lookup", () => {
    expect(
      getFoodCategory(
        food({ FoodGroupID: "9", FoodGroupName: "Custom Group" })
      )
    ).toBe("Custom Group");
  });
});

describe("deriveCategories", () => {
  it("counts foods per category from FoodGroupID, sorted alphabetically", () => {
    const foods = [
      food({ FoodID: "1", FoodGroupID: "11" }),
      food({ FoodID: "2", FoodGroupID: "9" }),
      food({ FoodID: "3", FoodGroupID: "11" }),
      food({ FoodID: "4" }),
    ];
    expect(deriveCategories(foods)).toEqual([
      { name: "Fruits and fruit juices", count: 1 },
      { name: "Other", count: 1 },
      { name: "Vegetables and Vegetable Products", count: 2 },
    ]);
  });

  it("returns an empty list for no foods", () => {
    expect(deriveCategories([])).toEqual([]);
  });
});

describe("getNutrientValue", () => {
  it("parses the listed value and returns null when missing", () => {
    const apple = food({ nutrients: { "208": "52", "203": "0.3" } });
    expect(getNutrientValue(apple, "208")).toBe(52);
    expect(getNutrientValue(apple, "203")).toBe(0.3);
    expect(getNutrientValue(apple, "204")).toBeNull();
    expect(getNutrientValue(food({ nutrients: { "208": "" } }), "208")).toBeNull();
  });
});

describe("sortFoods", () => {
  const foods = [
    food({
      FoodID: "30",
      FoodDescription: "Banana",
      nutrients: { "208": "89" },
    }),
    food({
      FoodID: "10",
      FoodDescription: "Apple",
      nutrients: { "208": "52" },
    }),
    food({ FoodID: "20", FoodDescription: "Carrot", nutrients: {} }),
  ];

  it("sorts by Food Code ascending by default", () => {
    expect(sortFoods(foods, "FoodID", "asc").map((f) => f.FoodID)).toEqual([
      "10",
      "20",
      "30",
    ]);
    expect(sortFoods(foods, "FoodID", "desc").map((f) => f.FoodID)).toEqual([
      "30",
      "20",
      "10",
    ]);
  });

  it("sorts by Description alphabetically in both directions", () => {
    expect(
      sortFoods(foods, "FoodDescription", "asc").map((f) => f.FoodDescription)
    ).toEqual(["Apple", "Banana", "Carrot"]);
    expect(
      sortFoods(foods, "FoodDescription", "desc").map((f) => f.FoodDescription)
    ).toEqual(["Carrot", "Banana", "Apple"]);
  });

  it("sorts by a nutrient value, with foods missing the value last", () => {
    expect(sortFoods(foods, "208", "asc").map((f) => f.FoodID)).toEqual([
      "10",
      "30",
      "20",
    ]);
    expect(sortFoods(foods, "208", "desc").map((f) => f.FoodID)).toEqual([
      "30",
      "10",
      "20",
    ]);
  });

  it("does not mutate the input array", () => {
    const copy = [...foods];
    sortFoods(foods, "208", "desc");
    expect(foods.map((f) => f.FoodID)).toEqual(copy.map((f) => f.FoodID));
  });
});

describe("buildFoodLogEntry", () => {
  const apple = food({
    FoodDescription: "Apples, raw, with skin",
    nutrients: { "208": "52", "203": "0.3", "205": "14", "204": "0.2" },
  });

  it("uses the per-100 g values unchanged for 100 g", () => {
    expect(buildFoodLogEntry(apple, 100, "user-1", "2026-12-02", "12:30")).toEqual({
      userId: "user-1",
      name: "Apples, raw, with skin",
      calories: 52,
      protein: 0.3,
      carbs: 14,
      fat: 0.2,
      date: "2026-12-02",
      time: "12:30",
    });
  });

  it("scales values linearly for other quantities, with tracker precision", () => {
    const entry = buildFoodLogEntry(apple, 250, "user-1", "2026-12-02", "12:30");
    expect(entry.calories).toBe(130);
    expect(entry.protein).toBe(0.8);
    expect(entry.carbs).toBe(35);
    expect(entry.fat).toBe(0.5);
  });

  it("treats missing macros as zero", () => {
    const entry = buildFoodLogEntry(
      food({ FoodDescription: "Mystery food" }),
      100,
      "user-1",
      "2026-12-02",
      "12:30"
    );
    expect(entry).toMatchObject({
      calories: 0,
      protein: 0,
      carbs: 0,
      fat: 0,
    });
  });
});
