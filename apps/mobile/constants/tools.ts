export type ToolId =
  | "alight_motion"
  | "media_downloader"
  | "remove_bg"
  | "am_tiktok_preset";

export type ToolRoute =
  | "/tools/alight-motion"
  | "/tools/media-downloader"
  | "/tools/remove-bg"
  | "/tools/am-tiktok-preset";

export type ToolMeta = {
  id: ToolId;
  route: ToolRoute;
  name: string;
  shortName: string;
  description: string;
  unit: string;
  icon: "Layers" | "Download" | "Image" | "Sliders";
};

export const TOOLS: ToolMeta[] = [
  {
    id: "alight_motion",
    route: "/tools/alight-motion",
    name: "Alight Motion Premium",
    shortName: "Alight Motion",
    description: "Kirim permintaan dan verifikasi magic link aktivasi Alight Motion.",
    unit: "operasi",
    icon: "Layers"
  },
  {
    id: "media_downloader",
    route: "/tools/media-downloader",
    name: "Media Downloader",
    shortName: "Downloader",
    description: "Ambil format video dan audio dari YouTube, TikTok, dan Instagram.",
    unit: "job",
    icon: "Download"
  },
  {
    id: "remove_bg",
    route: "/tools/remove-bg",
    name: "Remove Background",
    shortName: "Remove BG",
    description: "Hapus latar gambar dan simpan hasil PNG transparan.",
    unit: "gambar",
    icon: "Image"
  },
  {
    id: "am_tiktok_preset",
    route: "/tools/am-tiktok-preset",
    name: "AM TikTok Preset",
    shortName: "Preset AM",
    description: "Temukan tautan preset Alight Motion dari caption dan komentar TikTok.",
    unit: "pencarian",
    icon: "Sliders"
  }
];

export function toolById(id: ToolId): ToolMeta | undefined {
  return TOOLS.find((tool) => tool.id === id);
}
