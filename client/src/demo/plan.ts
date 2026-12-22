import {
  dinnerPlanRequestSchema,
  formatCookTime,
  invalidRequestMessage,
  mealKey,
  nytCookingSearchUrl,
  type DinnerPlanFailure,
  type DinnerPlanResponse,
} from "@shared/schema";
import { sampleMeals, tagsOf, type SampleMeal } from "./meals";
import { describeReading, readPreferences, type Preferences } from "./preferences";

export type DemoReply =
  | { status: 200; body: DinnerPlanResponse }
  | { status: 400 | 422; body: DinnerPlanFailure };

function obeysHardRules(meal: SampleMeal, { diets, exclude }: Preferences): boolean {
  const tags = tagsOf(meal.ingredients).add(meal.cuisine);
  return diets.every((diet) => meal.diets.includes(diet)) && ![...exclude].some((tag) => tags.has(tag));
}

/** Best matches first, then the cuisine used least so far, then at random. */
function pick(pool: SampleMeal[], count: number, { like }: Preferences, random: () => number): SampleMeal[] {
  const ranked = pool.map((meal) => {
    const tags = tagsOf(meal.ingredients).add(meal.cuisine);
    return { meal, score: [...like].filter((tag) => tags.has(tag)).length, order: random() };
  });
  const uses = new Map<string, number>();
  const used = (cuisine: string) => uses.get(cuisine) ?? 0;
  const picked: SampleMeal[] = [];

  while (picked.length < count && ranked.length) {
    ranked.sort(
      (a, b) => b.score - a.score || used(a.meal.cuisine) - used(b.meal.cuisine) || a.order - b.order,
    );
    const { meal } = ranked.shift()!;
    uses.set(meal.cuisine, used(meal.cuisine) + 1);
    picked.push(meal);
  }
  return picked;
}

/** Answers the same request as `POST /api/plan-dinners`, from the saved sample meals. */
export function planSampleDinners(data: unknown, random: () => number = Math.random): DemoReply {
  const request = dinnerPlanRequestSchema.safeParse(data);
  if (!request.success) {
    return { status: 400, body: { success: false, message: invalidRequestMessage(request.error) } };
  }

  const { dinnerCount, preferences: text = "", avoidMeals = [] } = request.data;
  const preferences = readPreferences(text);
  const reading = describeReading(preferences);
  const { maxMinutes = Infinity } = preferences;
  const avoid = new Set(avoidMeals.map(mealKey));

  const allowed = sampleMeals.filter(
    (meal) => !avoid.has(mealKey(meal.mealName)) && obeysHardRules(meal, preferences),
  );
  if (!allowed.length) {
    const message = avoid.size
      ? "No other sample meal fits these preferences. Try changing them."
      : "No sample meal fits these preferences. Try changing them.";
    return { status: 422, body: { success: false, message: [message, ...reading].join(" ") } };
  }

  const inTime = pick(allowed.filter((meal) => meal.minutes <= maxMinutes), dinnerCount, preferences, random);
  const slower = allowed
    .filter((meal) => meal.minutes > maxMinutes)
    .sort((a, b) => a.minutes - b.minutes)
    .slice(0, dinnerCount - inTime.length);
  const meals = [...inTime, ...slower];

  const notes = [...reading];
  if (meals.length < dinnerCount) {
    notes.push(`Only ${meals.length} sample meal${meals.length === 1 ? " fits" : "s fit"} these preferences.`);
  }
  if (slower.length) {
    notes.push(
      `Too few sample meals fit in ${formatCookTime(maxMinutes)}, so ${slower.length} of these take${slower.length === 1 ? "s" : ""} longer.`,
    );
  }

  return {
    status: 200,
    body: {
      success: true,
      meals: meals.map(({ mealName, cuisine, minutes, reason }) => ({
        mealName,
        mealLink: nytCookingSearchUrl(mealName),
        cuisine,
        cookTime: formatCookTime(minutes),
        reason,
      })),
      ...(notes.length ? { message: notes.join(" ") } : {}),
    },
  };
}
