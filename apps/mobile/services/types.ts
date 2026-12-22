import type { ToolId } from "../constants/tools";

export type UserProfile = {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
  plan: string;
  status: string;
  createdAt: string | null;
  updatedAt: string | null;
  lastLoginAt: string | null;
};

export type UserSettings = {
  theme: "system" | "light" | "dark";
  language: "id" | "en";
  notificationPreferences: { enabled: boolean };
  updatedAt: string | null;
};

export type ToolQuota = {
  limit: number;
  used: number;
  remaining: number;
  unit: string;
  label: string;
};

export type QuotaSnapshot = {
  date: string;
  timezone: string;
  plan: string;
  nextResetAt: string;
  tools: Record<ToolId, ToolQuota>;
};

export type UsageLog = {
  id: string;
  toolId: string;
  usageAmount: number;
  status: string;
  requestId: string;
  createdAt: string | null;
};

export type ApiEnvelope<T> = { data: T; meta?: Record<string, unknown> };

export type MediaFormat = {
  id: string;
  kind: "video" | "audio";
  label: string;
  ext: string;
  height?: number;
  sizeBytes?: number;
  url: string;
};

export type MediaInfo = {
  platform: "youtube" | "tiktok" | "instagram";
  title: string;
  author: string;
  durationSeconds: number;
  description?: string;
  thumbnail?: string;
  formats: MediaFormat[];
  provider?: string;
};

export type PresetLink = {
  url: string;
  host: string;
  kind: "share" | "short";
  source: "caption" | "comment" | "reply";
  sourceAuthor?: string;
  sourceText?: string;
};

export type PresetResult = {
  videoUrl: string;
  caption: string | null;
  author: string;
  links: PresetLink[];
  found: boolean;
  scannedComments: number;
  scannedReplies: number;
  provider?: string;
};
