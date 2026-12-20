import type { ImageAttachment } from "../types";

const MAX_DIMENSION = 1600;
const MAX_RAW_FILE_BYTES = 12 * 1024 * 1024;
const ALLOWED_INPUT_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
]);

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("تعذّرت قراءة ملف الصورة."));
      }
    };
    reader.onerror = () => reject(new Error("تعذّرت قراءة ملف الصورة."));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("تعذّر تحميل الصورة للمعالجة."));
    img.src = src;
  });
}

/**
 * Compresses large homework photographs on the client while keeping digits,
 * subscripts, and handwriting sharp for accurate OCR.
 */
export async function processImageFile(file: File): Promise<ImageAttachment> {
  const mimeType = (file.type || "").toLowerCase();
  if (!ALLOWED_INPUT_TYPES.has(mimeType)) {
    throw new Error("نوع الصورة غير مدعوم. اختر صورة بصيغة JPG أو PNG أو WEBP.");
  }

  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error("حجم الصورة كبير جداً (الحد الأقصى 12 ميجابايت).");
  }

  const originalDataUrl = await readFileAsDataUrl(file);

  // Small PNG/GIF/WebP files can stay untouched to keep formulas razor-sharp
  if (file.size <= 900 * 1024) {
    const [, base64 = ""] = originalDataUrl.split(",");
    return {
      data: base64,
      mimeType: mimeType === "image/jpg" ? "image/jpeg" : mimeType,
      previewUrl: originalDataUrl,
      name: file.name || "homework-image",
      sizeBytes: file.size,
    };
  }

  try {
    const img = await loadImage(originalDataUrl);
    let { width, height } = img;

    if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
      const ratio = Math.min(MAX_DIMENSION / width, MAX_DIMENSION / height);
      width = Math.max(1, Math.round(width * ratio));
      height = Math.max(1, Math.round(height * ratio));
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("canvas unavailable");
    }

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const compressedMime = "image/jpeg";
    const compressedUrl = canvas.toDataURL(compressedMime, 0.86);
    const [, base64 = ""] = compressedUrl.split(",");
    const approxBytes = Math.round((base64.length * 3) / 4);

    return {
      data: base64,
      mimeType: compressedMime,
      previewUrl: compressedUrl,
      name: file.name || "homework-image.jpg",
      sizeBytes: approxBytes,
    };
  } catch {
    // Fallback to original data URL if canvas processing isn't possible
    const [, base64 = ""] = originalDataUrl.split(",");
    return {
      data: base64,
      mimeType: mimeType === "image/jpg" ? "image/jpeg" : mimeType,
      previewUrl: originalDataUrl,
      name: file.name || "homework-image",
      sizeBytes: file.size,
    };
  }
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
