import { spawn } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test as base, expect } from "@playwright/test";
import { FOOD_LABELS } from "../../client/src/demo/choices";
import { sampleMeals } from "../../client/src/demo/meals";
import { DUMMY_KEY, REFUSAL, startFakeOpenAI, type FakeOpenAI } from "../support/fake-openai";
import { listen } from "../support/http";
import { DEMO_LABEL, NOTE, planner } from "./planner";

type App = { url: string; fake: FakeOpenAI };

async function freePort() {
  const host = await listen(() => {});
  await host.close();
  return host.port;
}

/** `npm start` on the real build, with the fake in place of OpenAI. */
const test = base.extend<{}, { app: App }>({
  app: [
    async ({}, use) => {
      const fake = await startFakeOpenAI();
      const port = await freePort();
      const server = spawn("npm", ["start"], {
        detached: true, // Its own group, so that stopping npm also stops node.
        stdio: ["ignore", "pipe", "inherit"],
        env: {
          ...process.env,
          PORT: String(port),
          OPENAI_API_KEY: DUMMY_KEY,
          OPENAI_BASE_URL: fake.baseURL,
          OPENAI_MODEL: "",
        },
      });
      try {
        await new Promise<void>((resolve, reject) => {
          server.stdout.on("data", (text) => String(text).includes("serving on") && resolve());
          server.on("exit", (code) => reject(new Error(`npm start stopped with ${code}. Run npm run build first.`)));
        });
        await use({ url: `http://localhost:${port}`, fake });
      } finally {
        if (server.exitCode === null) process.kill(-server.pid!);
        await fake.close();
      }
    },
    { scope: "worker" },
  ],
});

test("ships neither the demo's choices nor its sample meals", async ({ page, app }) => {
  await page.goto(app.url);
  await expect(planner(page).preferences).toBeVisible();
  await expect(page.getByRole("group")).toHaveCount(0);

  const folder = path.resolve(import.meta.dirname, "../../dist/public");
  const files = readdirSync(folder, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
  const built = files.map((file) => readFileSync(path.join(file.parentPath, file.name), "utf8")).join("\n");
  expect(built).toContain("Tell us about your preferences");
  const demoOnly = [FOOD_LABELS.nuts, "Foods to avoid", ...sampleMeals.map((meal) => meal.mealName)];
  expect(demoOnly.filter((text) => built.includes(text))).toEqual([]);
});

test("plans dinners, then swaps one twice without repeating a meal", async ({ page, app }) => {
  const ui = planner(page);
  await page.goto(app.url);
  await expect(page.getByText(NOTE)).toBeVisible();
  await expect(page.getByText(DEMO_LABEL)).toHaveCount(0);
  await ui.showDetails();

  const posted = page.waitForRequest((request) => request.method() === "POST");
  await ui.plan(3, "main path");
  expect(new URL((await posted).url()).pathname).toBe("/api/plan-dinners");
  await expect(ui.names).toHaveText(["Mac & Cheese", "Crème Brûlée French Toast", "Pad Thai"]);
  await expect(ui.cards.first()).toContainText("Test Kitchen");
  await expect(ui.cards.first()).toContainText("30 minutes");
  await expect(ui.cards.first()).toContainText("Mac & Cheese suits the request.");
  await ui.expectSearchLinks();
  await expect(ui.request).toContainText('"dinnerCount": 3');
  await expect(ui.response).toContainText('"mealName": "Pad Thai"');

  // Swap the second meal while the reply is held, so that the pending state can be seen.
  const release = app.fake.hold();
  await page.getByTitle("Regenerate").nth(1).click();
  await expect(ui.submit).toBeDisabled();
  release();
  await expect(ui.names).toHaveText(["Mac & Cheese", "Lentil Soup", "Pad Thai"]);
  await expect(ui.submit).toBeEnabled();
  await expect(ui.request).toContainText('"Crème Brûlée French Toast"');
  await expect(ui.response).toContainText('"mealName": "Lentil Soup"');

  await page.getByTitle("Regenerate").nth(1).click();
  await expect(ui.names).toHaveText(["Mac & Cheese", "Crème Brûlée French Toast", "Pad Thai"]);

  expect(app.fake.callsFor("main path").map(({ count, avoid }) => ({ count, avoid }))).toEqual([
    { count: 3, avoid: [] },
    { count: 1, avoid: ["Mac & Cheese", "Crème Brûlée French Toast", "Pad Thai"] },
    { count: 1, avoid: ["Mac & Cheese", "Lentil Soup", "Pad Thai"] },
  ]);
});

test("shows why a request failed, and can be used again", async ({ page, context, app }) => {
  const ui = planner(page);
  await page.goto(app.url);
  await ui.showDetails();

  await ui.plan(2, "[refusal]");
  await expect(ui.toast(REFUSAL)).toBeVisible();
  await expect(ui.response).toContainText(REFUSAL);

  await ui.preferences.fill("failures");
  await ui.submit.click();
  await expect(ui.names).toHaveText(["Mac & Cheese", "Crème Brûlée French Toast"]);

  await ui.preferences.fill("[refusal]");
  await page.getByTitle("Regenerate").first().click();
  await expect(ui.toast(REFUSAL)).toBeVisible();
  await expect(ui.response).toContainText(REFUSAL);
  await expect(ui.names).toHaveText(["Mac & Cheese", "Crème Brûlée French Toast"]);

  await ui.preferences.fill("offline");
  await context.setOffline(true);
  await ui.submit.click();
  await expect(ui.toast("Could not reach the planner.")).toBeVisible();
  await context.setOffline(false);
  await ui.submit.click();
  await expect(ui.names).toHaveCount(2);

  let sent = 0;
  page.on("request", () => sent++);
  await ui.preferences.fill("a".repeat(2001));
  await ui.submit.click();
  await expect(page.getByText("Keep preferences to 2,000 characters or fewer.")).toBeVisible();
  expect(sent).toBe(0);
});
