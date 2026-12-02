import { describe, it, expect, beforeEach, vi } from "vitest";
import { renderWithoutRouter, screen, waitFor } from "../../../utils/test-utils";
import userEvent from "@testing-library/user-event";
import FoodDatabase from "../FoodDatabase";
import { addFoodEntry } from "../../../services/foodService";

const { mockAuthState } = vi.hoisted(() => ({
  mockAuthState: { user: { uid: "test-user" } as unknown },
}));

vi.mock("../../../components/Navbar/hooks/useAuth", () => ({
  useAuth: () => ({ user: mockAuthState.user, loading: false, signOut: vi.fn() }),
}));

vi.mock("../../../services/foodService", () => ({
  addFoodEntry: vi.fn(() => Promise.resolve({})),
}));

const mockFoods = [
  {
    FoodID: "100",
    FoodDescription: "Apples, raw",
    // Live shape: the stored FoodGroupName is empty and the group
    // comes from FoodGroupID (9 = Fruits and fruit juices).
    FoodGroupID: "9",
    FoodGroupName: "",
    Nutrients: [
      { NutrientID: "208", NutrientName: "Energy", NutrientSymbol: "Energy", Unit: "kcal", NutrientValue: "52" },
      { NutrientID: "203", NutrientName: "Protein", NutrientSymbol: "Protein", Unit: "g", NutrientValue: "0.3" },
      { NutrientID: "205", NutrientName: "Carbohydrate", NutrientSymbol: "Carbs", Unit: "g", NutrientValue: "14" },
      { NutrientID: "204", NutrientName: "Total Fat", NutrientSymbol: "Fat", Unit: "g", NutrientValue: "0.2" },
    ],
  },
  {
    FoodID: "50",
    FoodDescription: "Chicken, roasted",
    FoodGroupID: "5",
    FoodGroupName: "",
    Nutrients: [
      { NutrientID: "208", NutrientName: "Energy", NutrientSymbol: "Energy", Unit: "kcal", NutrientValue: "200" },
      { NutrientID: "203", NutrientName: "Protein", NutrientSymbol: "Protein", Unit: "g", NutrientValue: "30" },
      { NutrientID: "205", NutrientName: "Carbohydrate", NutrientSymbol: "Carbs", Unit: "g", NutrientValue: "0" },
      { NutrientID: "204", NutrientName: "Total Fat", NutrientSymbol: "Fat", Unit: "g", NutrientValue: "8" },
    ],
  },
  {
    FoodID: "200",
    FoodDescription: "Rice, white, cooked",
    FoodGroupID: "20",
    FoodGroupName: "",
    Nutrients: [
      { NutrientID: "208", NutrientName: "Energy", NutrientSymbol: "Energy", Unit: "kcal", NutrientValue: "130" },
      { NutrientID: "203", NutrientName: "Protein", NutrientSymbol: "Protein", Unit: "g", NutrientValue: "2.7" },
      { NutrientID: "205", NutrientName: "Carbohydrate", NutrientSymbol: "Carbs", Unit: "g", NutrientValue: "28" },
      { NutrientID: "204", NutrientName: "Total Fat", NutrientSymbol: "Fat", Unit: "g", NutrientValue: "0.3" },
    ],
  },
  {
    FoodID: "300",
    FoodDescription: "Mystery food",
    Nutrients: [
      { NutrientID: "208", NutrientName: "Energy", NutrientSymbol: "Energy", Unit: "kcal", NutrientValue: "89" },
    ],
  },
];

vi.mock("firebase/firestore", () => ({
  collection: vi.fn(() => ({})),
  query: vi.fn(() => ({})),
  getDocs: vi.fn(() =>
    Promise.resolve({
      docs: mockFoods.map((food) => ({ data: () => food })),
    })
  ),
}));

vi.mock("../../../firebase", () => ({ db: {} }));

const mockAddFoodEntry = vi.mocked(addFoodEntry);

const rowDescriptions = (): string[] =>
  Array.from(document.querySelectorAll("tbody tr")).map(
    (row) => row.querySelector("td:nth-child(2)")?.textContent ?? ""
  );

const todayLocal = (): string => {
  const now = new Date();
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
};

describe("FoodDatabase", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthState.user = { uid: "test-user" } as unknown;
    sessionStorage.clear();
  });

  const renderPage = async () => {
    renderWithoutRouter(<FoodDatabase />);
    await waitFor(() =>
      expect(screen.getByText("Showing 1-4 of 4 foods")).toBeInTheDocument()
    );
  };

  it("lists foods sorted by Food Code and offers the ID-derived food groups as categories", async () => {
    await renderPage();
    expect(rowDescriptions()).toEqual([
      "Chicken, roasted",
      "Apples, raw",
      "Rice, white, cooked",
      "Mystery food",
    ]);
    const select = screen.getByLabelText("Category");
    expect(select).toHaveValue("All");
    expect(screen.getByRole("option", { name: "Cereals, Grains and Pasta (1)" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Fruits and fruit juices (1)" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Poultry Products (1)" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Other (1)" })).toBeInTheDocument();
  });

  it("filters by category, combined with the text search", async () => {
    const user = userEvent.setup();
    await renderPage();

    await user.selectOptions(screen.getByLabelText("Category"), "Poultry Products");
    expect(rowDescriptions()).toEqual(["Chicken, roasted"]);
    expect(screen.getByText("Showing 1-1 of 1 foods")).toBeInTheDocument();

    // Search narrows the category result further; a non-matching term empties it.
    await user.type(screen.getByLabelText("Search food name or code"), "rice");
    expect(rowDescriptions()).toEqual([]);
    await user.clear(screen.getByLabelText("Search food name or code"));
    await user.type(screen.getByLabelText("Search food name or code"), "chicken");
    expect(rowDescriptions()).toEqual(["Chicken, roasted"]);
  });

  it("filters by an ID-derived category", async () => {
    const user = userEvent.setup();
    await renderPage();

    await user.selectOptions(screen.getByLabelText("Category"), "Cereals, Grains and Pasta");
    expect(rowDescriptions()).toEqual(["Rice, white, cooked"]);
    expect(screen.getByText("Showing 1-1 of 1 foods")).toBeInTheDocument();
  });

  it("sorts by a nutrient column when its header is clicked", async () => {
    const user = userEvent.setup();
    await renderPage();

    await user.click(screen.getByRole("button", { name: /sort by energy/i }));
    expect(rowDescriptions()).toEqual([
      "Apples, raw",
      "Mystery food",
      "Rice, white, cooked",
      "Chicken, roasted",
    ]);

    // Clicking again reverses the order.
    await user.click(screen.getByRole("button", { name: /sort by energy/i }));
    expect(rowDescriptions()).toEqual([
      "Chicken, roasted",
      "Rice, white, cooked",
      "Mystery food",
      "Apples, raw",
    ]);
  });

  it("sorts by Description when its header is clicked", async () => {
    const user = userEvent.setup();
    await renderPage();

    await user.click(screen.getByRole("button", { name: /sort by description/i }));
    expect(rowDescriptions()).toEqual([
      "Apples, raw",
      "Chicken, roasted",
      "Mystery food",
      "Rice, white, cooked",
    ]);
  });

  it("adds a food to today's log at the chosen quantity, scaled from per-100 g values", async () => {
    const user = userEvent.setup();
    await renderPage();

    const gramsInput = screen.getByLabelText("Grams of Rice, white, cooked to add");
    await user.clear(gramsInput);
    await user.type(gramsInput, "200");
    await user.click(
      screen.getByRole("button", { name: /add rice, white, cooked to today's food log/i })
    );

    await waitFor(() =>
      expect(mockAddFoodEntry).toHaveBeenCalledWith({
        userId: "test-user",
        name: "Rice, white, cooked",
        calories: 260,
        protein: 5.4,
        carbs: 56,
        fat: 0.6,
        date: todayLocal(),
        time: expect.stringMatching(/^\d{2}:\d{2}$/),
      })
    );
    expect(
      await screen.findByText(/Added Rice, white, cooked \(200 g, 260 kcal\) to today's food log\./)
    ).toBeInTheDocument();
  });

  it("asks the user to log in instead of adding when signed out", async () => {
    const user = userEvent.setup();
    mockAuthState.user = null;
    await renderPage();

    await user.click(
      screen.getByRole("button", { name: /add rice, white, cooked to today's food log/i })
    );
    expect(
      await screen.findByText("Please log in to add foods to your food log.")
    ).toBeInTheDocument();
    expect(mockAddFoodEntry).not.toHaveBeenCalled();
  });
});
