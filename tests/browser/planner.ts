import { expect, type Page } from "@playwright/test";

export const NOTE = "Unofficial concept, not affiliated with The New York Times.";
export const DEMO_LABEL = "Demo: these are saved sample meals, not live AI.";
export const ALLERGY_LINE = "If you have an allergy, check each recipe.";

/** The page as a visitor uses it. */
export function planner(page: Page) {
  const results = page.locator("#results-container");
  const names = results.getByRole("link");
  const box = (heading: string) => page.locator("form h3", { hasText: heading }).locator("xpath=following-sibling::pre");

  return {
    names,
    cards: results.locator("[class*='space-y-4']"),
    submit: page.getByRole("button", { name: "Plan My Dinners" }),
    preferences: page.getByRole("textbox"),
    request: box("Request:"),
    response: box("Response:"),
    toast: (text: string | RegExp) => page.getByRole("status").filter({ hasText: text }).first(),
    showDetails: () => page.getByRole("switch", { name: "Show request details" }).click(),
    /** One of the demo's tick boxes. */
    option: (group: string, name: string) =>
      page.getByRole("group", { name: group }).getByRole("checkbox", { name, exact: true }),
    async choose(count: number) {
      await page.getByRole("combobox").click();
      await page.getByRole("option", { name: `${count} dinner${count === 1 ? "" : "s"}` }).click();
    },
    /** Preferences are text, so only the real version takes them. */
    async plan(count: number, preferences?: string) {
      await this.choose(count);
      if (preferences !== undefined) await this.preferences.fill(preferences);
      await this.submit.click();
    },
    async expectSearchLinks() {
      for (const link of await names.all()) {
        const name = (await link.textContent())!;
        await expect(link).toHaveAttribute(
          "href",
          `https://cooking.nytimes.com/search?q=${encodeURIComponent(name)}`,
        );
      }
    },
  };
}
