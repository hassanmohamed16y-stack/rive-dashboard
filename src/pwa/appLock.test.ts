import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import * as appLock from "./appLock";
import AppLockGate from "../components/AppLockGate";

describe("app lock", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it("stores and clears the lock settings", () => {
    expect(appLock.getAppLock()).toBeNull();
    appLock.saveAppLock({ credentialId: "AQID", lockAfterMinutes: 15 });
    expect(appLock.getAppLock()).toEqual({ credentialId: "AQID", lockAfterMinutes: 15 });
    appLock.saveAppLock(null);
    expect(appLock.getAppLock()).toBeNull();
  });

  it("is not shown when the lock is off", () => {
    render(React.createElement(AppLockGate, { onLogout: () => undefined }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("covers the app until the device check passes", async () => {
    appLock.saveAppLock({ credentialId: "AQID", lockAfterMinutes: 5 });
    const unlock = vi.spyOn(appLock, "unlockWithDevice").mockResolvedValue(true);
    render(React.createElement(AppLockGate, { onLogout: () => undefined }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(unlock).toHaveBeenCalledTimes(1);
  });

  it("stays locked when the check fails", async () => {
    appLock.saveAppLock({ credentialId: "AQID", lockAfterMinutes: 5 });
    vi.spyOn(appLock, "unlockWithDevice").mockResolvedValue(false);
    render(React.createElement(AppLockGate, { onLogout: () => undefined }));
    await waitFor(() => expect(appLock.unlockWithDevice).toHaveBeenCalled());
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});
