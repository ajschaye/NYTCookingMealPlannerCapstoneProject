import { describe, expect, it } from "vitest";
import { CUISINES, DIETS, FOODS, type Choices } from "@/demo/choices";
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

const BREAKS_FOOD: Record<string, string[]> = {
  nuts: NUTS,
  dairy: DAIRY,
  egg: EGG,
  gluten: GLUTEN,
  soy: SOY,
  sesame: ["sesame"],
  fish: FISH,
  shellfish: SHELLFISH,
  beef: ["beef"],
  pork: ["bacon"],
  chicken: ["chicken"],
  mushrooms: ["mushrooms"],
  spicy: ["chile"],
};

const byName = new Map(sampleMeals.map((meal) => [meal.mealName, meal]));
const hasNone = (meal: SampleMeal, foods: string[]) => !meal.ingredients.some((food) => foods.includes(food));
const suits = (diet: string) => (meal: SampleMeal) => hasNone(meal, BREAKS_DIET[diet]);
const obeysAll = ({ diets = [], avoidFoods = [] }: Partial<Choices>) => (meal: SampleMeal) =>
  hasNone(meal, [...diets.flatMap((diet) => BREAKS_DIET[diet]), ...avoidFoods.flatMap((food) => BREAKS_FOOD[food])]);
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

function plan(choices: Partial<Choices>, dinnerCount: number, seed = 0, avoidMeals?: string[]) {
  const { status, body } = planSampleDinners({ dinnerCount, ...choices, avoidMeals }, seeded(seed));
  return {
    status,
    message: body.message,
    meals: body.success ? body.meals.map(({ mealName }) => byName.get(mealName)!) : [],
  };
}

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

/** Every option on the page, each as the choices a visitor makes by ticking it alone. */
const OPTIONS: Partial<Choices>[] = [
  ...DIETS.map((diet) => ({ diets: [diet] })),
  ...FOODS.map((food) => ({ avoidFoods: [food] })),
  ...CUISINES.map((cuisine) => ({ cuisines: [cuisine] })),
  { maxMinutes: 30 },
];
const both = (a: Partial<Choices>, b: Partial<Choices>): Partial<Choices> => ({
  diets: [...(a.diets ?? []), ...(b.diets ?? [])],
  avoidFoods: [...(a.avoidFoods ?? []), ...(b.avoidFoods ?? [])],
  cuisines: [...(a.cuisines ?? []), ...(b.cuisines ?? [])],
  maxMinutes: a.maxMinutes ?? b.maxMinutes,
});

describe("the demo's hard rules", () => {
  it("cover every diet and food on the page, and each food rules out some meals but not all", () => {
    expect([...DIETS].sort()).toEqual(Object.keys(BREAKS_DIET).sort());
    expect([...FOODS].sort()).toEqual(Object.keys(BREAKS_FOOD).sort());
    for (const food of FOODS) {
      const left = sampleMeals.filter(obeysAll({ avoidFoods: [food] })).length;
      expect(left, food).toBeGreaterThan(0);
      expect(left, food).toBeLessThan(sampleMeals.length);
    }
  });

  it("hold for every choice and every pair, and nothing is dropped without a message", () => {
    const pairs = OPTIONS.flatMap((a, i) => OPTIONS.slice(i + 1).map((b) => both(a, b)));
    for (const choices of [...OPTIONS, ...pairs]) {
      const fits = sampleMeals.filter(obeysAll(choices));
      const inTime = choices.maxMinutes ? fits.filter(isQuick) : fits;
      for (const dinnerCount of [1, 7]) {
        for (const seed of SEEDS.slice(0, 5)) {
          const { status, message, meals } = plan(choices, dinnerCount, seed);
          const label = JSON.stringify({ dinnerCount, seed, ...choices });
          expect(status, label).toBe(fits.length ? 200 : 422);
          expect(meals.filter((meal) => !fits.includes(meal)).map((meal) => meal.mealName), label).toEqual([]);
          // A short plan holds every meal that fits, and a slow meal appears only once the quick ones run out.
          expect(new Set(meals).size, label).toBe(Math.min(dinnerCount, fits.length));
          expect(meals.filter((meal) => inTime.includes(meal)).length, label).toBe(Math.min(dinnerCount, inTime.length));
          expect(Boolean(message), label).toBe(inTime.length < dinnerCount);
        }
      }
    }
  });

  it("hold when a diet, a food, cuisines and a time limit are chosen together", () => {
    const choices: Partial<Choices> = {
      diets: ["vegetarian"],
      avoidFoods: ["nuts"],
      cuisines: ["Italian", "Mexican"],
      maxMinutes: 30,
    };
    for (const seed of SEEDS) {
      const { message, meals } = plan(choices, 7, seed);
      expect(message).toBeUndefined();
      expect(meals).toHaveLength(7);
      expect(meals.every((meal) => obeysAll(choices)(meal) && isQuick(meal))).toBe(true);
    }
  });

  it("put the wanted cuisine first, without a food to avoid", () => {
    const italian = sampleMeals.filter((meal) => meal.cuisine === "Italian" && hasNone(meal, NUTS));
    for (const seed of SEEDS) {
      const { meals } = plan({ avoidFoods: ["nuts"], cuisines: ["Italian"] }, 7, seed);
      expect(meals.every((meal) => hasNone(meal, NUTS))).toBe(true);
      const first = meals.slice(0, italian.length).map((meal) => meal.mealName);
      expect(first.sort()).toEqual(italian.map((meal) => meal.mealName).sort());
    }
  });
});

describe("when too few sample meals fit", () => {
  it("relaxes only the time limit, and says so", () => {
    for (const seed of SEEDS) {
      const { status, message, meals } = plan({ diets: ["vegan"], maxMinutes: 30 }, 5, seed);
      expect(status).toBe(200);
      expect(meals).toHaveLength(5);
      expect(meals.every(suits("vegan"))).toBe(true);
      expect(meals.filter(isQuick)).toHaveLength(sampleMeals.filter((m) => suits("vegan")(m) && isQuick(m)).length);
      expect(message).toMatch(/30 minutes.*longer/);
    }
  });

  it("returns the ones that fit a diet, and says so", () => {
    const vegan = sampleMeals.filter(suits("vegan"));
    const { status, message, meals } = plan({ diets: ["vegan"] }, 7);
    expect(status).toBe(200);
    expect(meals.map((meal) => meal.mealName).sort()).toEqual(vegan.map((meal) => meal.mealName).sort());
    expect(message).toContain(`Only ${vegan.length} sample meals fit`);
  });

  it("explains when none fits", () => {
    const { status, message } = plan({ diets: ["vegan"], avoidFoods: ["gluten", "spicy"] }, 1);
    expect(status).toBe(422);
    expect(message).toContain("No sample meal fits");
  });

  it("explains when a short plan has no other meal to swap in", () => {
    const shown = plan({ diets: ["vegan"] }, 7).meals.map((meal) => meal.mealName);
    const { status, message } = plan({ diets: ["vegan"] }, 1, 0, shown);
    expect(status).toBe(422);
    expect(message).toContain("No other sample meal fits");
  });
});

it("finds an eighth vegetarian meal when the seven on the page are avoided", () => {
  for (const seed of SEEDS) {
    const shown = plan({ diets: ["vegetarian"] }, 7, seed).meals.map((meal) => meal.mealName);
    const { meals } = plan({ diets: ["vegetarian"] }, 1, seed, shown.map((name) => name.toUpperCase()));
    expect(meals).toHaveLength(1);
    expect(suits("vegetarian")(meals[0])).toBe(true);
    expect(shown).not.toContain(meals[0].mealName);
  }
});
