import React from "react";
import { Crown, UserX, UserCheck, UserPlus } from "lucide-react";
import type { CustomerCategoryInfo } from "../utils/customerUtils";
import { tr } from "../i18n/tr";

interface CustomerBadgeProps {
  category: CustomerCategoryInfo;
  showIcon?: boolean;
  className?: string;
}

/**
 * شارة تصنيف العميل
 */
export const CustomerBadge: React.FC<CustomerBadgeProps> = ({ category, showIcon = true, className = "" }) => {
  const getIcon = () => {
    switch (category.iconName) {
      case "Crown":
        return <Crown className="w-3.5 h-3.5 shrink-0" />;
      case "Sparkles":
        return <UserPlus className="w-3.5 h-3.5 shrink-0" />;
      case "UserX":
        return <UserX className="w-3.5 h-3.5 shrink-0" />;
      case "UserCheck":
      default:
        return <UserCheck className="w-3.5 h-3.5 shrink-0" />;
    }
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border transition-colors ${category.badgeBg} ${category.textColor} ${category.borderColor} ${className}`}
      title={tr("auto.bbe7ae16", { v0: category.label })}
    >
      {showIcon && getIcon()}
      <span>{category.label}</span>
    </span>
  );
};

export default CustomerBadge;
