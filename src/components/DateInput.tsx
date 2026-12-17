import React from "react";
import { CalendarDays } from "lucide-react";
import { tr } from "../i18n/tr";

type DateInputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> & {
  type?: "date" | "datetime-local";
};

/**
 * Native date inputs show a garbled (letters reversed) placeholder on Arabic Android Chrome.
 * While empty we hide the native text and show our own readable placeholder instead.
 */
const DateInput: React.FC<DateInputProps> = ({ type = "date", className = "", ...rest }) => {
  const isEmpty = !rest.value;
  const placeholder = type === "date" ? tr("auto.c3585165") : tr("auto.c69ad6a3");
  return (
    <div className="relative w-full">
      <input {...rest} type={type} className={`${className} ${isEmpty ? "date-input-empty" : ""}`.trim()} />
      <CalendarDays
        aria-hidden="true"
        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-warm-gray/70"
      />
      {isEmpty && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-xs text-warm-gray/70"
        >
          {placeholder}
        </span>
      )}
    </div>
  );
};

export default DateInput;
