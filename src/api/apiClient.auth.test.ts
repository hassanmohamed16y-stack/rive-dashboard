/**
 * What the API client does with a cookie session: every request travels with credentials and the mode header; a change also carries
 * the CSRF value; 401 -> one refresh through the session route -> retry; a failed refresh ends the session; 403 is "not allowed",
 * never a logout or a refresh; a CSRF value another tab invalidated is replaced once. No network: a stub adapter answers.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import axios, { AxiosError, type AxiosAdapter, type InternalAxiosRequestConfig } from "axios";
import apiClient from "./apiClient";
import { SESSION_CLEARED_EVENT, getCsrfToken, isAuthenticated, markSignedIn, clearSession } from "../utils/auth";

type Reply = { status: number; data?: unknown };
let replies: Array<(config: InternalAxiosRequestConfig) => Reply>;
const seen: Array<{ method?: string; csrf?: string; mode?: string; credentials?: boolean; auth?: string }> = [];

const adapter: AxiosAdapter = async (config) => {
  seen.push({
    method: config.method,
    csrf: config.headers?.["X-CSRF-Token"] as string | undefined,
    mode: config.headers?.["X-Auth-Mode"] as string | undefined,
    credentials: config.withCredentials,
    auth: config.headers?.Authorization as string | undefined,
  });
  const next = replies.shift();
  const r = next ? next(config) : { status: 200, data: {} };
  const response = { data: r.data ?? {}, status: r.status, statusText: "", headers: {}, config };
  if (r.status >= 400) throw new AxiosError("x", "ERR_BAD_REQUEST", config, undefined, response as never);
  return response as never;
};

describe("apiClient cookie session handling", () => {
  const original = apiClient.defaults.adapter;
  let cleared = 0;
  const onCleared = () => (cleared += 1);

  beforeEach(() => {
    localStorage.clear();
    clearSession();
    replies = [];
    seen.length = 0;
    cleared = 0;
    apiClient.defaults.adapter = adapter;
    markSignedIn("csrf-old");
    window.addEventListener(SESSION_CLEARED_EVENT, onCleared);
    cleared = 0;
  });
  afterEach(() => {
    apiClient.defaults.adapter = original;
    window.removeEventListener(SESSION_CLEARED_EVENT, onCleared);
    vi.restoreAllMocks();
  });

  it("sends credentials and the mode header, never an Authorization header, and the CSRF value only on changes", async () => {
    await apiClient.get("/api/v1/admin/orders");
    await apiClient.patch("/api/v1/orders/o1/status", { status: "PAID" });
    expect(seen[0]).toMatchObject({
      method: "get",
      credentials: true,
      mode: "cookie",
      csrf: undefined,
      auth: undefined,
    });
    expect(seen[1]).toMatchObject({
      method: "patch",
      credentials: true,
      mode: "cookie",
      csrf: "csrf-old",
      auth: undefined,
    });
  });

  it("expired session: one refresh through the session route (with the CSRF header), then the request is retried with the new value", async () => {
    const refresh = vi.spyOn(axios, "post").mockResolvedValue({ data: { csrfToken: "csrf-new", authMode: "cookie" } });
    replies = [() => ({ status: 401 }), () => ({ status: 200, data: { ok: true } })];
    await expect(apiClient.patch("/api/v1/orders/o1/status", {})).resolves.toMatchObject({ data: { ok: true } });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(refresh.mock.calls[0][0]).toContain("/api/v1/auth/session/refresh");
    expect(refresh.mock.calls[0][2]).toMatchObject({
      withCredentials: true,
      headers: expect.objectContaining({ "X-CSRF-Token": "csrf-old", "X-Auth-Mode": "cookie" }),
    });
    expect(seen.map((s) => s.csrf)).toEqual(["csrf-old", "csrf-new"]);
    expect(getCsrfToken()).toBe("csrf-new");
    expect(cleared).toBe(0);
  });

  it("refresh refused: the session ends (flag removed, profile dropped)", async () => {
    vi.spyOn(axios, "post").mockRejectedValue(new AxiosError("refused", "ERR_BAD_REQUEST"));
    replies = [() => ({ status: 401 })];
    await expect(apiClient.get("/api/v1/admin/orders")).rejects.toBeTruthy();
    expect(isAuthenticated()).toBe(false);
    expect(getCsrfToken()).toBeNull();
    expect(cleared).toBe(1);
  });

  it("a 401 from the login or session routes themselves is never retried through refresh", async () => {
    const refresh = vi.spyOn(axios, "post");
    replies = [() => ({ status: 401 })];
    await expect(apiClient.post("/api/v1/auth/login", {})).rejects.toBeTruthy();
    expect(refresh).not.toHaveBeenCalled();
    expect(cleared).toBe(1);
  });

  it("a 401 with no session in this browser does not call refresh or csrf at all (the login page, a signed-out tab)", async () => {
    clearSession();
    const refresh = vi.spyOn(axios, "post");
    const csrf = vi.spyOn(axios, "get");
    replies = [() => ({ status: 401 })];
    await expect(apiClient.get("/api/v1/admin/orders")).rejects.toBeTruthy();
    expect(refresh).not.toHaveBeenCalled();
    expect(csrf).not.toHaveBeenCalled();
  });

  it("logging out right after a reload still carries the CSRF value (fetched first)", async () => {
    clearSession();
    localStorage.setItem("rive_admin_signed_in", "1");
    vi.spyOn(axios, "get").mockResolvedValue({ data: { csrfToken: "csrf-after-reload" } });
    await apiClient.post("/api/v1/auth/session/logout", {});
    expect(seen[0].csrf).toBe("csrf-after-reload");
  });

  it("403 is not a logout and not a refresh", async () => {
    const refresh = vi.spyOn(axios, "post");
    replies = [() => ({ status: 403 })];
    await expect(apiClient.get("/api/v1/admin/settings")).rejects.toMatchObject({ response: { status: 403 } });
    expect(refresh).not.toHaveBeenCalled();
    expect(isAuthenticated()).toBe(true);
    expect(cleared).toBe(0);
  });

  it("several requests expiring at once share a single refresh", async () => {
    let resolveRefresh!: (v: unknown) => void;
    const refresh = vi.spyOn(axios, "post").mockReturnValue(
      new Promise((r) => {
        resolveRefresh = r;
      }) as never,
    );
    replies = [() => ({ status: 401 }), () => ({ status: 401 }), () => ({ status: 200 }), () => ({ status: 200 })];
    const both = Promise.all([apiClient.get("/api/v1/a"), apiClient.get("/api/v1/b")]);
    await new Promise((r) => setTimeout(r, 0));
    resolveRefresh({ data: { csrfToken: "csrf-new" } });
    await both;
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("a CSRF value another tab invalidated is replaced once, then the request goes through", async () => {
    const getCsrf = vi.spyOn(axios, "get").mockResolvedValue({ data: { csrfToken: "csrf-current" } });
    replies = [
      () => ({ status: 403, data: { message: { code: "CSRF_TOKEN" } } }),
      () => ({ status: 200, data: { ok: true } }),
    ];
    await expect(apiClient.post("/api/v1/products", {})).resolves.toMatchObject({ data: { ok: true } });
    expect(getCsrf.mock.calls[0][0]).toContain("/api/v1/auth/session/csrf");
    expect(seen.map((s) => s.csrf)).toEqual(["csrf-old", "csrf-current"]);
    expect(cleared).toBe(0);
  });

  it("after a page reload the CSRF value is asked from the API before the first change", async () => {
    clearSession();
    localStorage.setItem("rive_admin_signed_in", "1"); // flag survives a reload, the in-memory value does not
    const getCsrf = vi.spyOn(axios, "get").mockResolvedValue({ data: { csrfToken: "csrf-after-reload" } });
    await apiClient.delete("/api/v1/products/p1");
    expect(getCsrf).toHaveBeenCalledTimes(1);
    expect(seen[0].csrf).toBe("csrf-after-reload");
  });
});
