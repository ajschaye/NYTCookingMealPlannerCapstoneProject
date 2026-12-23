import type { Express } from "express";
import { createServer, type Server } from "http";
import {
  dinnerPlanRequestSchema,
  invalidRequestMessage,
  type DinnerPlanFailure,
} from "@shared/schema";
import { log } from "./log";
import { hasApiKey, planMeals, toPlanError } from "./meal-planner";

export async function registerRoutes(app: Express): Promise<Server> {
  app.get("/api/health", (_req, res) => {
    res.json({
      status: "ok",
      timestamp: new Date().toISOString(),
      environment: process.env.NODE_ENV || "development",
      aiConfigured: hasApiKey(),
    });
  });

  app.post("/api/plan-dinners", async (req, res) => {
    const request = dinnerPlanRequestSchema.safeParse(req.body);
    if (!request.success) {
      const failure: DinnerPlanFailure = {
        success: false,
        message: invalidRequestMessage(request.error),
      };
      return res.status(400).json(failure);
    }

    try {
      res.json(await planMeals(request.data));
    } catch (error) {
      const { status, message, reason } = toPlanError(error);
      log(`plan failed with ${status}: ${reason}`, "planner");
      const failure: DinnerPlanFailure = { success: false, message };
      res.status(status).json(failure);
    }
  });

  // Without this, an unknown API address would fall through to the page.
  app.use("/api", (_req, res) => {
    res.status(404).type("text").send("Not found");
  });

  return createServer(app);
}
