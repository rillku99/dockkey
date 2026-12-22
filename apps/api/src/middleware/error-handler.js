export class AppError extends Error {
  constructor(status, code, message, meta = undefined) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.meta = meta;
  }
}

export function sendOk(res, data, meta = {}) {
  return res.status(200).json({ data, meta });
}

export function sendCreated(res, data, meta = {}) {
  return res.status(201).json({ data, meta });
}

/** Seluruh error dikonversi ke envelope yang sama, tanpa stack trace atau secret. */
export function errorHandler(err, req, res, _next) {
  if (res.headersSent) return;

  if (err instanceof AppError) {
    if (err.status >= 500) {
      console.error(`[api] ${req.method} ${req.originalUrl}: ${err.code}`);
    }
    return res.status(err.status).json({
      error: { code: err.code, message: err.message, ...(err.meta ? { details: err.meta } : {}) }
    });
  }

  if (err?.type === "entity.too.large") {
    return res.status(413).json({
      error: { code: "PAYLOAD_TOO_LARGE", message: "Isi permintaan terlalu besar." }
    });
  }

  if (err instanceof SyntaxError && "body" in err) {
    return res.status(400).json({
      error: { code: "INVALID_JSON", message: "Format JSON tidak valid." }
    });
  }

  if (err?.name === "ZodError") {
    return res.status(400).json({
      error: { code: "INVALID_REQUEST", message: "Data permintaan tidak valid." }
    });
  }

  // Log hanya pesan umum. Jangan pernah mengembalikan stack trace ke klien.
  console.error(`[api] unhandled ${req.method} ${req.originalUrl}: ${err?.name ?? "Error"}`);
  return res.status(500).json({
    error: { code: "INTERNAL_ERROR", message: "Terjadi kesalahan internal. Coba lagi nanti." }
  });
}

export function notFoundHandler(req, res) {
  return res.status(404).json({
    error: { code: "NOT_FOUND", message: "Endpoint tidak ditemukan." }
  });
}
