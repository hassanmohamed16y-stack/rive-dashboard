import React, { useId, useState } from "react";
import { Film, ImageIcon, Loader2, Trash2, Upload } from "lucide-react";
import { tr } from "../i18n/tr";
import { isAllowedImageFile, isAllowedVideoFile, uploadImage, uploadVideo } from "../api/uploadApi";

interface MediaUploadFieldProps {
  kind: "video" | "image";
  label: string;
  hint?: string;
  value: string;
  onChange: (url: string) => void;
  onError?: (message: string) => void;
  onUploaded?: (message: string) => void;
  disabled?: boolean;
  /** شكل المعاينة: رأسي للموبايل، عرضي للكمبيوتر */
  previewShape?: "portrait" | "landscape";
}

/**
 * حقل رفع صورة أو فيديو مع معاينة وزرار حذف. الرابط بيتحفظ مع الفورم اللي حوالين الحقل.
 */
const MediaUploadField: React.FC<MediaUploadFieldProps> = ({
  kind,
  label,
  hint,
  value,
  onChange,
  onError,
  onUploaded,
  disabled,
  previewShape = "landscape",
}) => {
  const inputId = useId();
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState("");

  const isVideo = kind === "video";
  const accept = isVideo ? "video/mp4,video/webm" : "image/jpeg,image/png,image/webp";

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const allowed = isVideo ? isAllowedVideoFile(file) : isAllowedImageFile(file);
    if (!allowed) {
      const msg = tr(isVideo ? "media.videoTypeError" : "media.imageTypeError");
      setError(msg);
      onError?.(msg);
      return;
    }

    setError("");
    setIsUploading(true);
    try {
      const url = isVideo ? await uploadVideo(file) : await uploadImage(file);
      if (!url) throw new Error(tr(isVideo ? "media.videoUploadFailed" : "media.imageUploadFailed"));
      onChange(url);
      onUploaded?.(tr(isVideo ? "media.videoUploaded" : "media.imageUploaded"));
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : tr(isVideo ? "media.videoUploadFailed" : "media.imageUploadFailed");
      setError(msg);
      onError?.(msg);
    } finally {
      setIsUploading(false);
    }
  };

  const previewClass = previewShape === "portrait" ? "aspect-[9/16] w-28" : "aspect-video w-48";

  return (
    <div className="space-y-2" data-testid={`media-field-${kind}`}>
      <label htmlFor={inputId} className="block font-bold text-[#5A3E2B] dark:text-[#F3EDE7] text-sm">
        {label}
      </label>
      {hint && <p className="text-[11px] text-[#786556] leading-relaxed">{hint}</p>}

      {value ? (
        <div className="flex items-end gap-3">
          <div
            className={`${previewClass} overflow-hidden rounded-lg border border-[#EFE5DC] bg-black/5 dark:border-slate-700`}
          >
            {isVideo ? (
              <video
                src={value}
                muted
                loop
                autoPlay
                playsInline
                className="h-full w-full object-cover"
                aria-label={label}
              />
            ) : (
              <img src={value} alt={label} className="h-full w-full object-cover" />
            )}
          </div>
          <button
            type="button"
            onClick={() => onChange("")}
            disabled={disabled || isUploading}
            className="btn-secondary text-xs flex items-center gap-1.5 py-2 px-3 text-red-600"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{tr(isVideo ? "media.removeVideo" : "media.removeImage")}</span>
          </button>
        </div>
      ) : (
        <div className="flex h-16 w-48 items-center justify-center rounded-lg border border-dashed border-[#EFE5DC] text-[#C9A27E] dark:border-slate-700">
          {isVideo ? <Film className="w-5 h-5" /> : <ImageIcon className="w-5 h-5" />}
        </div>
      )}

      <label
        className={`cursor-pointer btn-secondary text-xs flex items-center gap-2 py-2 px-3 w-fit ${
          disabled || isUploading ? "opacity-60 pointer-events-none" : ""
        }`}
      >
        {isUploading ? <Loader2 className="w-4 h-4 animate-spin text-[#C9A27E]" /> : <Upload className="w-4 h-4" />}
        <span>
          {isUploading
            ? tr(isVideo ? "media.uploadingVideo" : "media.uploadingImage")
            : tr(isVideo ? "media.uploadVideo" : "media.uploadImage")}
        </span>
        <input
          id={inputId}
          type="file"
          accept={accept}
          onChange={handleFile}
          disabled={disabled || isUploading}
          className="hidden"
        />
      </label>

      {error && <p className="text-[11px] font-bold text-red-600">{error}</p>}
    </div>
  );
};

export default MediaUploadField;
