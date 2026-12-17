import apiClient from "./apiClient";
import { tr } from "../i18n/tr";
import { logSafe } from "../utils/logSafe";

export interface UploadImageResponse {
  url: string;
  publicId?: string;
  public_id?: string;
  [key: string]: unknown;
}

const ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];
const ALLOWED_EXTENSIONS = ["jpg", "jpeg", "png", "webp"];

export interface ImageSource {
  width: number;
  height: number;
  drawToCanvas: (ctx: CanvasRenderingContext2D, width: number, height: number) => void;
  close?: () => void;
}

/**
 * فحص ما إذا كان الملف من نوع GIF
 */
export const isGifFile = (file: File): boolean => {
  if (!file) return false;
  const mimeType = (file.type || "").toLowerCase().trim();
  if (mimeType === "image/gif") return true;

  const fileName = file.name || "";
  const lastDotIndex = fileName.lastIndexOf(".");
  if (lastDotIndex !== -1) {
    const ext = fileName
      .slice(lastDotIndex + 1)
      .toLowerCase()
      .trim();
    if (ext === "gif") return true;
  }
  return false;
};

/**
 * فحص ما إذا كان الملف صورة صالحة بالاعتماد على file.type أو امتداد الملف (لتفادي مشاكل Android/Chrome)
 */
export const isAllowedImageFile = (file: File): boolean => {
  if (!file) return false;
  if (isGifFile(file)) return false;

  // P2d-20: when the browser gives BOTH a MIME type and an extension, both must be allowed (an .exe renamed
  // to .png, or a text file with an image MIME, is refused). When one of them is missing (some Android
  // browsers send an empty type), the other one decides.
  const rawMime = (file.type || "").toLowerCase().trim();
  // a generic type says nothing about the content, so the extension decides (same as an empty type)
  const mimeType = rawMime === "application/octet-stream" || rawMime === "binary/octet-stream" ? "" : rawMime;
  const fileName = file.name || "";
  const lastDotIndex = fileName.lastIndexOf(".");
  const ext =
    lastDotIndex !== -1
      ? fileName
          .slice(lastDotIndex + 1)
          .toLowerCase()
          .trim()
      : "";
  const mimeOk = mimeType ? ALLOWED_MIME_TYPES.includes(mimeType) : null;
  const extOk = ext ? ALLOWED_EXTENSIONS.includes(ext) : null;
  if (mimeOk === null && extOk === null) return false;
  return mimeOk !== false && extOk !== false;
};

/**
 * تحميل أبعاد مصدر الصورة مع دعم createImageBitmap كبديل رئيسي والرجوع إلى عنصر Image
 */
export const loadImageSource = async (file: File): Promise<ImageSource> => {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        width: bitmap.width,
        height: bitmap.height,
        drawToCanvas: (ctx, w, h) => {
          ctx.drawImage(bitmap, 0, 0, w, h);
        },
        close: () => {
          if (typeof bitmap.close === "function") {
            bitmap.close();
          }
        },
      };
    } catch {
      // Fallback to Image element if createImageBitmap fails
    }
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        drawToCanvas: (ctx, w, h) => {
          ctx.drawImage(img, 0, 0, w, h);
        },
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(tr("auto.518ec657")));
    };
    img.src = url;
  });
};

/**
 * فحص ما إذا كانت صورة PNG تحتوي على شفاهية (Alpha < 255)
 */
export const checkCanvasHasTransparency = (ctx: CanvasRenderingContext2D, width: number, height: number): boolean => {
  try {
    const imageData = ctx.getImageData(0, 0, width, height);
    const data = imageData.data;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] < 255) {
        return true;
      }
    }
  } catch {
    // Ignore error if context mock or security policy restricts getImageData
  }
  return false;
};

/**
 * تحويل عنصر Canvas إلى Blob بطريقة Promise
 */
export const canvasToBlob = (canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob> => {
  return new Promise((resolve, reject) => {
    if (typeof canvas.toBlob === "function") {
      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve(blob);
          } else {
            reject(new Error(tr("auto.2429fa83")));
          }
        },
        mimeType,
        quality,
      );
    } else {
      reject(new Error(tr("auto.1c5a967d")));
    }
  });
};

/**
 * تغيير امتداد اسم الملف ليتطابق مع صيغة التصدير
 */
export const changeExtension = (filename: string, newExt: string): string => {
  const lastDot = filename.lastIndexOf(".");
  if (lastDot === -1) return `${filename}.${newExt}`;
  return `${filename.substring(0, lastDot)}.${newExt}`;
};

/**
 * تغيير حجم وضغط الصورة في المتصفح قبل رفعها
 */
export const processImageIfNeeded = async (file: File): Promise<File> => {
  const imageSource = await loadImageSource(file);
  const width = imageSource.width;
  const height = imageSource.height;
  const maxDim = Math.max(width, height);

  const ONE_MB = 1 * 1024 * 1024;
  const FOUR_MB = 4 * 1024 * 1024;

  // الشرط: عدم التغيير إذا كان حجم الملف <= 1 ميجابايت والضلع الأطول <= 1600 بكسل
  if (file.size <= ONE_MB && maxDim <= 1600) {
    if (imageSource.close) imageSource.close();
    return file;
  }

  // المحاولة الأولى: ضلع أطول 1600 بكسل كحد أقصى (بدون تكبير)
  let targetMaxSide = 1600;
  let scale = maxDim > targetMaxSide ? targetMaxSide / maxDim : 1;
  let targetWidth = Math.round(width * scale);
  let targetHeight = Math.round(height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext("2d");

  if (!ctx) {
    if (imageSource.close) imageSource.close();
    throw new Error(tr("auto.7fc11a51"));
  }

  imageSource.drawToCanvas(ctx, targetWidth, targetHeight);

  const fileName = file.name || "image";
  const lastDotIndex = fileName.lastIndexOf(".");
  const ext =
    lastDotIndex !== -1
      ? fileName
          .slice(lastDotIndex + 1)
          .toLowerCase()
          .trim()
      : "";
  const mimeType = (file.type || "").toLowerCase().trim();
  const isPng = mimeType === "image/png" || ext === "png";

  let exportMime = "image/jpeg";
  let exportQuality = 0.82;
  let exportExt = "jpg";

  if (isPng) {
    const hasTransparency = checkCanvasHasTransparency(ctx, targetWidth, targetHeight);
    if (hasTransparency) {
      exportMime = "image/webp";
      exportQuality = 0.85;
      exportExt = "webp";
    }
  }

  const blob = await canvasToBlob(canvas, exportMime, exportQuality);
  const newFilename = changeExtension(fileName, exportExt);
  let processedFile = new File([blob], newFilename, { type: blob.type || exportMime });

  // إذا كانت النتيجة لا تزال أكبر من 4 ميجابايت، تتم المحاولة مجدداً بضلع أطول 1200 وبجودة 0.6
  if (processedFile.size > FOUR_MB) {
    targetMaxSide = 1200;
    scale = maxDim > targetMaxSide ? targetMaxSide / maxDim : 1;
    targetWidth = Math.round(width * scale);
    targetHeight = Math.round(height * scale);

    const retryCanvas = document.createElement("canvas");
    retryCanvas.width = targetWidth;
    retryCanvas.height = targetHeight;
    const retryCtx = retryCanvas.getContext("2d");

    if (!retryCtx) {
      if (imageSource.close) imageSource.close();
      throw new Error(tr("auto.7fc11a51"));
    }

    imageSource.drawToCanvas(retryCtx, targetWidth, targetHeight);

    exportQuality = 0.6;
    const retryBlob = await canvasToBlob(retryCanvas, exportMime, exportQuality);
    processedFile = new File([retryBlob], newFilename, { type: retryBlob.type || exportMime });

    if (processedFile.size > FOUR_MB) {
      if (imageSource.close) imageSource.close();
      throw new Error(tr("auto.6c25a209"));
    }
  }

  if (imageSource.close) imageSource.close();
  return processedFile;
};

/**
 * رفع صورة إلى السيرفر (POST /api/v1/upload/image - multipart)
 * Field name strictly "file", allowed MIME: image/jpeg, image/png, image/webp.
 * Content-Type header is explicitly set to undefined for this request so Axios/browser populates the multipart boundary header automatically.
 */
export const uploadImageDetailed = async (file: File): Promise<UploadImageResponse> => {
  if (!file) {
    throw new Error(tr("auto.fa729293"));
  }

  if (isGifFile(file)) {
    throw new Error(tr("auto.907bc333"));
  }

  // Server limit is 4MB (Vercel rejects larger request bodies).
  if (file.size > 4 * 1024 * 1024) {
    throw new Error(tr("auto.f685d75f"));
  }

  if (!isAllowedImageFile(file)) {
    throw new Error(tr("auto.591e069a"));
  }

  const fileToUpload = await processImageIfNeeded(file);

  const formData = new FormData();
  formData.append("file", fileToUpload, fileToUpload.name);

  try {
    const response = await apiClient.post("/api/v1/upload/image", formData, {
      headers: {
        "Content-Type": undefined,
      },
    });

    const data = response.data;
    if (data && typeof data === "object") {
      const url = data.url || data.imageUrl || data.data?.url || data.data?.imageUrl || data.secure_url || "";
      const publicId = data.publicId || data.public_id || data.data?.publicId || data.data?.public_id;
      return {
        url,
        publicId,
        public_id: publicId,
        ...data,
      };
    }
    if (typeof data === "string") {
      return { url: data };
    }

    throw new Error(tr("auto.e9dc5e74"));
  } catch (err: unknown) {
    const errObj = err as {
      response?: { status?: number; data?: { message?: string; error?: string } };
      request?: unknown;
    };
    const status = errObj?.response?.status;
    console.error("تعذر رفع الصورة:", logSafe(err));
    if (status === 413) {
      throw new Error(tr("auto.f685d75f"), { cause: err });
    }
    if (!errObj?.response && errObj?.request) {
      throw new Error(tr("auto.7afd8c76"), { cause: err });
    }
    const errorMsg =
      errObj?.response?.data?.message ||
      errObj?.response?.data?.error ||
      (err instanceof Error ? err.message : tr("auto.ddd943df"));
    throw new Error(errorMsg, { cause: err });
  }
};

/**
 * رفع صورة إلى السيرفر وإرجاع الرابط فقط (POST /api/v1/upload/image - multipart)
 */
export const uploadImage = async (file: File): Promise<string> => {
  const res = await uploadImageDetailed(file);
  return res.url;
};

export const MAX_VIDEO_BYTES = 4 * 1024 * 1024;
const ALLOWED_VIDEO_TYPES = ["video/mp4", "video/webm"];

/** فيديو MP4 أو WEBM بس */
export const isAllowedVideoFile = (file: File): boolean => {
  // P2d-20: same rule as images: both must agree when both are present
  const vMime = file.type === "application/octet-stream" || file.type === "binary/octet-stream" ? "" : file.type;
  const mimeOk = vMime ? ALLOWED_VIDEO_TYPES.includes(vMime) : null;
  const extOk = /\.[^.]+$/.test(file.name || "") ? /\.(mp4|webm)$/i.test(file.name) : null;
  if (mimeOk === null && extOk === null) return false;
  return mimeOk !== false && extOk !== false;
};

/**
 * رفع فيديو قصير للبنر (POST /api/v1/upload/video - multipart) وإرجاع الرابط.
 */
export const uploadVideo = async (file: File): Promise<string> => {
  if (!file || !isAllowedVideoFile(file)) {
    throw new Error(tr("media.videoTypeError"));
  }
  if (file.size > MAX_VIDEO_BYTES) {
    throw new Error(tr("media.videoSizeError"));
  }

  const formData = new FormData();
  formData.append("file", file, file.name);

  try {
    const response = await apiClient.post("/api/v1/upload/video", formData, {
      headers: { "Content-Type": undefined },
    });
    const data = response.data;
    const url =
      (data && typeof data === "object" && (data.url || data.secure_url || data.data?.url)) ||
      (typeof data === "string" ? data : "");
    if (!url) throw new Error(tr("media.videoUploadFailed"));
    return url;
  } catch (err: unknown) {
    const errObj = err as {
      response?: { status?: number; data?: { message?: string | string[]; error?: string } };
    };
    if (errObj?.response?.status === 413) throw new Error(tr("media.videoSizeError"), { cause: err });
    const raw = errObj?.response?.data?.message ?? errObj?.response?.data?.error;
    const msg = Array.isArray(raw) ? raw.join(", ") : raw;
    throw new Error(msg || (err instanceof Error ? err.message : tr("media.videoUploadFailed")), { cause: err });
  }
};

export default {
  isAllowedImageFile,
  isAllowedVideoFile,
  uploadVideo,
  isGifFile,
  processImageIfNeeded,
  uploadImage,
  uploadImageDetailed,
};
