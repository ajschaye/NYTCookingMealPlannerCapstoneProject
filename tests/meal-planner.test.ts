import OpenAI from "openai";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { toPlanError } from "../server/meal-planner";
import { startApi, type Api } from "./support/api";
import { DUMMY_KEY, PROBLEM, PROVIDER_TEXT, REFUSAL } from "./support/fake-openai";

let api: Api;
let logged: string[];
beforeAll(async () => {
  api = await startApi();
});
afterAll(() => api.close());
beforeEach(() => {
  api.useFake();
  logged = [];
  for (const level of ["log", "info", "warn", "error", "debug"] as const) {
    vi.spyOn(console, level).mockImplementation((...args) => void logged.push(args.map(String).join(" ")));
  }
});

it("sends one request, with the settings that control cost, privacy and links", async () => {
  const avoidMeals = ["Lentil Soup", "Pad Thai"];
  const { body } = await api.plan({ dinnerCount: 3, preferences: "settings, no olives", avoidMeals });

  const calls = api.fake.callsFor("settings, no olives");
  expect(calls).toHaveLength(1);
  const [{ method, path, headers, body: sent, count, avoid }] = calls;
  expect(`${method} ${path}`).toBe("POST /v1/responses");
  expect(sent).toMatchObject({
    model: "gpt-6-luna",
    reasoning: { effort: "low" },
    max_output_tokens: 4000,
    store: false,
  });
  expect(headers["x-stainless-timeout"]).toBe("45");
  expect(count).toBe(3);
  expect(avoid).toEqual(avoidMeals);

  const { schema } = sent.text.format;
  expect(schema.properties.meals.maxItems).toBe(3);
  expect(JSON.stringify(schema)).not.toMatch(/link|url/i);

  expect(body.meals.map((meal: any) => [meal.mealName, meal.mealLink])).toEqual([
    ["Mac & Cheese", "https://cooking.nytimes.com/search?q=Mac%20%26%20Cheese"],
    [
      "Crème Brûlée French Toast",
      "https://cooking.nytimes.com/search?q=Cr%C3%A8me%20Br%C3%BBl%C3%A9e%20French%20Toast",
    ],
    ["Roast Chicken", "https://cooking.nytimes.com/search?q=Roast%20Chicken"],
  ]);
});

it("uses OPENAI_MODEL when it is set", async () => {
  vi.stubEnv("OPENAI_MODEL", "another-model");
  await api.plan({ dinnerCount: 1, preferences: "other model" });

  expect(api.fake.callsFor("other model").map(({ body }) => body.model)).toEqual(["another-model"]);
});

it("logs the model and token counts, and never the preferences or the key", async () => {
  await api.plan({ dinnerCount: 1, preferences: "private-taste" });
  const usageLines = logged.filter((line) => line.includes("gpt-6-luna"));
  expect(usageLines).toHaveLength(1);
  for (const tokens of ["711", "1522", "333", "2233"]) expect(usageLines[0]).toContain(tokens);

  // Failures that carry the preferences or the key back from OpenAI.
  await api.plan({ dinnerCount: 1, preferences: "private-taste [echo-problem]" });
  await api.plan({ dinnerCount: 1, preferences: "private-taste [401]" });
  await api.plan({ dinnerCount: 1, preferences: "x".repeat(2000) + "private-taste" });
  expect(logged.join("\n")).not.toContain("private-taste");
  expect(logged.join("\n")).not.toContain(DUMMY_KEY);
});

describe("when something fails", () => {
  const INCOMPLETE = "The AI's reply was incomplete. Try again.";

  it("asks for a key when there is none, and calls nobody", async () => {
    vi.stubEnv("OPENAI_API_KEY", "");
    const { status, body } = await api.plan({ dinnerCount: 1, preferences: "no key set" });

    expect(status).toBe(503);
    expect(body).toEqual({
      success: false,
      message: "Set OPENAI_API_KEY in .env, then restart. See the README.",
    });
    expect(api.fake.callsFor("no key set")).toHaveLength(0);
  });

  // The last column is the number of requests that OpenAI bills or counts.
  it.each([
    ["401", 502, "OpenAI rejected the API key. Check OPENAI_API_KEY.", 1],
    ["403", 502, "OpenAI rejected the API key. Check OPENAI_API_KEY.", 1],
    ["404", 502, "OpenAI does not recognize the model. Check OPENAI_MODEL.", 1],
    ["429", 502, "OpenAI's rate or spending limit was reached.", 2],
    ["500", 502, "Could not get a plan from OpenAI. Try again.", 2],
    ["refusal", 422, REFUSAL, 1],
    ["problem", 422, PROBLEM, 1],
    ["cut-off", 502, INCOMPLETE, 1],
    ["unparsable", 502, INCOMPLETE, 1],
    ["too-few", 502, INCOMPLETE, 1],
    ["duplicate", 502, INCOMPLETE, 1],
    ["avoided", 502, INCOMPLETE, 1],
    ["avoided-respelled", 502, INCOMPLETE, 1],
  ])("explains %s", async (marker, status, message, requests) => {
    const reply = await api.plan({
      dinnerCount: marker.startsWith("avoided") ? 1 : 3,
      preferences: `[${marker}]`,
      avoidMeals: ["Pad Thai"],
    });

    expect(reply).toEqual({ status, body: { success: false, message } });
    expect(JSON.stringify(reply.body)).not.toContain(PROVIDER_TEXT);
    expect(api.fake.callsFor(`[${marker}]`)).toHaveLength(requests);
  });

  it("explains a timeout", () => {
    expect(toPlanError(new OpenAI.APIConnectionTimeoutError())).toMatchObject({
      status: 504,
      message: "OpenAI took too long. Try again.",
    });
  });
});
