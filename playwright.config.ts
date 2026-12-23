import { defineConfig } from "@playwright/test";

// Both builds write dist/public, so run one project at a time, right after its build:
//   npm run build && npm run test:e2e -- --project=real
//   npm run build:demo && npm run test:e2e -- --project=demo
export default defineConfig({
  testDir: "tests/browser",
  workers: 2,
  forbidOnly: Boolean(process.env.CI),
  reporter: "list",
  use: { channel: "chrome" },
  projects: [
    { name: "real", testMatch: "real.spec.ts" },
    { name: "demo", testMatch: "demo.spec.ts" },
  ],
});
