import { z } from "zod";

const PREFERENCES_MAX = 2000;
export const MEAL_NAME_MAX = 200;
export const DINNERS_MAX = 7;

export const dinnerPlanRequestSchema = z.object({
  dinnerCount: z
    .number("Choose how many dinners to plan.")
    .int("Choose a whole number of dinners.")
    .min(1, "Choose at least 1 dinner.")
    .max(DINNERS_MAX, `Choose at most ${DINNERS_MAX} dinners.`),
  preferences: z
    .string()
    .max(
      PREFERENCES_MAX,
      `Keep preferences to ${PREFERENCES_MAX.toLocaleString("en-US")} characters or fewer.`,
    )
    .optional(),
  // Meals already on the page, so a regenerate does not repeat one.
  avoidMeals: z
    .array(
      z.string().max(MEAL_NAME_MAX, `Keep meal names to ${MEAL_NAME_MAX} characters or fewer.`),
    )
    .max(DINNERS_MAX, `List at most ${DINNERS_MAX} meals to avoid.`)
    .optional(),
});

export const mealSchema = z.object({
  mealName: z.string().min(1),
  mealLink: z.string().min(1),
  cuisine: z.string().min(1),
  cookTime: z.string().min(1),
  reason: z.string().min(1),
});

export type DinnerPlanRequest = z.infer<typeof dinnerPlanRequestSchema>;
export type Meal = z.infer<typeof mealSchema>;

export type DinnerPlanResponse = {
  success: true;
  meals: Meal[];
  /** Set when there is something to say about the plan, such as fewer meals than asked. */
  message?: string;
};

export type DinnerPlanFailure = { success: false; message: string };

export function invalidRequestMessage(error: z.ZodError): string {
  const { path, message } = error.issues[0];
  return `Invalid request${path.length ? ` (${path[0].toString()})` : ""}: ${message}`;
}

/** The same meal gives the same key, whatever its capitals and spacing. */
export function mealKey(mealName: string): string {
  return mealName.normalize("NFC").toLowerCase().replace(/\s+/g, "");
}

export function nytCookingSearchUrl(mealName: string): string {
  return `https://cooking.nytimes.com/search?q=${encodeURIComponent(mealName)}`;
}

export function formatCookTime(minutes: number): string {
  return `${minutes} minute${minutes === 1 ? "" : "s"}`;
}
