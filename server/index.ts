import express, { type Request, Response, NextFunction } from "express";
import type { DinnerPlanFailure } from "@shared/schema";
import { log } from "./log";
import { hasApiKey, MISSING_KEY_MESSAGE } from "./meal-planner";
import { registerRoutes } from "./routes";
import { setupVite, serveStatic } from "./vite";

const app = express();
app.use(express.json());

// Logs no request or response body, because both can hold the user's preferences.
app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;

  res.on("finish", () => {
    if (path.startsWith("/api")) {
      log(`${req.method} ${path} ${res.statusCode} in ${Date.now() - start}ms`);
    }
  });

  next();
});

(async () => {
  const server = await registerRoutes(app);

  // importantly only setup vite in development and after
  // setting up all the other routes so the catch-all route
  // doesn't interfere with the other routes
  if (app.get("env") === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  app.use((err: any, _req: Request, res: Response, next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    // A JSON parse error quotes the body, so only its name is logged.
    log(`request failed with ${status}: ${err.name}`);
    if (res.headersSent) return next(err);

    const failure: DinnerPlanFailure = {
      success: false,
      message: status < 500 ? "Invalid request: the body could not be read." : "Something went wrong.",
    };
    res.status(status).json(failure);
  });

  // Local only: the planner has no login and spends the key owner's money.
  // Port 5000 belongs to macOS.
  const host = "127.0.0.1";
  const port = Number(process.env.PORT) || 5001;
  server.listen({ port, host }, () => {
    log(`serving on http://localhost:${port}`);
    if (!hasApiKey()) log(MISSING_KEY_MESSAGE, "planner");
  });
})();
