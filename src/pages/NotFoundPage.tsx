import React from "react";
import { Link } from "react-router-dom";
import { AlertCircle, Home } from "lucide-react";
import { tr } from "../i18n/tr";

export const NotFoundPage: React.FC = () => {
  return (
    <div className="min-h-screen bg-ivory dark:bg-[#121212] flex items-center justify-center p-4 text-center">
      <div className="max-w-md w-full bg-surface dark:bg-slate-900 rounded-2xl p-8 shadow-md border border-slate-200/80 dark:border-slate-800 flex flex-col items-center">
        <div className="w-16 h-16 bg-burgundy/10 text-burgundy rounded-full flex items-center justify-center mb-4">
          <AlertCircle className="w-10 h-10" />
        </div>
        <h1 className="font-heading text-5xl font-bold text-charcoal dark:text-white mb-2">404</h1>
        <h2 className="font-heading text-lg font-bold text-charcoal dark:text-slate-200 mb-2">{tr("auto.7299fd5c")}</h2>
        <p className="text-xs text-warm-gray dark:text-slate-400 mb-6 leading-relaxed">{tr("auto.7972fc1a")}</p>
        <Link to="/dashboard" className="btn-primary text-xs flex items-center justify-center gap-2 py-3 px-6">
          <Home className="w-4 h-4" />
          {tr("auto.abb3298f")}
        </Link>
      </div>
    </div>
  );
};

export default NotFoundPage;
