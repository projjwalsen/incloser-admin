import { Router } from "express";
import { analyticsController } from "../../controllers/analytics.controller.js";

export const analyticsRoutes = Router();

analyticsRoutes.get("/analytics/live", analyticsController.live);
analyticsRoutes.get("/analytics/presence-report", analyticsController.presenceReport);
analyticsRoutes.get("/analytics/leaderboards", analyticsController.leaderboard);