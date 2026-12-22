import express from "express";
import { vi } from "vitest";
import { registerRoutes } from "../../server/routes";
import { DUMMY_KEY, startFakeOpenAI, type FakeOpenAI } from "./fake-openai";
import { listen } from "./http";

export type Reply = { status: number; body: any };

/** The app's own routes and the real OpenAI SDK, pointed at the fake. */
export async function startApi() {
  const fake = await startFakeOpenAI();
  const app = express();
  app.use(express.json());
  await registerRoutes(app);
  const host = await listen(app);

  return {
    fake,
    useFake() {
      vi.stubEnv("OPENAI_BASE_URL", fake.baseURL);
      vi.stubEnv("OPENAI_API_KEY", DUMMY_KEY);
      vi.stubEnv("OPENAI_MODEL", "");
    },
    async plan(data: unknown): Promise<Reply> {
      const res = await fetch(`${host.url}/api/plan-dinners`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(data),
      });
      return { status: res.status, body: await res.json() };
    },
    async close() {
      await host.close();
      await fake.close();
    },
  } satisfies { fake: FakeOpenAI } & Record<string, unknown>;
}

export type Api = Awaited<ReturnType<typeof startApi>>;
