import { test as base, expect } from "@playwright/test";
import { sampleMeals } from "../../client/src/demo/meals";
import type { Host } from "../support/http";
import { startDemoHost, startSiteHost } from "../support/static-host";
import { ALLERGY_LINE, DEMO_LABEL, NOTE, planner } from "./planner";

/** Every test also fails if the page asks for anything but its own files, or if anything goes wrong. */
const test = base.extend<{ onlyOwnFiles: void }, { hosts: { demo: Host; site: Host } }>({
  hosts: [
    async ({}, use) => {
      const demo = await startDemoHost();
      const site = await startSiteHost(demo.url);
      await use({ demo, site });
      await site.close();
      await demo.close();
    },
    { scope: "worker" },
  ],
  onlyOwnFiles: [
    async ({ context, page, hosts }, use) => {
      const requests: string[] = [];
      const problems: string[] = [];
      context.on("request", (request) => {
        const url = request.url();
        if (url.startsWith("data:")) return; // Built into the page, so nothing is sent.
        requests.push(url);
        const own = [hosts.demo, hosts.site].some((host) => url.startsWith(`${host.url}/`));
        if (request.method() !== "GET" || !own) problems.push(`${request.method()} ${url}`);
      });
      context.on("response", (response) => {
        if (response.status() >= 400) problems.push(`${response.status()} ${response.url()}`);
      });
      context.on("requestfailed", (request) => problems.push(`failed ${request.url()}`));
      page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));
      page.on("console", (message) => {
        if (message.type() === "error") problems.push(`console: ${message.text()}`);
      });

      await use();
      expect(requests.length).toBeGreaterThan(0);
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});

for (const [name, host, path] of [
  ["its own address", "demo", "/"],
  ["the site's path on its own address", "demo", "/apps/meal-planner"],
  ["that path with a trailing slash", "demo", "/apps/meal-planner/"],
  ["the site", "site", "/apps/meal-planner"],
] as const) {
  test(`plans a dinner at ${name}`, async ({ page, hosts }) => {
    const ui = planner(page);
    await page.goto(hosts[host].url + path);
    await ui.plan(1);
    await expect(ui.names).toHaveCount(1);
  });
}

test("does every main action with no server", async ({ page, hosts }) => {
  const ui = planner(page);
  const liked = page.locator("button[title='Thumbs up'] svg.fill-green-500");
  const disliked = page.locator("button[title='Thumbs down'] svg.fill-red-500");
  await page.goto(hosts.demo.url);
  await expect(page.getByText(NOTE)).toBeVisible();
  await expect(page.getByText(DEMO_LABEL)).toBeVisible();
  await expect(page.getByText(ALLERGY_LINE)).toBeVisible();
  await expect(ui.preferences).toHaveCount(0);

  const tick = (group: string, option: string) => ui.option(group, option).click();
  await tick("Diet", "Vegetarian");
  await ui.plan(7);
  await expect(ui.names).toHaveCount(7);
  await ui.expectSearchLinks();
  const shown = await ui.names.allTextContents();
  const vegetarian = sampleMeals.filter((meal) => meal.diets.includes("vegetarian")).map((meal) => meal.mealName);
  expect(shown.filter((name) => !vegetarian.includes(name))).toEqual([]);

  await page.getByTitle("Regenerate").nth(2).click();
  await expect(ui.names.nth(2)).not.toHaveText(shown[2]);
  const swapped = await ui.names.allTextContents();
  expect(shown).not.toContain(swapped[2]);
  expect(swapped.toSpliced(2, 1)).toEqual(shown.toSpliced(2, 1));

  await page.getByTitle("Thumbs up").first().click();
  await expect(liked).toHaveCount(1);

  const dialog = page.getByRole("dialog");
  await page.getByTitle("Thumbs down").first().click();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  await expect(liked).toHaveCount(1);
  await expect(disliked).toHaveCount(0);

  await page.getByTitle("Thumbs down").first().click();
  await dialog.getByRole("textbox").fill("Too rich");
  await dialog.getByRole("button", { name: "Submit" }).click();
  await expect(dialog).toBeHidden();
  await expect(liked).toHaveCount(0);
  await expect(disliked).toHaveCount(1);

  await ui.showDetails();
  await expect(ui.request).toContainText('"dinnerCount": 1');
  await expect(ui.request).toContainText(/"diets": \[\s*"vegetarian"\s*\]/);
  await expect(ui.response).toContainText(`"mealName": "${swapped[2]}"`);

  await tick("Diet", "Vegan");
  await tick("Foods to avoid", "Gluten");
  await tick("Foods to avoid", "Spicy food");
  await ui.plan(1);
  await expect(ui.toast("No sample meal fits these preferences.")).toBeVisible();
  await expect(ui.response).toContainText("No sample meal fits these preferences.");

  // The last use of the menu, because the page scrolls to a new plan, which would carry an open menu away.
  await tick("Foods to avoid", "Gluten");
  await tick("Foods to avoid", "Spicy food");
  await page.getByRole("radio", { name: "30 minutes or less" }).click();
  await ui.plan(5);
  await expect(ui.toast(/Too few sample meals fit in 30 minutes/)).toBeVisible();
  await expect(ui.names).toHaveCount(5);
});

test("takes choices by keyboard, and sends the same ones again to swap a dinner", async ({ page, hosts }) => {
  const ui = planner(page);
  await page.goto(hosts.demo.url);

  // Tab and Space from the first option. Each group and option is found by the name a screen reader gives it.
  await ui.option("Diet", "Vegetarian").focus();
  await page.keyboard.press("Space");
  await expect(ui.option("Diet", "Vegetarian")).toBeChecked();
  await page.keyboard.press("Tab");
  await expect(ui.option("Diet", "Vegan")).toBeFocused();
  await ui.option("Foods to avoid", "Nuts and peanuts").focus();
  await page.keyboard.press("Space");
  await ui.option("Cuisines you'd like", "Mexican").focus();
  await page.keyboard.press("Space");

  const time = page.getByRole("radiogroup", { name: "Time" });
  const quick = time.getByRole("radio", { name: "30 minutes or less" });
  await expect(time.getByRole("radio", { name: "Any" })).toBeChecked();
  await time.getByRole("radio", { name: "Any" }).focus();
  // Held until it takes effect, as a person's key press is.
  await page.keyboard.down("ArrowDown");
  await expect(quick).toBeChecked();
  await page.keyboard.up("ArrowDown");

  await ui.showDetails();
  const sent = async () => JSON.parse((await ui.request.textContent())!);
  const choices = { diets: ["vegetarian"], avoidFoods: ["nuts"], cuisines: ["Mexican"], maxMinutes: 30 };

  await ui.plan(3);
  await expect(ui.names).toHaveCount(3);
  expect(await sent()).toEqual({ dinnerCount: 3, ...choices });
  const shown = await ui.names.allTextContents();
  expect(shown.slice(0, 2).sort()).toEqual(["Black Bean Tacos", "Cheese and Pepper Quesadillas"]);

  await page.getByTitle("Regenerate").nth(2).click();
  await expect(ui.names.nth(2)).not.toHaveText(shown[2]);
  expect(await sent()).toEqual({ dinnerCount: 1, avoidMeals: shown, ...choices });
});

test("fits a phone, with no choice cut off", async ({ page, hosts }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(hosts.demo.url);
  await expect(page.getByRole("group")).toHaveCount(4);
  const cutOff = await page
    .locator("fieldset label")
    .evaluateAll((labels) => labels.filter((label) => label.scrollWidth > label.clientWidth).map((l) => l.textContent));
  expect(cutOff).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
