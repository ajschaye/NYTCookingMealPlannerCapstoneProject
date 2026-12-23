import { z } from "zod";
import { dinnerPlanRequestSchema } from "@shared/schema";
import { sampleMeals, type Cuisine, type Diet, type Tag } from "./meals";

export const DIET_LABELS = {
  vegetarian: "Vegetarian",
  vegan: "Vegan",
  pescatarian: "Pescatarian",
  "gluten-free": "Gluten-free",
  "dairy-free": "Dairy-free",
} satisfies Record<Diet, string>;

// Each key is a tag that a sample meal has, so an option that rules nothing out does not compile.
export const FOOD_LABELS = {
  nuts: "Nuts and peanuts",
  dairy: "Dairy",
  egg: "Eggs",
  gluten: "Gluten",
  soy: "Soy",
  sesame: "Sesame",
  fish: "Fish",
  shellfish: "Shellfish",
  beef: "Beef",
  pork: "Pork",
  chicken: "Chicken",
  mushrooms: "Mushrooms",
  spicy: "Spicy food",
} satisfies Partial<Record<Tag, string>>;

type Food = keyof typeof FOOD_LABELS;

export const DIETS = Object.keys(DIET_LABELS) as Diet[];
export const FOODS = Object.keys(FOOD_LABELS) as Food[];
export const CUISINES: Cuisine[] = [...new Set(sampleMeals.map((meal) => meal.cuisine))].sort();
export const QUICK_MINUTES = 30;

/** The real version's request, with choices in place of the preferences text. Strict, so no text is dropped unseen. */
export const demoPlanRequestSchema = z.strictObject({
  ...dinnerPlanRequestSchema.omit({ preferences: true }).shape,
  diets: z.array(z.enum(DIETS)).default([]),
  avoidFoods: z.array(z.enum(FOODS)).default([]),
  cuisines: z.array(z.enum(CUISINES)).default([]),
  maxMinutes: z.literal(QUICK_MINUTES).optional(),
});

export type DemoPlanRequest = z.infer<typeof demoPlanRequestSchema>;
export type Choices = Omit<DemoPlanRequest, "dinnerCount" | "avoidMeals">;
