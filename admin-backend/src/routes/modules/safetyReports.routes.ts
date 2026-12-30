import { Router } from "express";
import { safetyReportsController } from "../../controllers/safetyReports.controller.js";

export const safetyReportsRoutes = Router();

safetyReportsRoutes.get("/safety/reports", safetyReportsController.list);
safetyReportsRoutes.patch("/safety/reports/:id", safetyReportsController.update);