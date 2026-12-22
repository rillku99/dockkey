/** Pembaca komentar publik TikTok (tanpa login/cookie) untuk pencarian preset. */

const MOBILE_UA =
  "Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36";
const MAX_PAGE_COMMENTS = 2;
const MAX_REPLY_THREADS = 16;
const MAX_PAGE_REPLIES = 2;

function digits(value) {
  if (!value) return null;
  const match = /(\d{15,25})/.exec(value);
  return match ? match[1] : null;
}

async function readJson(url, timeoutMs) {
  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent": MOBILE_UA,
        Accept: "application/json, text/plain, */*",
        "Accept-Language": "id-ID,id;q=0.9",
        Referer: "https://www.tiktok.com/"
      },
      signal: AbortSignal.timeout(timeoutMs)
    });
    if (!response.ok) return null;
    return await response.json().catch(() => null);
  } catch {
    return null;
  }
}

function toComment(raw, parentId) {
  if (!raw || typeof raw !== "object") return null;
  const user = raw.user && typeof raw.user === "object" ? raw.user : {};
  const text = typeof raw.text === "string" ? raw.text : "";
  const id = typeof raw.cid === "string" ? raw.cid : typeof raw.cid === "number" ? String(raw.cid) : "";
  if (!id || !text) return null;
  const authorId = typeof user.unique_id === "string" ? user.unique_id : "";
  const author = typeof user.nickname === "string" && user.nickname.trim() ? user.nickname : authorId || "TikTok";
  return {
    id,
    author: author.slice(0, 80),
    text: text.slice(0, 1000),
    isAuthor: raw.is_author === true || raw.author_pin === true,
    parentId
  };
}

async function resolveVideoId(rawUrl, sourceId, timeoutMs) {
  const fromSource = digits(sourceId);
  if (fromSource) return fromSource;
  const fromUrl = /\/video\/(\d{15,25})/.exec(rawUrl);
  if (fromUrl) return fromUrl[1];
  try {
    const response = await fetch(rawUrl, {
      redirect: "follow",
      headers: { "User-Agent": MOBILE_UA, "Accept-Language": "id-ID,id;q=0.9" },
      signal: AbortSignal.timeout(timeoutMs)
    });
    if (!response.ok) return null;
    const finalUrl = response.url || "";
    const fromFinal = /\/video\/(\d{15,25})/.exec(finalUrl);
    if (fromFinal) return fromFinal[1];
    const html = await response.text();
    const fromHtml = /"awemeId":"(\d{15,25})"/.exec(html) ?? /\/video\/(\d{15,25})/.exec(html);
    return fromHtml ? fromHtml[1] : null;
  } catch {
    return null;
  }
}

/** Best-effort: kegagalan pembacaan komentar tidak menggagalkan pencarian caption. */
export async function fetchTikTokComments(rawUrl, sourceId, timeoutMs = 15000) {
  const videoId = await resolveVideoId(rawUrl, sourceId, timeoutMs);
  if (!videoId) return { videoId: null, comments: [], scannedComments: 0, scannedReplies: 0 };

  const comments = [];
  const threads = [];
  let cursor = 0;

  for (let page = 0; page < MAX_PAGE_COMMENTS; page++) {
    const body = await readJson(
      `https://www.tiktok.com/api/comment/list/?aweme_id=${videoId}&count=50&cursor=${cursor}&aid=1988`,
      timeoutMs
    );
    if (!body) break;
    for (const raw of Array.isArray(body.comments) ? body.comments : []) {
      const comment = toComment(raw);
      if (!comment) continue;
      comments.push(comment);
      const count = typeof raw.reply_comment_total === "number" ? raw.reply_comment_total : 0;
      if (count > 0) threads.push({ id: comment.id, replies: count });
    }
    if (body.has_more !== 1 && body.has_more !== true) break;
    const next = typeof body.cursor === "number" ? body.cursor : cursor + 20;
    if (next === cursor) break;
    cursor = next;
  }

  threads.sort((a, b) => b.replies - a.replies);
  let scannedReplies = 0;
  for (const thread of threads.slice(0, MAX_REPLY_THREADS)) {
    let replyCursor = 0;
    for (let page = 0; page < MAX_PAGE_REPLIES; page++) {
      const body = await readJson(
        `https://www.tiktok.com/api/comment/list/reply/?aweme_id=${videoId}&comment_id=${thread.id}&count=30&cursor=${replyCursor}&aid=1988`,
        timeoutMs
      );
      if (!body) break;
      for (const raw of Array.isArray(body.comments) ? body.comments : []) {
        const reply = toComment(raw, thread.id);
        if (!reply) continue;
        comments.push(reply);
        scannedReplies++;
      }
      if (body.has_more !== 1 && body.has_more !== true) break;
      const next = typeof body.cursor === "number" ? body.cursor : replyCursor + 30;
      if (next === replyCursor) break;
      replyCursor = next;
    }
  }
  return { videoId, comments, scannedComments: comments.length - scannedReplies, scannedReplies };
}
