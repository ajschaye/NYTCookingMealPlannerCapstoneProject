import {
  formatCookTime,
  invalidRequestMessage,
  mealKey,
  nytCookingSearchUrl,
  type DinnerPlanFailure,
  type DinnerPlanResponse,
} from "@shared/schema";
import { demoPlanRequestSchema, type Choices } from "./choices";
import { sampleMeals, type SampleMeal } from "./meals";

export type DemoReply =
  | { status: 200; body: DinnerPlanResponse }
  | { status: 400 | 422; body: DinnerPlanFailure };

function obeysHardRules(meal: SampleMeal, { diets, avoidFoods }: Choices): boolean {
  return diets.every((diet) => meal.diets.includes(diet)) && !avoidFoods.some((food) => meal.tags.has(food));
}

/** The wanted cuisines first, then the cuisine used least so far, then at random. */
function pick(pool: SampleMeal[], count: number, { cuisines }: Choices, random: () => number): SampleMeal[] {
  const ranked = pool.map((meal) => ({
    meal,
    score: cuisines.includes(meal.cuisine) ? 1 : 0,
    order: random(),
  }));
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

/** Answers as `POST /api/plan-dinners` does, from the saved sample meals and the choices made. */
export function planSampleDinners(data: unknown, random: () => number = Math.random): DemoReply {
  const request = demoPlanRequestSchema.safeParse(data);
  if (!request.success) {
    return { status: 400, body: { success: false, message: invalidRequestMessage(request.error) } };
  }

  const { dinnerCount, avoidMeals = [], ...choices } = request.data;
  const { cuisines, maxMinutes = Infinity } = choices;
  const avoid = new Set(avoidMeals.map(mealKey));

  const allowed = sampleMeals.filter(
    (meal) => !avoid.has(mealKey(meal.mealName)) && obeysHardRules(meal, choices),
  );
  if (!allowed.length) {
    const message = avoid.size
      ? "No other sample meal fits these preferences. Try changing them."
      : "No sample meal fits these preferences. Try changing them.";
    return { status: 422, body: { success: false, message } };
  }

  const inTime = pick(allowed.filter((meal) => meal.minutes <= maxMinutes), dinnerCount, choices, random);
  const slower = allowed
    .filter((meal) => meal.minutes > maxMinutes)
    .sort(
      (a, b) =>
        Number(cuisines.includes(b.cuisine)) - Number(cuisines.includes(a.cuisine)) || a.minutes - b.minutes,
    )
    .slice(0, dinnerCount - inTime.length);
  const meals = [...inTime, ...slower];

  const notes: string[] = [];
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
