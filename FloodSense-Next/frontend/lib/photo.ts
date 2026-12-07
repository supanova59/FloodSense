// Shrinks a user photo in the browser before upload: max 1024 px on the long
// side, re-encoded as JPEG (which also drops EXIF metadata such as GPS).
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const MAX_SOURCE_BYTES = 8 * 1024 * 1024;
const TARGET_BYTES = 600 * 1024;

export type EncodedPhoto = { mime: "image/jpeg"; data: string; bytes: number };

export function checkPhotoFile(file: File) {
  if (!PHOTO_TYPES.includes(file.type) || file.size > MAX_SOURCE_BYTES)
    throw new Error("Choose a JPG, PNG or WebP image under 8 MB.");
}

export async function compressPhoto(
  file: File,
  maxSide = 1024,
): Promise<EncodedPhoto> {
  checkPhotoFile(file);
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("This image could not be read. Try another photo.");
  });
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx)
    throw new Error("Image processing is not supported in this browser.");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  for (const quality of [0.8, 0.7, 0.6, 0.5, 0.4]) {
    const url = canvas.toDataURL("image/jpeg", quality);
    const data = url.slice(url.indexOf(",") + 1);
    const bytes = Math.floor((data.length * 3) / 4);
    if (bytes <= TARGET_BYTES) return { mime: "image/jpeg", data, bytes };
  }
  throw new Error("Photo is too detailed to upload. Try a smaller image.");
}
