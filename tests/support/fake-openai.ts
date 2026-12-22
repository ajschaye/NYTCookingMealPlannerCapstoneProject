import type { IncomingHttpHeaders } from "node:http";
import { listen, type Host } from "./http";

/** Not a real key, and too short to look like one. */
export const DUMMY_KEY = "dummy-key";

/** Quoted in the fake's error bodies, as OpenAI quotes part of a rejected key. */
export const PROVIDER_TEXT = "raw-provider-text";

export const REFUSAL = "I can't help with that request.";
export const PROBLEM = "No dinner can be cooked in zero minutes.";

const DISHES = [
  "Mac & Cheese", "Crème Brûlée French Toast", "Pad Thai", "Lentil Soup", "Roast Chicken", "Mushroom Risotto",
  "Fish Tacos", "Beef Stew", "Ratatouille", "Bibimbap", "Paella", "Ramen", "Jollof Rice", "Pierogi", "Gumbo", "Dal",
];

type FakeMeal = { mealName: string; cuisine: string; cookMinutes: number; reason: string };

export type RecordedCall = {
  method: string;
  path: string;
  headers: IncomingHttpHeaders;
  body: any;
  count: number;
  preferences: string;
  avoid: string[];
};

const meal = (mealName: string): FakeMeal => ({
  mealName,
  cuisine: "Test Kitchen",
  cookMinutes: 30,
  reason: `${mealName} suits the request.`,
});

const usage = {
  input_tokens: 711,
  input_tokens_details: { cached_tokens: 0, cache_write_tokens: 0 },
  output_tokens: 1522,
  output_tokens_details: { reasoning_tokens: 333 },
  total_tokens: 2233,
};

function completed(model: string, text: string) {
  return reply(model, "completed", { type: "output_text", text, annotations: [], logprobs: [] });
}

function reply(model: string, status: string, part: object) {
  return {
    id: "resp_fake",
    object: "response",
    created_at: 0,
    status,
    error: null,
    incomplete_details: status === "incomplete" ? { reason: "max_output_tokens" } : null,
    model,
    output: [{ id: "msg_fake", type: "message", role: "assistant", status, content: [part] }],
    usage,
  };
}

const section = (input: string, title: string) =>
  new RegExp(`# ${title}\\n([\\s\\S]*?)(?=\\n\\n# |$)`).exec(input)?.[1] ?? "";

/** The answers a marker in the preferences can ask for. Anything else gets a good plan. */
function answer({ body, count, preferences, avoid }: RecordedCall): { status: number; json: object } {
  const marker = /\[([a-z0-9-]+)\]/.exec(preferences)?.[1] ?? "";
  const dishes = DISHES.filter((name) => !avoid.includes(name)).slice(0, count).map(meal);
  const ok = (meals: FakeMeal[], problem: string | null = null) => ({
    status: 200,
    json: completed(body.model, JSON.stringify({ problem, meals })),
  });

  if (/^\d{3}$/.test(marker)) {
    return {
      status: Number(marker),
      json: { error: { message: `${PROVIDER_TEXT} ${DUMMY_KEY}`, type: "fake", code: null, param: null } },
    };
  }
  switch (marker) {
    case "refusal":
      return { status: 200, json: reply(body.model, "completed", { type: "refusal", refusal: REFUSAL }) };
    case "problem":
      return ok([], PROBLEM);
    case "echo-problem":
      return ok([], `${preferences} cannot be planned.`);
    case "cut-off":
      // Whole meals, so only the status says that the reply was cut off.
      return {
        status: 200,
        json: reply(body.model, "incomplete", {
          type: "output_text",
          text: JSON.stringify({ problem: null, meals: dishes }),
          annotations: [],
          logprobs: [],
        }),
      };
    case "unparsable":
      return { status: 200, json: completed(body.model, '{"problem": null, "meals": [') };
    case "too-few":
      return ok(dishes.slice(1));
    case "duplicate":
      return ok([...dishes.slice(1), dishes[1]]);
    case "avoided":
      return ok([meal(avoid[0])]);
    case "avoided-respelled":
      return ok([meal(` ${avoid[0].toUpperCase().replace(/ /g, "  ")} `)]);
    default:
      return ok(dishes);
  }
}

export type FakeOpenAI = Host & {
  baseURL: string;
  calls: RecordedCall[];
  /** The calls with exactly these preferences, so that tests do not count each other's. */
  callsFor: (preferences: string) => RecordedCall[];
  /** Holds every reply until the returned function is called. */
  hold: () => () => void;
};

/** Answers `POST /v1/responses` in the Responses API's shape, and records every request. */
export async function startFakeOpenAI(): Promise<FakeOpenAI> {
  const calls: RecordedCall[] = [];
  let gate = Promise.resolve();

  const host = await listen(async (req, res) => {
    let text = "";
    for await (const chunk of req) text += chunk;
    const body = text ? JSON.parse(text) : {};
    const input: string = typeof body.input === "string" ? body.input : JSON.stringify(body.input ?? "");
    const call: RecordedCall = {
      method: req.method!,
      path: req.url!,
      headers: req.headers,
      body,
      count: Number(section(input, "Number of dinners")),
      preferences: section(input, "Preferences"),
      avoid: [...section(input, "Meals to avoid").matchAll(/^- (.*)$/gm)].map(([, name]) => name),
    };
    calls.push(call);
    await gate;

    const known = call.method === "POST" && call.path === "/v1/responses";
    const { status, json } = known ? answer(call) : { status: 404, json: {} };
    res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(json));
  });

  return {
    ...host,
    baseURL: `${host.url}/v1`,
    calls,
    callsFor: (preferences) => calls.filter((call) => call.preferences === preferences),
    hold: () => {
      let release = () => {};
      gate = new Promise((resolve) => (release = resolve));
      return release;
    },
  };
}
