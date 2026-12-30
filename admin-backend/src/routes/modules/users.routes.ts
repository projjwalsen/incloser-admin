import { Router } from "express";
import { usersController } from "../../controllers/users.controller.js";
import { requireRole } from "../../middleware/requireRole.js";

export const usersRoutes = Router();

usersRoutes.get("/users", usersController.list);
usersRoutes.get("/users/:id", usersController.detail);
usersRoutes.patch("/users/:id/status", usersController.updateStatus);
usersRoutes.delete(
  "/users/:id",
  requireRole("super_admin", "moderator", "support_admin"),
  usersController.remove
);
