import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { sampleMeals, type SampleMeal } from "@/demo/meals";
import { planSampleDinners } from "@/demo/plan";

// Written by hand, not read from the demo's own tables, so a wrong group or diet there fails here.
const MEAT = ["bacon", "beef", "chicken", "lamb"];
const FISH = ["cod", "salmon", "fish sauce"];
const SHELLFISH = ["shrimp"];
const DAIRY = ["butter", "cheese", "cream", "milk", "yogurt"];
const EGG = ["egg", "mayonnaise"];
const NUTS = ["peanuts", "pine nuts"];
const SOY = ["miso", "soy sauce", "tofu"];
const GLUTEN = ["bread", "flour", "flour tortillas", "miso", "pasta", "soy sauce"];
const NONE_OF_THESE = [
  "avocado", "basil", "bean sprouts", "bell pepper", "black beans", "broccoli", "butternut squash", "cabbage", "carrot",
  "chickpeas", "chile", "cilantro", "coconut", "corn tortillas", "cucumber", "eggplant", "garlic", "ginger", "lemon",
  "lettuce", "lime", "mushrooms", "olive oil", "olives", "onion", "parsley", "pear", "peas", "pickles", "rice",
  "rice noodles", "sesame", "spinach", "tofu", "tomato", "wine",
];

const BREAKS_DIET: Record<string, string[]> = {
  vegetarian: [...MEAT, ...FISH, ...SHELLFISH],
  vegan: [...MEAT, ...FISH, ...SHELLFISH, ...DAIRY, ...EGG],
  pescatarian: MEAT,
  "gluten-free": GLUTEN,
  "dairy-free": DAIRY,
};

const byName = new Map(sampleMeals.map((meal) => [meal.mealName, meal]));
const hasNone = (meal: SampleMeal, foods: string[]) => !meal.ingredients.some((food) => foods.includes(food));
const has = (meal: SampleMeal, ...foods: string[]) => !hasNone(meal, foods);
const suits = (diet: string) => (meal: SampleMeal) => hasNone(meal, BREAKS_DIET[diet]);
const isQuick = (meal: SampleMeal) => meal.minutes <= 30;

/** A repeatable random source (mulberry32). */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}
const SEEDS = Array.from({ length: 40 }, (_, seed) => seed);

function plan(preferences: string, dinnerCount: number, seed = 0, avoidMeals?: string[]) {
  const { status, body } = planSampleDinners({ dinnerCount, preferences, avoidMeals }, seeded(seed));
  return {
    status,
    message: body.message,
    meals: body.success ? body.meals.map(({ mealName }) => byName.get(mealName)!) : [],
  };
}

const pageExample = () => {
  const page = readFileSync("client/src/pages/dinner-planner.tsx", "utf8").replace(/\s+/g, " ");
  return /Examples: "([^"]+)"/.exec(page)![1];
};

describe("the sample meals", () => {
  it("are about 25, all different, with enough vegetarian and quick ones", () => {
    expect(sampleMeals.length).toBeGreaterThanOrEqual(20);
    expect(byName.size).toBe(sampleMeals.length);
    expect(sampleMeals.filter(suits("vegetarian")).length).toBeGreaterThanOrEqual(8);
    expect(sampleMeals.filter(isQuick).length).toBeGreaterThanOrEqual(8);
  });

  it("never carry a diet that their ingredients break", () => {
    const known = [...BREAKS_DIET.vegan, ...GLUTEN, ...NUTS, ...NONE_OF_THESE];
    for (const meal of sampleMeals) {
      // A new ingredient must be sorted into the lists above first.
      expect(meal.ingredients.filter((food) => !known.includes(food)), meal.mealName).toEqual([]);
      for (const diet of meal.diets) expect(suits(diet)(meal), `${meal.mealName}: ${diet}`).toBe(true);
    }
  });
});

describe("the demo's hard rules", () => {
  it.each<[string, number, (meal: SampleMeal) => boolean]>([
    ["vegetarian", 7, suits("vegetarian")],
    ["no nuts, fish or dairy", 7, (meal) => hasNone(meal, [...NUTS, ...FISH, ...DAIRY])],
    ["allergic to shellfish and dairy", 7, (meal) => hasNone(meal, [...SHELLFISH, ...DAIRY])],
    ["nut-free", 7, (meal) => hasNone(meal, NUTS)],
    ["no fish or Thai", 7, (meal) => hasNone(meal, FISH) && meal.cuisine !== "Thai"],
    ["quick", 7, isQuick],
    [pageExample(), 7, (meal) => suits("vegetarian")(meal) && hasNone(meal, NUTS) && isQuick(meal)],
  ])("hold for %j", (preferences, count, obeys) => {
    for (const seed of SEEDS) {
      const { status, message, meals } = plan(preferences, count, seed);
      expect(status).toBe(200);
      expect(message).toMatch(/^Read as: [^.]+\.$/);
      expect(meals).toHaveLength(count);
      expect(meals.filter((meal) => !obeys(meal)).map((meal) => meal.mealName)).toEqual([]);
    }
  });

  // Allergy and dislike wordings that share no single phrase. Each asks for a full plan, so an empty one cannot pass.
  it.each<[string, string[]]>([
    ["Allergy: nuts", NUTS],
    ["Allergic: nuts, dairy", [...NUTS, ...DAIRY]],
    ["Allergens: peanuts", NUTS],
    ["Dietary restrictions: nuts", NUTS],
    ["allergy - nuts", NUTS],
    ["nuts", NUTS],
    ["nuts are off limits", NUTS],
    ["shouldn't have dairy", DAIRY],
    ["cannot contain nuts", NUTS],
    ["zero nuts", NUTS],
    ["anaphylactic to shellfish", SHELLFISH],
    ["I get sick from dairy", DAIRY],
    ["can't do nuts", NUTS],
    ["nuts make me ill", NUTS],
    ["nut-free please", NUTS],
    ["problems with dairy", DAIRY],
    ["want nuts gone", NUTS],
    ["want nut, egg and dairy free dinners", [...NUTS, ...EGG, ...DAIRY]],
    ["love cheese, nuts not allowed", NUTS],
    ["I love peanuts but I'm allergic", NUTS],
    ["I love cheese but can't eat it", ["cheese"]],
    ["don't particularly love nuts", NUTS],
    ["avoid nuts like cashews or peanuts", NUTS],
    ["Allergy: shrimp", ["shrimp"]],
    ["allergic to walnuts", NUTS],
    ["no mushrooms", ["mushrooms"]],
    ["want nuts left out", NUTS],
    ["prefer nuts excluded", NUTS],
    ["I'd like the eggs taken out", EGG],
    ["want dairy kept out", DAIRY],
    ["fish is not for me", FISH],
    ["cheese doesn't agree with me", ["cheese"]],
    ["shrimp is a no-go", ["shrimp"]],
    ["allergic to soybeans", SOY],
    ["allergic to buttermilk", DAIRY],
    ["allergic to treenuts", NUTS],
    ["allergic to pinenuts", NUTS],
    ["allergic to groundnuts", NUTS],
    ["allergic to shell fish", SHELLFISH],
    ["want nut-free, dairy", [...NUTS, ...DAIRY]],
    ["want nut free, eggs", [...NUTS, ...EGG]],
    ["mushroom-free please", ["mushrooms"]],
    ["free from mushrooms", ["mushrooms"]],
    ["no kiwi, leeks or shrimp", ["shrimp"]],
    ["I don't eat pork, venison or salmon", ["bacon", "salmon"]],
    ["no bell peppers, leeks or mushrooms", ["bell pepper", "mushrooms"]],
  ])("leave out what %j rules out", (preferences, foods) => {
    for (const seed of SEEDS) {
      const { meals } = plan(preferences, 7, seed);
      expect(meals).toHaveLength(7);
      expect(meals.filter((meal) => !hasNone(meal, foods)).map((meal) => meal.mealName)).toEqual([]);
    }
  });

  // One dinner, so the food must be ranked first: most seven-dinner plans hold it by chance.
  it.each<[string, (meal: SampleMeal) => boolean]>([
    ["quick pasta", (meal) => has(meal, "pasta") && isQuick(meal)],
    ["pasta with shrimp", (meal) => has(meal, "pasta") && has(meal, "shrimp")],
    ["Likes: Thai, shrimp", (meal) => meal.cuisine === "Thai" && has(meal, "shrimp")],
    ["I'll have fish tacos", (meal) => has(meal, ...FISH)],
    ["cheese", (meal) => has(meal, "cheese")],
    ["love fish tacos", (meal) => has(meal, ...FISH)],
    ["more shrimp", (meal) => has(meal, "shrimp")],
    ["I like peanut noodles, no dairy", (meal) => has(meal, "peanuts") && hasNone(meal, DAIRY)],
    ["love fish, dairy free", (meal) => has(meal, ...FISH) && hasNone(meal, DAIRY)],
    ["Allergies: none, love fish", (meal) => has(meal, ...FISH)],
    ["quick pasta, nut-free", (meal) => has(meal, "pasta") && isQuick(meal) && hasNone(meal, NUTS)],
    ["feel free to add fish", (meal) => has(meal, ...FISH)],
    ["pasta, dairy-free", (meal) => has(meal, "pasta") && hasNone(meal, DAIRY)],
    ["chicken, gluten free", (meal) => has(meal, "chicken") && hasNone(meal, GLUTEN)],
    ["no nuts, Italian", (meal) => meal.cuisine === "Italian" && hasNone(meal, NUTS)],
    ["no nuts, Italian or Mexican", (meal) => ["Italian", "Mexican"].includes(meal.cuisine) && hasNone(meal, NUTS)],
    [pageExample(), (meal) => ["Italian", "Mexican"].includes(meal.cuisine)],
  ])("offer first what %j asks for", (preferences, suitsWish) => {
    for (const seed of SEEDS) {
      const { meals } = plan(preferences, 1, seed);
      expect(meals).toHaveLength(1);
      expect(suitsWish(meals[0]), meals[0].mealName).toBe(true);
    }
  });

  it("keep a wish that follows an exclusion", () => {
    const italian = sampleMeals.filter((meal) => meal.cuisine === "Italian" && hasNone(meal, NUTS));
    for (const seed of SEEDS) {
      const { meals } = plan("no nuts, love Italian", 7, seed);
      expect(meals.every((meal) => hasNone(meal, NUTS))).toBe(true);
      const first = meals.slice(0, italian.length).map((meal) => meal.mealName);
      expect(first.sort()).toEqual(italian.map((meal) => meal.mealName).sort());
    }
  });

  it.each([
    ["no nuts", ["coconut", "butternut squash"]],
    ["no egg", ["eggplant"]],
  ])("do not misread %j as ruling out %j", (preferences, foods) => {
    const offered = SEEDS.flatMap((seed) => plan(preferences, 7, seed).meals);
    for (const food of foods) {
      expect(offered.some((meal) => (meal.ingredients as string[]).includes(food)), food).toBe(true);
    }
  });
});

describe("the demo's message", () => {
  const NOT_RECOGNIZED = "This demo didn't recognize part of your allergy or restriction.";

  it.each([
    ["vegetarian, no nuts, quick", "Read as: vegetarian, no nuts, 30 minutes or less."],
    // No sample meal is quick, gluten-free and has chicken, so only the reading can show that chicken is not ruled out.
    ["quick chicken, gluten free", "Read as: no gluten, 30 minutes or less."],
    ["gluten-free pasta", "Read as: no gluten."],
    ["halal", "This demo can't check: halal."],
    ["kosher, no nuts", "Read as: no nuts. This demo can't check: kosher."],
    ["low carb", "This demo can't check: low-carb."],
    ["allergic to legumes", NOT_RECOGNIZED],
    ["kiwi-free", NOT_RECOGNIZED],
    ["I have allergies", NOT_RECOGNIZED],
    ["allergic to nuts and legumes", `Read as: no nuts. ${NOT_RECOGNIZED}`],
    ["no kiwi, leeks or shrimp", `Read as: no shrimp. ${NOT_RECOGNIZED}`],
    ["milk, nuts are not for me", `Read as: no nuts. ${NOT_RECOGNIZED}`],
    ["quick pasta, nuts are not for me", "Read as: no nuts, 30 minutes or less."],
    ["no chicken or Mexican food", "Read as: no chicken, no Mexican."],
    ["no fish or Thai", "Read as: no fish, no Thai."],
    ["no nuts, Italian", "Read as: no nuts."],
    ["no more than 30 minutes", "Read as: 30 minutes or less."],
    ["1 hour and 15 minutes", "Read as: 75 minutes or less."],
    ["no allergies", undefined],
    ["love Italian", undefined],
    ["", undefined],
  ])("for %j is %j", (preferences, message) => {
    expect(plan(preferences, 3).message).toBe(message);
  });

  it("names the rules when no meal fits", () => {
    expect(plan("vegan, no beans, rice or pasta", 1).message).toContain("Read as: vegan, no beans, no rice, no pasta.");
  });

  it("says so when no meal fits and part of a restriction was not recognized", () => {
    const { status, message } = plan("vegan, no beans, rice, pasta or legumes", 1);
    expect(status).toBe(422);
    expect(message).toContain(NOT_RECOGNIZED);
  });

  it("does not take a diet it cannot check as a wish for carbs", () => {
    const first = (preferences: string) => SEEDS.map((seed) => plan(preferences, 1, seed).meals[0].mealName);
    expect(first("low carb")).toEqual(first(""));
  });
});

describe("the longest preferences the form allows", () => {
  it.each([
    ["foods it knows", "nuts, ", " free"],
    ["foods of two words", "soy bean, ", " free"],
    ["foods it does not know", "kiwi, ", " free"],
    ["both kinds", "nut, kiwi, ", " free"],
    ["a list that never ends", "nuts and kiwi or ", ""],
    ["empty sentences", ".", ""],
    ["emoji", "\u{1F95C}", ""],
  ])("are read within two seconds: %s", (_, item, end) => {
    const preferences = item.repeat(2000).slice(0, 2000 - end.length) + end;
    // The page would freeze. Vitest cannot stop a stuck pattern, but this timeout can.
    const { status } = runInNewContext("run()", { run: () => plan(preferences, 7) }, { timeout: 2000 });
    expect([200, 422]).toContain(status);
  });
});

describe("when too few sample meals fit", () => {
  it("relaxes only the time limit, and says so", () => {
    for (const seed of SEEDS) {
      const { status, message, meals } = plan("vegan, quick", 5, seed);
      expect(status).toBe(200);
      expect(meals).toHaveLength(5);
      expect(meals.every(suits("vegan"))).toBe(true);
      expect(meals.filter(isQuick)).toHaveLength(sampleMeals.filter((m) => suits("vegan")(m) && isQuick(m)).length);
      expect(message).toMatch(/30 minutes.*longer/);
    }
  });

  it("returns the ones that fit a diet, and says so", () => {
    const vegan = sampleMeals.filter(suits("vegan"));
    const { status, message, meals } = plan("vegan", 7);
    expect(status).toBe(200);
    expect(meals.map((meal) => meal.mealName).sort()).toEqual(vegan.map((meal) => meal.mealName).sort());
    expect(message).toContain(`Only ${vegan.length} sample meals fit`);
  });

  it("explains when none fits", () => {
    const { status, message } = plan("vegan, no beans, rice or pasta", 1);
    expect(status).toBe(422);
    expect(message).toContain("No sample meal fits");
  });
});

it("finds an eighth vegetarian meal when the seven on the page are avoided", () => {
  for (const seed of SEEDS) {
    const shown = plan("vegetarian", 7, seed).meals.map((meal) => meal.mealName);
    const { meals } = plan("vegetarian", 1, seed, shown.map((name) => name.toUpperCase()));
    expect(meals).toHaveLength(1);
    expect(suits("vegetarian")(meals[0])).toBe(true);
    expect(shown).not.toContain(meals[0].mealName);
  }
});
