import React from "react";

export type StatusType =
  | "paid"
  | "Paid"
  | "مدفوع"
  | "completed"
  | "Completed"
  | "مكتمل"
  | "shipped"
  | "Shipped"
  | "تم الشحن"
  | "pending"
  | "Pending"
  | "قيد الانتظار"
  | "cancelled"
  | "Cancelled"
  | "ملغي"
  | "failed"
  | "Failed"
  | "فشل"
  | string;

interface StatusBadgeProps {
  status: StatusType;
  label?: string;
  className?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, label, className = "" }) => {
  const normalized = (status || "").toString().toLowerCase();

  let bgClass = "bg-[#C99A2E]/15 text-[#9A7420] border-[#C99A2E]/30 dark:bg-[#C99A2E]/20 dark:text-[#E6C265]";
  let dotClass = "bg-[#C99A2E]";

  // P2d-2: negatives first. "inactive" contains "active", "unpaid" contains "paid".
  const isNegativeActivity =
    /(^|[^a-z])(in|un|not[_ -]?)(active|paid)/.test(normalized) ||
    normalized.includes("غير نشط") ||
    normalized.includes("غير مدفوع");

  if (isNegativeActivity) {
    bgClass = "bg-[#A94438]/15 text-[#822E24] border-[#A94438]/30 dark:bg-[#A94438]/20 dark:text-[#D9786C]";
    dotClass = "bg-[#A94438]";
  } else if (
    normalized.includes("paid") ||
    normalized.includes("مدفوع") ||
    normalized.includes("completed") ||
    normalized.includes("مكتمل") ||
    normalized.includes("active") ||
    normalized.includes("نشط") ||
    normalized.includes("نجاح") ||
    normalized.includes("success")
  ) {
    bgClass = "bg-[#5E8C6A]/15 text-[#3D6346] border-[#5E8C6A]/30 dark:bg-[#5E8C6A]/20 dark:text-[#88B895]";
    dotClass = "bg-[#5E8C6A]";
  } else if (
    normalized.includes("shipped") ||
    normalized.includes("تم الشحن") ||
    normalized.includes("مشحون") ||
    normalized.includes("sent") ||
    normalized.includes("تم الإرسال")
  ) {
    bgClass = "bg-[#5B7A94]/15 text-[#3C576F] border-[#5B7A94]/30 dark:bg-[#5B7A94]/20 dark:text-[#88A9C4]";
    dotClass = "bg-[#5B7A94]";
  } else if (
    normalized.includes("cancelled") ||
    normalized.includes("ملغي") ||
    normalized.includes("canceled") ||
    normalized.includes("failed") ||
    normalized.includes("فشل") ||
    normalized.includes("inactive") ||
    normalized.includes("غير نشط") ||
    normalized.includes("expired") ||
    normalized.includes("منتهي")
  ) {
    bgClass = "bg-[#A94438]/15 text-[#822E24] border-[#A94438]/30 dark:bg-[#A94438]/20 dark:text-[#D9786C]";
    dotClass = "bg-[#A94438]";
  } else if (
    normalized.includes("pending") ||
    normalized.includes("معلق") ||
    normalized.includes("قيد الانتظار") ||
    normalized.includes("انتظار") ||
    normalized.includes("draft") ||
    normalized.includes("مسودة")
  ) {
    bgClass = "bg-[#C99A2E]/15 text-[#9A7420] border-[#C99A2E]/30 dark:bg-[#C99A2E]/20 dark:text-[#E6C265]";
    dotClass = "bg-[#C99A2E]";
  }

  const displayText = label || status;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border ${bgClass} ${className}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`} />
      <span>{displayText}</span>
    </span>
  );
};

export default StatusBadge;
