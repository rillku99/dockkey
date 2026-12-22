import type { File } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import * as MediaLibrary from "expo-media-library";
import { saveMediaToGallery } from "../services/media";

export async function requestGalleryRead(): Promise<boolean> {
  const result = await ImagePicker.requestMediaLibraryPermissionsAsync();
  return result.granted;
}

export async function requestGalleryWrite(): Promise<boolean> {
  const result = await MediaLibrary.requestPermissionsAsync(true);
  return result.granted;
}

export async function saveToGallery(file: File): Promise<{ ok: boolean; message: string }> {
  try {
    await saveMediaToGallery(file);
    return { ok: true, message: "Berhasil disimpan ke galeri." };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Gagal menyimpan ke galeri." };
  }
}
