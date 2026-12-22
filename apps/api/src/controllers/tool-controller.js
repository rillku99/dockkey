import { resolveRequestId } from "../services/tool-service.js";
import { sendOk } from "../middleware/error-handler.js";

export function createToolController({ runTool, userService }) {
  return function handle(toolId) {
    return async function toolHandler(req, res, next) {
      try {
        const requestId = resolveRequestId(req);
        const user = await userService.getProfile(req.auth.uid);
        const payload = await runTool({
          uid: user.uid,
          plan: user.plan,
          toolId,
          requestId,
          input: req.validated,
          now: new Date()
        });
        return sendOk(res, payload.data, payload.meta);
      } catch (error) {
        return next(error);
      }
    };
  };
}
