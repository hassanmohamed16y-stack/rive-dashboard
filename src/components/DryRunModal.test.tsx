import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import React from "react";
import DryRunModal from "./DryRunModal";

describe("DryRunModal Component", () => {
  it("does not render when isOpen is false", () => {
    render(
      <DryRunModal
        isOpen={false}
        title="تغيير الحالة"
        description="معاينة التغيير"
        affectedCount={2}
        itemsPreview={[]}
        onConfirm={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.queryByText("تغيير الحالة")).not.toBeInTheDocument();
  });

  it("renders preview items and triggers onConfirm on button click", () => {
    const handleConfirm = vi.fn();
    const handleClose = vi.fn();

    render(
      <DryRunModal
        isOpen={true}
        title="معاينة التغيير الجماعي"
        description="سيتم تعديل سعر منتجين"
        affectedCount={2}
        itemsPreview={[
          { id: "1", name: "قميص قطني", oldValue: "100 ج.م", newValue: "120 ج.م" },
          { id: "2", name: "حذاء رياضي", oldValue: "200 ج.م", newValue: "240 ج.م" },
        ]}
        onConfirm={handleConfirm}
        onClose={handleClose}
      />,
    );

    expect(screen.getByText("معاينة التغيير الجماعي")).toBeInTheDocument();
    expect(screen.getByText("قميص قطني")).toBeInTheDocument();
    expect(screen.getByText("حذاء رياضي")).toBeInTheDocument();

    const confirmButton = screen.getByText("تأكيد التنفيذ الفعلي");
    fireEvent.click(confirmButton);
    expect(handleConfirm).toHaveBeenCalledTimes(1);
  });
});
