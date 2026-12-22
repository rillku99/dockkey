import { AppError } from "./error-handler.js";

export function withTimeout(promise, ms, message = "Permintaan melebihi batas waktu.") {
  let timer;
  const timeoutPromise = new Promise((_resolve, reject) => {
    timer = setTimeout(() => reject(new AppError(504, "REQUEST_TIMEOUT", message)), ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timer));
}

export function requestTimeout(config) {
  return function attachTimeout(req, _res, next) {
    req.timeoutMs = config.requestTimeoutMs;
    req.withTimeout = (promise, ms = req.timeoutMs) => withTimeout(promise, ms);
    next();
  };
}
