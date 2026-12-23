import { QueryClient } from "@tanstack/react-query";

/** A reply that was not OK. `message` is the server's own reason when it gave one, and `body` is the whole reply. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly body: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function throwIfResNotOk(res: Response) {
  if (res.ok) return;

  const text = await res.text();
  let body: unknown = text;
  try {
    body = JSON.parse(text);
  } catch {
    // Not JSON, so the text is all there is to show.
  }
  const message = (body as { message?: unknown } | null)?.message;
  throw new ApiError(
    typeof message === "string" && message ? message : `The server returned an error (${res.status}).`,
    body,
  );
}

async function send(method: string, url: string, data?: unknown): Promise<Response> {
  if (import.meta.env.VITE_DEMO_MODE === "true") {
    const { planSampleDinners } = await import("@/demo/plan");
    const { status, body } = planSampleDinners(data);
    return Response.json(body, { status });
  }

  return fetch(url, {
    method,
    headers: data ? { "Content-Type": "application/json" } : {},
    body: data ? JSON.stringify(data) : undefined,
    credentials: "include",
  });
}

export async function apiRequest(method: string, url: string, data?: unknown): Promise<Response> {
  const res = await send(method, url, data);
  await throwIfResNotOk(res);
  return res;
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchInterval: false,
      refetchOnWindowFocus: false,
      staleTime: Infinity,
      retry: false,
    },
    mutations: {
      // By default a request made offline waits silently. Sending it anyway shows the error.
      networkMode: "always",
      retry: false,
    },
  },
});
