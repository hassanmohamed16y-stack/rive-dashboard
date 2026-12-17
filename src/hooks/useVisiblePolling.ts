import { useEffect, useRef } from "react";

export interface PollingOptions {
  /** extra delay cap after repeated failures (default 5 minutes) */
  maxBackoffMs?: number;
  /** stop polling altogether (for example when the user may not see the data) */
  disabled?: boolean;
}

/** Next wait: the normal interval while things work, doubled for each consecutive failure up to the cap. Exported for tests. */
export const nextDelay = (intervalMs: number, failures: number, maxBackoffMs = 300_000): number =>
  failures <= 0 ? intervalMs : Math.min(intervalMs * 2 ** failures, Math.max(maxBackoffMs, intervalMs));

/**
 * D2: runs `task` now and then every `intervalMs`, but never while the tab is hidden (it runs once when the tab becomes visible again),
 * and with exponential backoff while `task` fails (returns false or throws). One timer at a time, cleaned up on unmount.
 */
export function useVisiblePolling(
  task: () => Promise<boolean | void>,
  intervalMs: number,
  options: PollingOptions = {},
): void {
  const taskRef = useRef(task);
  useEffect(() => {
    taskRef.current = task;
  });
  const { maxBackoffMs, disabled } = options;

  useEffect(() => {
    if (disabled) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let failures = 0;
    let stopped = false;

    const clear = () => {
      if (timer) clearTimeout(timer);
      timer = null;
    };
    const schedule = () => {
      clear();
      if (stopped || document.hidden) return; // hidden: wait for visibilitychange
      timer = setTimeout(run, nextDelay(intervalMs, failures, maxBackoffMs));
    };
    const run = async () => {
      clear();
      if (stopped || document.hidden) return;
      try {
        const ok = await taskRef.current();
        failures = ok === false ? failures + 1 : 0;
      } catch {
        failures += 1;
      }
      schedule();
    };
    const onVisibility = () => {
      if (document.hidden) clear();
      else void run();
    };

    void run();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stopped = true;
      clear();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [intervalMs, maxBackoffMs, disabled]);
}
