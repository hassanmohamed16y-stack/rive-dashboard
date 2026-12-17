import React, { useState } from "react";
import { Send, X, Mail, MessageSquare } from "lucide-react";
import { useToast } from "./Toast";
import { sendCustomerEmail } from "../api/customersApi";
import { getApiErrorMessage } from "../utils/apiUtils";
import LoadingSpinner from "./LoadingSpinner";
import { tr } from "../i18n/tr";

interface SendMessageModalProps {
  isOpen: boolean;
  customerId: string;
  customerName: string;
  customerEmail: string;
  onClose: () => void;
  onSuccess?: () => void;
}

export const SendMessageModal: React.FC<SendMessageModalProps> = ({
  isOpen,
  customerId,
  customerName,
  customerEmail,
  onClose,
  onSuccess,
}) => {
  const { showError, showSuccess } = useToast();
  const [activeChannel, setActiveChannel] = useState<"email" | "whatsapp">("email");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const trimmedSubject = subject.trim();
  const trimmedMessage = message.trim();

  const isSubjectValid = trimmedSubject.length >= 1 && trimmedSubject.length <= 150;
  const isMessageValid = trimmedMessage.length >= 1 && trimmedMessage.length <= 5000;
  const isValid = isSubjectValid && isMessageValid && activeChannel === "email";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!isSubjectValid) {
      if (!trimmedSubject) {
        showError(tr("auto.7803687e"));
      } else if (trimmedSubject.length > 150) {
        showError(tr("auto.9b778eba"));
      }
      return;
    }

    if (!isMessageValid) {
      if (!trimmedMessage) {
        showError(tr("auto.b77f1678"));
      } else if (trimmedMessage.length > 5000) {
        showError(tr("auto.85a0d3d1"));
      }
      return;
    }

    if (!customerId) {
      showError(tr("auto.eda3b893"));
      return;
    }

    setIsSubmitting(true);
    try {
      await sendCustomerEmail(customerId, {
        subject: trimmedSubject,
        message: trimmedMessage,
      });

      showSuccess(tr("auto.ec385f68"));
      setSubject("");
      setMessage("");
      if (onSuccess) onSuccess();
      onClose();
    } catch (err: unknown) {
      let customMessage: string | undefined;

      if (err && typeof err === "object" && "response" in err) {
        const response = (err as { response?: { status?: number; data?: { message?: string } } }).response;
        if (response?.status === 503) {
          customMessage = tr("auto.659a7b3e");
        } else if (response?.status === 502) {
          customMessage = tr("auto.e6d562c4");
        }
      }

      const errorMessage = getApiErrorMessage(err, customMessage || tr("auto.5e33df4b"));
      showError(errorMessage);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs text-charcoal dark:text-slate-100">
      <div
        className="bg-surface dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-ivory dark:bg-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-charcoal text-gold flex items-center justify-center shrink-0">
              <Mail className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-heading font-bold text-base text-charcoal dark:text-white">{tr("auto.91b0db99")}</h3>
              <p className="text-xs text-warm-gray">
                {tr("auto.b53e3d51")}{" "}
                <span className="font-bold text-charcoal dark:text-slate-200">{customerName}</span> ({customerEmail})
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1 rounded-lg text-warm-gray hover:text-charcoal transition-colors"
            title={tr("auto.5bf826c5")}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Channel Selection Tabs */}
        <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveChannel("email")}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors ${
              activeChannel === "email"
                ? "bg-charcoal text-gold shadow-xs"
                : "bg-ivory dark:bg-slate-800 text-warm-gray hover:text-charcoal"
            }`}
          >
            <Mail className="w-4 h-4" />
            <span>{tr("auto.e4c34ca2")}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveChannel("whatsapp")}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors ${
              activeChannel === "whatsapp"
                ? "bg-charcoal text-gold shadow-xs"
                : "bg-ivory dark:bg-slate-800 text-warm-gray hover:text-charcoal"
            }`}
          >
            <MessageSquare className="w-4 h-4" />
            <span>{tr("auto.ac786776")}</span>
          </button>
        </div>

        {activeChannel === "whatsapp" ? (
          <div className="p-8 text-center space-y-3">
            <MessageSquare className="w-10 h-10 text-warm-gray mx-auto opacity-50" />
            <p className="text-xs font-bold text-charcoal dark:text-slate-200">{tr("auto.5c43be5f")}</p>
            <p className="text-xs text-warm-gray max-w-sm mx-auto">{tr("auto.967156b1")}</p>
            <button type="button" onClick={() => setActiveChannel("email")} className="btn-secondary text-xs mt-2">
              {tr("auto.94a72077")}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto text-xs">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block font-medium text-warm-gray">{tr("auto.35050434")}</label>
                <span
                  className={`text-[10px] font-mono ${subject.length > 150 ? "text-red-600 font-bold" : "text-warm-gray"}`}
                >
                  {subject.length}/150
                </span>
              </div>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                maxLength={150}
                placeholder={tr("auto.ef00f22a")}
                disabled={isSubmitting}
                className="w-full px-3.5 py-2.5 bg-ivory dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-charcoal dark:text-slate-100 focus:outline-none focus:border-gold disabled:opacity-60"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block font-medium text-warm-gray">{tr("auto.47eb5fa2")}</label>
                <span
                  className={`text-[10px] font-mono ${message.length > 5000 ? "text-red-600 font-bold" : "text-warm-gray"}`}
                >
                  {message.length}/5000
                </span>
              </div>
              <textarea
                rows={6}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                maxLength={5000}
                placeholder={tr("auto.24c7df2f")}
                disabled={isSubmitting}
                className="w-full px-3.5 py-2.5 bg-ivory dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-charcoal dark:text-slate-100 focus:outline-none focus:border-gold resize-none disabled:opacity-60"
              />
            </div>

            <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-slate-100 dark:border-slate-800">
              <button type="button" onClick={onClose} disabled={isSubmitting} className="btn-secondary text-xs">
                {tr("auto.e776b020")}
              </button>
              <button
                type="submit"
                disabled={!isValid || isSubmitting}
                className="btn-primary text-xs flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSubmitting ? (
                  <>
                    <LoadingSpinner />
                    <span>{tr("auto.b303cc20")}</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>{tr("auto.58752759")}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default SendMessageModal;
