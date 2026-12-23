import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { planSampleDinners } from "@/demo/plan";
import { nytCookingSearchUrl } from "@shared/schema";
import { startApi, type Api, type Reply } from "./support/api";

let api: Api;
beforeAll(async () => {
  api = await startApi();
});
afterAll(() => api.close());
beforeEach(() => api.useFake());

it("links a meal to an NYT Cooking search for its whole name", () => {
  expect(nytCookingSearchUrl("Crème Fraîche Mac & Cheese")).toBe(
    "https://cooking.nytimes.com/search?q=Cr%C3%A8me%20Fra%C3%AEche%20Mac%20%26%20Cheese",
  );
});

// One page calls both, so both must keep the same contract.
describe.each<[string, (data: unknown) => Reply | Promise<Reply>]>([
  ["the server", (data) => api.plan(data)],
  ["the demo", (data) => planSampleDinners(data)],
])("the contract of %s", (_name, plan) => {
  it.each([1, 7])("plans exactly %i, with every field filled", async (dinnerCount) => {
    const { status, body } = await plan({ dinnerCount });

    expect(status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.meals).toHaveLength(dinnerCount);
    for (const meal of body.meals) {
      for (const field of ["mealName", "mealLink", "cuisine", "cookTime", "reason"]) {
        expect(meal[field], field).toEqual(expect.stringMatching(/\S/));
      }
    }
  });

  it.each([
    ["no dinners", { dinnerCount: 0 }, "dinnerCount"],
    ["8 dinners", { dinnerCount: 8 }, "dinnerCount"],
    ["2.5 dinners", { dinnerCount: 2.5 }, "dinnerCount"],
    ["8 meals to avoid", { dinnerCount: 1, avoidMeals: Array(8).fill("Stew") }, "avoidMeals"],
    ["a meal name of 201 characters", { dinnerCount: 1, avoidMeals: ["a".repeat(201)] }, "avoidMeals"],
  ])("rejects %s and names the field", async (_case, request, field) => {
    const { status, body } = await plan(request);

    expect(status).toBe(400);
    expect(body).toEqual({ success: false, message: expect.stringContaining(field) });
  });
});

// Only the server takes text. The demo takes choices, and refuses text rather than ignore it.
it.each<[string, (data: unknown) => Reply | Promise<Reply>, string, string]>([
  ["the server rejects preferences of 2,001 characters", (data) => api.plan(data), "a".repeat(2001), "(preferences)"],
  ["the demo rejects any preferences text", (data) => planSampleDinners(data), "no nuts", '"preferences"'],
])("%s and names the field", async (_case, plan, preferences, named) => {
  const { status, body } = await plan({ dinnerCount: 1, preferences });

  expect(status).toBe(400);
  expect(body).toEqual({ success: false, message: expect.stringContaining(named) });
});
