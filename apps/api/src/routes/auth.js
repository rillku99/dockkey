import { Router } from "express";
import { validateBody } from "../middleware/validate.js";
import { googleAuthSchema } from "../validators/schemas.js";

export function createAuthRoutes({ controller, requireAuth, rateLimit }) {
  const router = Router();

  router.post("/google", rateLimit, validateBody(googleAuthSchema), controller.google);
  router.post("/logout", requireAuth, rateLimit, controller.logout);
  router.get("/me", requireAuth, rateLimit, controller.me);

  return router;
}
