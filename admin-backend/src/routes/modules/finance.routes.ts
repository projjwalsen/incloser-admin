import { Router } from "express";
import { financeController } from "../../controllers/finance.controller.js";

export const financeRoutes = Router();

financeRoutes.get("/finance/wallets", financeController.wallets);
financeRoutes.get("/finance/revenue", financeController.revenue);
financeRoutes.get("/finance/topup-packages", financeController.listTopupPackages);
financeRoutes.post("/finance/topup-packages", financeController.createTopupPackage);
financeRoutes.patch("/finance/topup-packages/:id", financeController.patchTopupPackage);
financeRoutes.delete("/finance/topup-packages/:id", financeController.deleteTopupPackage);
