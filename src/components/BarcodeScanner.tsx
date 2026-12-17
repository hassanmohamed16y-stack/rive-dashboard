import React, { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { X } from "lucide-react";

type Detector = { detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue: string }>> };
type DetectorCtor = new (options?: { formats?: string[] }) => Detector;

export const isBarcodeScanSupported = (): boolean =>
  typeof window !== "undefined" && "BarcodeDetector" in window && Boolean(navigator.mediaDevices?.getUserMedia);

/** Camera barcode / QR scanner (Chrome on Android and some desktops). Calls onDetected once. */
export const BarcodeScanner: React.FC<{ onDetected: (code: string) => void; onClose: () => void }> = ({
  onDetected,
  onClose,
}) => {
  const { t } = useTranslation();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let stopped = false;

    const stop = () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };

    (async () => {
      try {
        const Ctor = (window as unknown as { BarcodeDetector: DetectorCtor }).BarcodeDetector;
        const detector = new Ctor({ formats: ["ean_13", "ean_8", "code_128", "code_39", "upc_a", "upc_e", "qr_code"] });
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        if (stopped) return stop();
        const video = videoRef.current;
        if (!video) return stop();
        video.srcObject = stream;
        await video.play();
        const tick = async () => {
          if (stopped) return;
          try {
            const codes = await detector.detect(video);
            const value = codes.find((c) => c.rawValue)?.rawValue;
            if (value) {
              stop();
              onDetected(value.trim());
              return;
            }
          } catch {
            /* keep trying */
          }
          timer = setTimeout(() => void tick(), 300);
        };
        void tick();
      } catch {
        setError(t("appStock.cameraFailed"));
        stop();
      }
    })();

    return stop;
  }, [onDetected, t]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("appStock.scan")}
      className="fixed inset-0 z-[90] bg-black/80 flex items-center justify-center p-4"
    >
      <div className="bg-surface dark:bg-slate-900 rounded-2xl p-4 w-full max-w-md space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-sm font-bold text-charcoal dark:text-white">{t("appStock.scanHint")}</p>
          <button type="button" onClick={onClose} aria-label={t("appStock.close")} className="p-1">
            <X className="w-5 h-5" />
          </button>
        </div>
        {error ? (
          <p className="text-xs text-burgundy">{error}</p>
        ) : (
          <video ref={videoRef} className="w-full rounded-xl bg-black aspect-video object-cover" muted playsInline />
        )}
      </div>
    </div>
  );
};

export default BarcodeScanner;
