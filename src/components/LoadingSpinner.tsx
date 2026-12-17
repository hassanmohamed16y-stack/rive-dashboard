import React from "react";
import { Loader2 } from "lucide-react";
import { tr } from "../i18n/tr";

interface LoadingSpinnerProps {
  fullScreen?: boolean;
  message?: string;
}

/**
 * مؤشر التحميل
 */
export const LoadingSpinner: React.FC<LoadingSpinnerProps> = ({
  fullScreen = false,
  message = tr("auto.95ec5bbc"),
}) => {
  if (fullScreen) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-900/40 backdrop-blur-sm transition-opacity">
        <div className="bg-white p-6 rounded-2xl shadow-xl flex flex-col items-center gap-3">
          <Loader2 className="w-10 h-10 text-indigo-600 animate-spin" />
          {message && <p className="text-sm font-medium text-slate-700">{message}</p>}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center py-8 gap-2">
      <Loader2 className="w-8 h-8 text-indigo-600 animate-spin" />
      {message && <p className="text-xs font-medium text-slate-500">{message}</p>}
    </div>
  );
};

export default LoadingSpinner;
