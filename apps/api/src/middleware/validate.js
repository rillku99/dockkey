import { AppError } from "./error-handler.js";

export function validateBody(schema) {
  return function validate(req, _res, next) {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) {
      const first = result.error.issues[0];
      const field = first?.path?.join(".") || "body";
      return next(new AppError(400, "INVALID_REQUEST", `Field tidak valid: ${field}`));
    }
    req.validated = result.data;
    return next();
  };
}
