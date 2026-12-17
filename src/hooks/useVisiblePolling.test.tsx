import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { nextDelay, useVisiblePolling } from "./useVisiblePolling";

const setHidden = (hidden: boolean) => {
  Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
  document.dispatchEvent(new Event("visibilitychange"));
};

describe("D2 useVisiblePolling", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    setHidden(false);
  });
  afterEach(() => {
    vi.useRealTimers();
    setHidden(false);
  });

  it("nextDelay: the normal interval, then doubling per failure, capped", () => {
    expect(nextDelay(60_000, 0)).toBe(60_000);
    expect(nextDelay(60_000, 1)).toBe(120_000);
    expect(nextDelay(60_000, 2)).toBe(240_000);
    expect(nextDelay(60_000, 3)).toBe(300_000);
    expect(nextDelay(60_000, 20)).toBe(300_000);
    expect(nextDelay(600_000, 2)).toBe(600_000); // the cap never goes below the interval
  });

  it("runs now, then on every interval", async () => {
    const task = vi.fn().mockResolvedValue(true);
    renderHook(() => useVisiblePolling(task, 1000));
    await act(async () => {});
    expect(task).toHaveBeenCalledTimes(1);
    await act(async () => void vi.advanceTimersByTime(1000));
    expect(task).toHaveBeenCalledTimes(2);
    await act(async () => void vi.advanceTimersByTime(1000));
    expect(task).toHaveBeenCalledTimes(3);
  });

  it("does not poll while the tab is hidden and refreshes once when it is visible again", async () => {
    const task = vi.fn().mockResolvedValue(true);
    renderHook(() => useVisiblePolling(task, 1000));
    await act(async () => {});
    expect(task).toHaveBeenCalledTimes(1);
    act(() => setHidden(true));
    await act(async () => void vi.advanceTimersByTime(10_000));
    expect(task).toHaveBeenCalledTimes(1);
    act(() => setHidden(false));
    await act(async () => {});
    expect(task).toHaveBeenCalledTimes(2);
  });

  it("backs off while the task fails and recovers after a success", async () => {
    const task = vi.fn().mockResolvedValueOnce(false).mockRejectedValueOnce(new Error("x")).mockResolvedValue(true);
    renderHook(() => useVisiblePolling(task, 1000));
    await act(async () => {});
    expect(task).toHaveBeenCalledTimes(1); // failed: next wait 2000
    await act(async () => void vi.advanceTimersByTime(1999));
    expect(task).toHaveBeenCalledTimes(1);
    await act(async () => void vi.advanceTimersByTime(1));
    expect(task).toHaveBeenCalledTimes(2); // threw: next wait 4000
    await act(async () => void vi.advanceTimersByTime(3999));
    expect(task).toHaveBeenCalledTimes(2);
    await act(async () => void vi.advanceTimersByTime(1));
    expect(task).toHaveBeenCalledTimes(3); // ok: back to 1000
    await act(async () => void vi.advanceTimersByTime(1000));
    expect(task).toHaveBeenCalledTimes(4);
  });

  it("stops on unmount and when disabled", async () => {
    const task = vi.fn().mockResolvedValue(true);
    const { unmount } = renderHook(() => useVisiblePolling(task, 1000));
    await act(async () => {});
    unmount();
    await act(async () => void vi.advanceTimersByTime(5000));
    expect(task).toHaveBeenCalledTimes(1);
    const off = vi.fn().mockResolvedValue(true);
    renderHook(() => useVisiblePolling(off, 1000, { disabled: true }));
    await act(async () => void vi.advanceTimersByTime(5000));
    expect(off).not.toHaveBeenCalled();
  });
});
