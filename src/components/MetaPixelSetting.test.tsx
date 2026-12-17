import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import "../i18n/i18n";
import { MetaPixelSetting, metaPixelProblem } from "./MetaPixelSetting";

describe("MetaPixelSetting", () => {
  it("keeps digits only and passes the number up", () => {
    const onChange = vi.fn();
    render(<MetaPixelSetting settings={{}} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("رقم البيكسل"), { target: { value: " 1234 5678-9012 3456 " } });
    expect(onChange).toHaveBeenCalledWith({ metaPixelId: "1234567890123456" });
  });

  it("empty is fine (pixel off); a short number is refused before saving", () => {
    expect(metaPixelProblem({})).toBeNull();
    expect(metaPixelProblem({ metaPixelId: "" })).toBeNull();
    expect(metaPixelProblem({ metaPixelId: "1234567890123456" })).toBeNull();
    expect(metaPixelProblem({ metaPixelId: "12345" })).toMatch(/أرقام/);
  });
});
