import { sendOk } from "../middleware/error-handler.js";
import { QUOTA_TIMEZONE } from "../config/env.js";

export function createSystemController() {
  return {
    health(_req, res) {
      return sendOk(res, {
        status: "ok",
        service: "dockkey-api",
        quotaTimezone: QUOTA_TIMEZONE,
        serverTime: new Date().toISOString()
      });
    }
  };
}
