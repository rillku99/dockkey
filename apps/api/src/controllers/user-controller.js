import { sendOk } from "../middleware/error-handler.js";

function parseLimit(value) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 100) return 25;
  return n;
}

export function createUserController({ userService, quotaEngine }) {
  return {
    async profile(req, res, next) {
      try {
        return sendOk(res, await userService.getProfile(req.auth.uid));
      } catch (error) {
        return next(error);
      }
    },

    async updateSettings(req, res, next) {
      try {
        return sendOk(res, await userService.updateSettings(req.auth.uid, req.validated));
      } catch (error) {
        return next(error);
      }
    },

    async quota(req, res, next) {
      try {
        const user = await userService.getProfile(req.auth.uid);
        return sendOk(res, await quotaEngine.getSnapshot(req.auth.uid, user.plan));
      } catch (error) {
        return next(error);
      }
    },

    async usage(req, res, next) {
      try {
        const logs = await quotaEngine.getUsageLogs(req.auth.uid, parseLimit(req.query.limit));
        return sendOk(res, { items: logs }, { count: logs.length });
      } catch (error) {
        return next(error);
      }
    }
  };
}
