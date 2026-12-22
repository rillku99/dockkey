import { Router } from "express";

export function createSystemRoutes({ controller, rateLimit }) {
  const router = Router();
  router.get("/health", rateLimit, controller.health);
  return router;
}
