import { readFileSync } from "node:fs";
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
