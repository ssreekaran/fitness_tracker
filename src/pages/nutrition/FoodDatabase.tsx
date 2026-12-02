import React, { useEffect, useMemo, useState } from "react";
import { collection, getDocs, query } from "firebase/firestore";
import { db } from "../../firebase";
import "./FoodDatabase.css";
import { FaSearch, FaInfoCircle, FaSort, FaSortUp, FaSortDown } from "react-icons/fa";
import { useAuth } from "../../components/Navbar/hooks/useAuth";
import { addFoodEntry } from "../../services/foodService";
import {
  buildFoodLogEntry,
  deriveCategories,
  getNutrientValue,
  sortFoods,
  DatabaseFood,
  DatabaseNutrient,
  SortDirection,
} from "../../utils/foodDatabase";

// Re-exported so existing imports of these shapes keep working.
export type Food = DatabaseFood;
export type Nutrient = DatabaseNutrient;

const DEFAULT_GRAMS = 100;

const FoodDatabase: React.FC = () => {
  const { user } = useAuth();
  const [foods, setFoods] = useState<Food[]>([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [sortKey, setSortKey] = useState("FoodID");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [nutrientList, setNutrientList] = useState<Nutrient[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 100;
  // Grams to log per food, keyed by FoodID; unset means DEFAULT_GRAMS.
  const [grams, setGrams] = useState<{ [foodId: string]: number }>({});
  const [addingFoodId, setAddingFoodId] = useState<string | null>(null);
  const [logSuccess, setLogSuccess] = useState("");
  const [logError, setLogError] = useState("");

  const collectNutrients = (foodsArr: Food[]) => {
    const nutrientMap: { [nutrientID: string]: Nutrient } = {};
    foodsArr.forEach((food) => {
      (food.Nutrients || []).forEach((nut) => {
        if (nut.NutrientID && !nutrientMap[nut.NutrientID]) {
          nutrientMap[nut.NutrientID] = nut;
        }
      });
    });
    return Object.values(nutrientMap).slice(0, 10);
  };

  useEffect(() => {
    async function fetchFoods() {
      // The Canadian Nutrient File rarely changes, so cache it in
      // sessionStorage: the first visit fetches ~5,700 foods from
      // Firestore (several seconds), later visits render instantly.
      try {
        const cached = sessionStorage.getItem("fitness-tracker-foods-v1");
        if (cached) {
          const foodsArr: Food[] = JSON.parse(cached);
          setFoods(foodsArr);
          setNutrientList(collectNutrients(foodsArr));
          setLoading(false);
          return;
        }
      } catch {
        // Corrupt / oversized cache — fall through to a fresh fetch.
      }
      setLoading(true);
      setLoadError("");
      try {
        const foodsRef = collection(db, "foods");
        const q = query(foodsRef);
        const snapshot = await getDocs(q);
        const foodsArr: Food[] = snapshot.docs.map((doc) => doc.data() as Food);
        setFoods(foodsArr);
        setNutrientList(collectNutrients(foodsArr));
        try {
          sessionStorage.setItem(
            "fitness-tracker-foods-v1",
            JSON.stringify(foodsArr)
          );
        } catch {
          // Storage full / unavailable — the table still works, it just
          // fetches again next visit.
        }
      } catch (error) {
        console.error("Error loading food database:", error);
        setLoadError(
          "The food database could not be loaded. Please check your connection and try again."
        );
      } finally {
        setLoading(false);
      }
    }
    fetchFoods();
  }, []);

  // Categories present in the loaded data, with food counts.
  const categories = useMemo(() => deriveCategories(foods), [foods]);

  const filteredFoods = foods.filter((f) => {
    const descMatch = f.FoodDescription?.toLowerCase().includes(
      search.toLowerCase()
    );
    const codeMatch =
      search === ""
        ? true
        : !Number.isNaN(Number(search)) && Number(f.FoodID) === Number(search);
    if (!(descMatch || codeMatch)) {
      return false;
    }
    if (category === "All") {
      return true;
    }
    return (
      (f.FoodGroupName?.trim() || "Other") === category
    );
  });

  // Reset to page 1 when search or category changes
  useEffect(() => {
    setCurrentPage(1);
  }, [search, category]);

  // Sort the filtered results (default: Food Code, ascending).
  const sortedFoods = useMemo(
    () => sortFoods(filteredFoods, sortKey, sortDirection),
    [filteredFoods, sortKey, sortDirection]
  );

  const handleSort = (key: string) => {
    if (key === sortKey) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDirection("asc");
    }
  };

  const sortIcon = (key: string) => {
    if (key !== sortKey) {
      return <FaSort className="sort-icon sort-icon-inactive" aria-hidden />;
    }
    return sortDirection === "asc" ? (
      <FaSortUp className="sort-icon" aria-hidden />
    ) : (
      <FaSortDown className="sort-icon" aria-hidden />
    );
  };

  const ariaSort = (
    key: string
  ): "ascending" | "descending" | "none" => {
    if (key !== sortKey) {
      return "none";
    }
    return sortDirection === "asc" ? "ascending" : "descending";
  };

  const sortButtonProps = (key: string, label: string) => ({
    type: "button" as const,
    className: "sort-header-btn",
    onClick: () => handleSort(key),
    "aria-label": `Sort by ${label} ${
      sortKey === key
        ? sortDirection === "asc"
          ? "descending"
          : "ascending"
        : "ascending"
    }`,
    title: `Sort by ${label}`,
  });

  // Calculate pagination
  const totalPages = Math.ceil(sortedFoods.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const paginatedFoods = sortedFoods.slice(startIndex, endIndex);

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const getPageNumbers = () => {
    const pages: (number | string)[] = [];
    const maxVisiblePages = 7;

    if (totalPages <= maxVisiblePages) {
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
    } else {
      if (currentPage <= 4) {
        for (let i = 1; i <= 5; i++) {
          pages.push(i);
        }
        pages.push("...");
        pages.push(totalPages);
      } else if (currentPage >= totalPages - 3) {
        pages.push(1);
        pages.push("...");
        for (let i = totalPages - 4; i <= totalPages; i++) {
          pages.push(i);
        }
      } else {
        pages.push(1);
        pages.push("...");
        for (let i = currentPage - 1; i <= currentPage + 1; i++) {
          pages.push(i);
        }
        pages.push("...");
        pages.push(totalPages);
      }
    }
    return pages;
  };

  const handleAddToLog = async (foodItem: Food) => {
    setLogSuccess("");
    setLogError("");
    if (!user) {
      setLogError("Please log in to add foods to your food log.");
      return;
    }
    const gramsToLog = grams[foodItem.FoodID] ?? DEFAULT_GRAMS;
    if (!gramsToLog || gramsToLog <= 0) {
      setLogError("Enter a quantity greater than 0 g to add this food.");
      return;
    }
    const now = new Date();
    const date = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, "0"),
      String(now.getDate()).padStart(2, "0"),
    ].join("-");
    const time = `${String(now.getHours()).padStart(2, "0")}:${String(
      now.getMinutes()
    ).padStart(2, "0")}`;
    setAddingFoodId(foodItem.FoodID);
    try {
      const entry = buildFoodLogEntry(
        foodItem,
        gramsToLog,
        user.uid,
        date,
        time
      );
      await addFoodEntry(entry);
      setLogSuccess(
        `Added ${foodItem.FoodDescription} (${gramsToLog} g, ${entry.calories} kcal) to today's food log.`
      );
      window.setTimeout(() => setLogSuccess(""), 5000);
    } catch (error) {
      console.error("Error adding food to log:", error);
      setLogError(
        `Could not add ${foodItem.FoodDescription} to your food log. Please try again.`
      );
    } finally {
      setAddingFoodId(null);
    }
  };

  return (
    <div className="page-container">
      {/* Hero Section */}
      <section className="food-db-hero">
        <div className="food-db-hero-content">
          <h1>Food Database</h1>
          <p>
            Search and explore nutritional information for thousands of foods
            from the Canadian Nutrient File.
          </p>
          <div className="food-search-container">
            <div className="search-icon">
              <FaSearch />
            </div>
            <input
              type="text"
              placeholder="Search food name or code..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="food-search-input"
              aria-label="Search food name or code"
            />
          </div>
        </div>
      </section>

      <div className="food-db-container">
        {loading ? (
          <div className="loading-state">
            Loading food database… this can take a few seconds on your first
            visit; later visits load instantly from a cache on your device.
          </div>
        ) : loadError ? (
          <div className="loading-state" role="alert">
            <p>{loadError}</p>
            <button
              className="pagination-btn"
              type="button"
              onClick={() => window.location.reload()}
            >
              Try again
            </button>
          </div>
        ) : (
          <div className="table-responsive">
            <p className="food-db-units">
              Values are per 100&nbsp;g of food. Units are shown in each
              column header; &ldquo;—&rdquo; means no value is listed for that
              food.
            </p>

            <div className="food-db-toolbar">
              <label className="food-db-filter-label" htmlFor="food-category">
                Category
              </label>
              <select
                id="food-category"
                className="food-db-filter-select"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="All">
                  All categories ({foods.length})
                </option>
                {categories.map((cat) => (
                  <option key={cat.name} value={cat.name}>
                    {cat.name} ({cat.count})
                  </option>
                ))}
              </select>
              <span className="food-db-filter-hint">
                Combine with search — the table shows foods matching both.
              </span>
            </div>

            {logSuccess && (
              <div className="food-db-alert food-db-alert-success" role="status">
                {logSuccess}{" "}
                <a href="/calorie-tracker">View your food log</a>
              </div>
            )}
            {logError && (
              <div className="food-db-alert food-db-alert-error" role="alert">
                {logError}
              </div>
            )}

            <div className="food-db-table-wrapper">
              <table className="food-db-table">
                <colgroup>
                  <col style={{ width: "70px" }} />
                  <col style={{ minWidth: "180px" }} />
                  {nutrientList.map((_, index) => (
                    <col key={`col-${index}`} style={{ minWidth: "72px" }} />
                  ))}
                  <col style={{ minWidth: "150px" }} />
                </colgroup>
                <thead>
                  <tr>
                    <th aria-sort={ariaSort("FoodID")}>
                      <button {...sortButtonProps("FoodID", "Food Code")}>
                        Food Code {sortIcon("FoodID")}
                      </button>
                    </th>
                    <th aria-sort={ariaSort("FoodDescription")}>
                      <button
                        {...sortButtonProps("FoodDescription", "Description")}
                      >
                        Description {sortIcon("FoodDescription")}
                      </button>
                    </th>
                    {nutrientList.map((nutrient) => (
                      <th
                        key={nutrient.NutrientID}
                        className="sticky-header"
                        aria-sort={ariaSort(nutrient.NutrientID)}
                      >
                        <button
                          {...sortButtonProps(
                            nutrient.NutrientID,
                            nutrient.NutrientSymbol || nutrient.NutrientName
                          )}
                        >
                          {nutrient.NutrientSymbol || nutrient.NutrientName}
                          {nutrient.Unit ? (
                            <span className="nutrient-unit">
                              {" "}
                              ({nutrient.Unit})
                            </span>
                          ) : null}{" "}
                          {sortIcon(nutrient.NutrientID)}
                        </button>
                      </th>
                    ))}
                    <th>Add to log</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedFoods.map((foodItem) => (
                    <tr key={foodItem.FoodID}>
                      <td>{foodItem.FoodID}</td>
                      <td>{foodItem.FoodDescription}</td>
                      {nutrientList.map((nutrient) => {
                        const value = getNutrientValue(
                          foodItem,
                          nutrient.NutrientID
                        );
                        return (
                          <td key={nutrient.NutrientID}>
                            {value !== null ? value : "—"}
                          </td>
                        );
                      })}
                      <td>
                        <div className="food-db-add">
                          <label
                            className="food-db-add-label"
                            htmlFor={`grams-${foodItem.FoodID}`}
                          >
                            g
                          </label>
                          <input
                            id={`grams-${foodItem.FoodID}`}
                            type="number"
                            className="food-db-add-grams"
                            min={1}
                            step={1}
                            value={grams[foodItem.FoodID] ?? DEFAULT_GRAMS}
                            onChange={(e) =>
                              setGrams((prev) => ({
                                ...prev,
                                [foodItem.FoodID]:
                                  e.target.value === ""
                                    ? NaN
                                    : Number(e.target.value),
                              }))
                            }
                            aria-label={`Grams of ${foodItem.FoodDescription} to add`}
                          />
                          <button
                            type="button"
                            className="food-db-add-btn"
                            disabled={addingFoodId === foodItem.FoodID}
                            aria-label={`Add ${foodItem.FoodDescription} to today's food log`}
                            title={
                              user
                                ? `Add ${foodItem.FoodDescription} to today's food log`
                                : "Log in to add foods to your food log"
                            }
                            onClick={() => handleAddToLog(foodItem)}
                          >
                            {addingFoodId === foodItem.FoodID
                              ? "Adding…"
                              : "Add"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="pagination-info">
              <span>
                Showing {sortedFoods.length === 0 ? 0 : startIndex + 1}-
                {Math.min(endIndex, sortedFoods.length)} of{" "}
                {sortedFoods.length} foods
              </span>
            </div>

            {totalPages > 1 && (
              <div className="pagination-controls">
                <button
                  onClick={() => handlePageChange(currentPage - 1)}
                  disabled={currentPage === 1}
                  className="pagination-btn"
                >
                  Previous
                </button>

                <div className="pagination-numbers">
                  {getPageNumbers().map((page, index) =>
                    typeof page === "number" ? (
                      <button
                        key={index}
                        onClick={() => handlePageChange(page)}
                        className={`pagination-number ${
                          currentPage === page ? "active" : ""
                        }`}
                      >
                        {page}
                      </button>
                    ) : (
                      <span key={index} className="pagination-ellipsis">
                        {page}
                      </span>
                    )
                  )}
                </div>

                <button
                  onClick={() => handlePageChange(currentPage + 1)}
                  disabled={currentPage === totalPages}
                  className="pagination-btn"
                >
                  Next
                </button>
              </div>
            )}

            <div className="data-source">
              <FaInfoCircle className="info-icon" />
              <span>
                Showing 10 nutrients for performance. Data: Canadian Nutrient
                File, Health Canada.
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default FoodDatabase;
