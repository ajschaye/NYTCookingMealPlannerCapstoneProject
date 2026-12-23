import { readFileSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { listen, type Host } from "./http";

const root = path.resolve(import.meta.dirname, "..", "..");
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
};

type Rewrite = { source: string; destination: string };

/** Reads the two forms vercel.json uses: a plain path, and one that ends in `:name(pattern)`. */
function toRule({ source, destination }: Rewrite) {
  const match = /^([\w/-]+?)(?::(\w+)\((.+)\))?$/.exec(source);
  if (!match) throw new Error(`The test host cannot read the rewrite ${source}`);
  const [, prefix, name, pattern] = match;
  return {
    from: new RegExp(`^${prefix}${name ? `(${pattern})` : ""}$`),
    to: (value: string) => (name ? destination.replace(`:${name}`, value) : destination),
  };
}

async function findFile(folder: string, pathname: string): Promise<string | undefined> {
  const file = path.join(folder, pathname === "/" ? "index.html" : path.normalize(pathname));
  if (!file.startsWith(folder + path.sep)) return undefined;
  return stat(file).then(
    (found) => (found.isFile() ? file : undefined),
    () => undefined,
  );
}

/** Serves the demo build as Vercel would: files first, then the rewrites in vercel.json, then a 404. */
export async function startDemoHost(): Promise<Host> {
  const { outputDirectory, rewrites } = JSON.parse(readFileSync(path.join(root, "vercel.json"), "utf8"));
  const folder = path.join(root, outputDirectory);
  const rules = (rewrites as Rewrite[]).map(toRule);

  return listen(async (req, res) => {
    const { pathname } = new URL(req.url!, "http://host");
    let file = await findFile(folder, pathname);
    for (const { from, to } of rules) {
      if (file) break;
      const match = from.exec(pathname);
      if (match) file = await findFile(folder, to(match[1] ?? ""));
    }
    if (!file) return void res.writeHead(404).end("Not found");
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" });
    res.end(await readFile(file));
  });
}

/** Stands in for the personal site, whose rewrite sends /apps/meal-planner/:path* to the demo's /:path*. */
export async function startSiteHost(demoUrl: string): Promise<Host> {
  return listen(async (req, res) => {
    const match = /^\/apps\/meal-planner(?:\/(.*))?$/.exec(req.url!);
    if (!match) return void res.writeHead(404).end("Not found");
    const reply = await fetch(`${demoUrl}/${match[1] ?? ""}`);
    res.writeHead(reply.status, { "content-type": reply.headers.get("content-type") ?? "text/plain" });
    res.end(Buffer.from(await reply.arrayBuffer()));
  });
}
