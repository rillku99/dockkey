import { Router } from "express";
import { validateBody } from "../middleware/validate.js";
import {
  alightMotionSchema, amTiktokPresetSchema, mediaDownloaderSchema, removeBgSchema
} from "../validators/schemas.js";

export function createToolRoutes({ controller, requireAuth, rateLimit }) {
  const router = Router();
  router.use(requireAuth, rateLimit);

  router.post("/alight-motion", validateBody(alightMotionSchema), controller("alight_motion"));
  router.post("/media-downloader", validateBody(mediaDownloaderSchema), controller("media_downloader"));
  router.post("/remove-bg", validateBody(removeBgSchema), controller("remove_bg"));
  router.post("/am-tiktok-preset", validateBody(amTiktokPresetSchema), controller("am_tiktok_preset"));

  return router;
}
