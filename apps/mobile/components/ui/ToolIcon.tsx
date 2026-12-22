import React from "react";
import { Download, Image as ImageIcon, Layers, SlidersHorizontal } from "lucide-react-native";
import { colors } from "../../constants/theme";
import type { ToolMeta } from "../../constants/tools";

export function ToolIcon({ icon, size = 22 }: { icon: ToolMeta["icon"]; size?: number }) {
  const props = { size, color: colors.coralDeep, strokeWidth: 1.8 };
  switch (icon) {
    case "Layers": return <Layers {...props} />;
    case "Download": return <Download {...props} />;
    case "Image": return <ImageIcon {...props} />;
    case "Sliders": return <SlidersHorizontal {...props} />;
  }
}
