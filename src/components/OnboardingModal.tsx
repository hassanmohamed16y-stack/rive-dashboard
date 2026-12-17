import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  BarChart3,
  Users,
  Package,
  ShoppingCart,
  CreditCard,
  Tag,
  Settings,
  ChevronRight,
  ChevronLeft,
  X,
  CheckCircle2,
  Compass,
} from "lucide-react";

interface OnboardingModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({ isOpen, onClose }) => {
  const { t, i18n } = useTranslation();
  const [activeStep, setActiveStep] = useState(0);

  if (!isOpen) return null;

  const isRtl = i18n.language?.startsWith("ar");

  const steps = [
    { key: "stats", icon: BarChart3 },
    { key: "customers", icon: Users },
    { key: "products", icon: Package },
    { key: "orders", icon: ShoppingCart },
    { key: "payments", icon: CreditCard },
    { key: "coupons", icon: Tag },
    { key: "settings", icon: Settings },
  ];

  const currentItem = steps[activeStep];
  const StepIcon = currentItem.icon;

  const handleNext = () => {
    if (activeStep < steps.length - 1) {
      setActiveStep((prev) => prev + 1);
    } else {
      onClose();
    }
  };

  const handlePrev = () => {
    if (activeStep > 0) {
      setActiveStep((prev) => prev - 1);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs">
      <div className="bg-surface dark:bg-slate-900 rounded-2xl shadow-xl max-w-xl w-full overflow-hidden border border-slate-200 dark:border-slate-800 flex flex-col max-h-[90vh] text-charcoal dark:text-slate-100">
        <div className="p-5 border-b border-slate-100 flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-ivory text-charcoal border border-slate-200 flex items-center justify-center shrink-0">
              <Compass className="w-5 h-5 text-gold" />
            </div>
            <div>
              <h2 className="font-heading font-bold text-lg text-charcoal dark:text-white leading-tight">
                {t("onboarding.title")}
              </h2>
              <p className="text-xs text-warm-gray mt-0.5">{t("onboarding.subtitle")}</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1 rounded-lg text-warm-gray hover:text-charcoal transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 pt-4 pb-2 border-b border-slate-100 bg-ivory overflow-x-auto">
          <div className="flex items-center justify-between gap-1.5 min-w-max">
            {steps.map((step, idx) => {
              const IconComp = step.icon;
              const isCurrent = idx === activeStep;

              return (
                <button
                  key={step.key}
                  onClick={() => setActiveStep(idx)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition-all ${
                    isCurrent ? "bg-charcoal text-white font-bold" : "bg-surface text-warm-gray hover:text-charcoal"
                  }`}
                >
                  <IconComp className="w-3.5 h-3.5" />
                  <span>{t(`onboarding.items.${step.key}.title`)}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-6 overflow-y-auto flex-1 flex flex-col justify-center">
          <div className="p-6 rounded-2xl border border-slate-200 bg-ivory text-center flex flex-col items-center gap-4">
            <div className="w-16 h-16 rounded-full bg-charcoal text-gold flex items-center justify-center">
              <StepIcon className="w-8 h-8" />
            </div>

            <span className="px-3 py-1 rounded-full text-xs font-bold bg-gold/20 text-charcoal">
              {t("onboarding.stepCounter", { current: activeStep + 1, total: steps.length })}
            </span>

            <div>
              <h3 className="font-heading text-xl font-bold text-charcoal dark:text-white mb-2">
                {t(`onboarding.items.${currentItem.key}.title`)}
              </h3>
              <p className="text-xs text-warm-gray leading-relaxed max-w-md mx-auto">
                {t(`onboarding.items.${currentItem.key}.desc`)}
              </p>
            </div>
          </div>
        </div>

        <div className="p-4 bg-ivory border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <button onClick={onClose} className="font-medium text-warm-gray hover:text-charcoal">
            {t("onboarding.skip")}
          </button>

          <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
            {activeStep > 0 && (
              <button onClick={handlePrev} className="btn-secondary text-xs flex items-center gap-1">
                {isRtl ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
                <span>{t("onboarding.previous")}</span>
              </button>
            )}

            <button onClick={handleNext} className="btn-primary text-xs flex items-center gap-2">
              {activeStep === steps.length - 1 ? (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{t("onboarding.finish")}</span>
                </>
              ) : (
                <>
                  <span>{t("onboarding.next")}</span>
                  {isRtl ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default OnboardingModal;
