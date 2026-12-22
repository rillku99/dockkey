import { fetchProvider } from "../http-client.js";

export class IloveError extends Error {
  constructor(status, code, message, failover = false) {
    super(message);
    this.name = "IloveError";
    this.status = status;
    this.code = code;
    this.failover = failover;
  }
}

function mapStatus(status) {
  if (status === 401 || status === 403) return new IloveError(502, "ILOVE_AUTH", "Kredensial iLoveAPI ditolak.", false);
  if (status === 402 || status === 429) return new IloveError(503, "ILOVE_CREDITS", "Kuota iLoveAPI habis atau sibuk.", true);
  if (status >= 500) return new IloveError(502, "ILOVE_UNAVAILABLE", "iLoveAPI sedang gangguan.", true);
  return new IloveError(422, "ILOVE_REJECTED", "Gambar tidak dapat diproses iLoveAPI.", false);
}

async function call(url, init, timeoutMs) {
  try {
    return await fetchProvider(url, { ...init, timeoutMs });
  } catch (error) {
    if (error?.code === "PROVIDER_TIMEOUT") throw new IloveError(504, "ILOVE_TIMEOUT", "iLoveAPI melebihi batas waktu.", true);
    throw new IloveError(502, "ILOVE_NETWORK", "Tidak dapat terhubung ke iLoveAPI.", true);
  }
}

/** Alur iLoveAPI: auth -> start -> upload -> process -> download. */
export async function runIloveRemoveBackground(cfg, file) {
  const publicKey = String(cfg.iloveId || "").trim().replace(/\.+$/, "");
  if (!publicKey || !cfg.iloveToken) throw new IloveError(503, "ILOVE_NOT_CONFIGURED", "iLoveAPI belum dikonfigurasi.", true);
  const base = cfg.iloveApiUrl.replace(/\/+$/, "");
  const timeoutMs = cfg.iloveTimeoutMs;

  const auth = await call(`${base}/v1/auth`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ public_key: publicKey })
  }, timeoutMs);
  if (!auth.ok) throw mapStatus(auth.status);
  const token = auth.json?.token;
  if (!token) throw new IloveError(502, "ILOVE_BAD_AUTH", "Respons autentikasi iLoveAPI tidak valid.", true);

  const started = await call(`${base}/v1/start/removebackgroundimage`, {
    headers: { Authorization: `Bearer ${token}` }
  }, timeoutMs);
  if (!started.ok) throw mapStatus(started.status);
  const server = String(started.json?.server || "").replace(/^https?:\/\//, "").replace(/\/+$/, "");
  const task = started.json?.task;
  if (!server || !task) throw new IloveError(502, "ILOVE_BAD_START", "iLoveAPI tidak memberi server/task.", true);

  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(file.bytes)], { type: file.mime }), file.filename);
  form.append("task", task);
  form.append("v", "dockkey.4.0.0");
  const uploaded = await call(`https://${server}/v1/upload`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form
  }, timeoutMs);
  if (!uploaded.ok) throw mapStatus(uploaded.status);
  const serverFilename = uploaded.json?.server_filename;
  if (!serverFilename) throw new IloveError(502, "ILOVE_BAD_UPLOAD", "Unggahan ke iLoveAPI gagal.", true);

  const processBody = new URLSearchParams();
  processBody.append("task", task);
  processBody.append("tool", "removebackgroundimage");
  processBody.append("files[0][server_filename]", serverFilename);
  processBody.append("files[0][filename]", file.filename);
  processBody.append("v", "dockkey.4.0.0");
  const processed = await call(`https://${server}/v1/process`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: processBody.toString()
  }, timeoutMs);
  if (!processed.ok) throw mapStatus(processed.status);
  if (processed.json?.status && processed.json.status !== "TaskSuccess") {
    throw new IloveError(422, "ILOVE_TASK_FAILED", "iLoveAPI gagal memproses gambar.", false);
  }

  const downloaded = await call(`https://${server}/v1/download/${task}?v=dockkey.4.0.0`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "*/*" }
  }, timeoutMs);
  if (!downloaded.ok) throw mapStatus(downloaded.status);
  if (downloaded.bytes.byteLength === 0) throw new IloveError(502, "ILOVE_NO_RESULT", "iLoveAPI tidak mengirim gambar.", true);

  return { bytes: Buffer.from(downloaded.bytes).toString("base64"), provider: "iLoveAPI" };
}
