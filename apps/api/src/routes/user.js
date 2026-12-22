import { Router } from "express";
import { validateBody } from "../middleware/validate.js";
import { settingsSchema } from "../validators/schemas.js";

export function createUserRoutes({ controller, requireAuth, rateLimit }) {
  const router = Router();
  router.use(requireAuth, rateLimit);

  router.get("/profile", controller.profile);
  router.patch("/settings", validateBody(settingsSchema), controller.updateSettings);
  router.get("/quota", controller.quota);
  router.get("/usage", controller.usage);

  return router;
}
