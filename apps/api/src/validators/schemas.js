import { z } from "zod";

const requestId = z.string().regex(/^[A-Za-z0-9_-]{8,128}$/).optional();

export const googleAuthSchema = z.object({
  idToken: z.string().min(20).max(4096)
});

export const settingsSchema = z.object({
  theme: z.enum(["system", "light", "dark"]).optional(),
  language: z.enum(["id", "en"]).optional(),
  notificationPreferences: z.object({ enabled: z.boolean() }).optional()
});

export const alightMotionSchema = z.object({
  action: z.enum(["send", "verify"]),
  email: z.email().max(254),
  magicLink: z.string().url().max(2048).optional(),
  requestId
});

export const mediaDownloaderSchema = z.object({
  url: z.string().trim().min(1).max(2048),
  quality: z.string().max(10).optional(),
  requestId
});

export const removeBgSchema = z.object({
  image: z.string().min(10).max(4_300_000),
  filename: z.string().max(160).optional(),
  requestId
});

export const amTiktokPresetSchema = z.object({
  url: z.string().trim().min(1).max(2048),
  requestId
});
