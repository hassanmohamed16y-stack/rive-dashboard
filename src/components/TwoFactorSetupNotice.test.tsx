import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { act, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import axios, { AxiosError, type AxiosAdapter } from "axios";
import TwoFactorSetupNotice from "./TwoFactorSetupNotice";
import apiClient from "../api/apiClient";
import {
  TWO_FACTOR_ENABLED_EVENT,
  TWO_FACTOR_SETUP_REQUIRED_EVENT,
  announceTwoFactorEnabled,
  announceTwoFactorSetupRequired,
} from "../utils/twoFactorRequired";

const renderNotice = () =>
  render(
    <MemoryRouter>
      <TwoFactorSetupNotice />
    </MemoryRouter>,
  );

describe("TwoFactorSetupNotice (A3)", () => {
  it("is not shown until the server asks for 2FA setup", () => {
    renderNotice();
    expect(screen.queryByTestId("two-factor-setup-notice")).not.toBeInTheDocument();
  });

  it("shows what is wrong and links to the setup card; it grants nothing", () => {
    renderNotice();
    act(() => announceTwoFactorSetupRequired());
    const notice = screen.getByTestId("two-factor-setup-notice");
    expect(notice).toHaveAttribute("role", "alert");
    expect(notice).toHaveTextContent("يلزمك إعداد التحقق بخطوتين");
    expect(screen.getByRole("link", { name: "إعداد التحقق بخطوتين" })).toHaveAttribute("href", "/dashboard/settings");
  });

  it("goes away once 2FA is enabled", () => {
    renderNotice();
    act(() => announceTwoFactorSetupRequired());
    expect(screen.getByTestId("two-factor-setup-notice")).toBeInTheDocument();
    act(() => announceTwoFactorEnabled());
    expect(screen.queryByTestId("two-factor-setup-notice")).not.toBeInTheDocument();
  });

  it("stops listening when it is removed", () => {
    const { unmount } = renderNotice();
    unmount();
    expect(() => window.dispatchEvent(new Event(TWO_FACTOR_SETUP_REQUIRED_EVENT))).not.toThrow();
    expect(() => window.dispatchEvent(new Event(TWO_FACTOR_ENABLED_EVENT))).not.toThrow();
  });
});

describe("apiClient announces the 2FA 403 (A3)", () => {
  const original = apiClient.defaults.adapter;
  let replies: Array<{ status: number; data: unknown }>;
  const adapter: AxiosAdapter = async (config) => {
    const r = replies.shift() ?? { status: 200, data: {} };
    const response = { data: r.data, status: r.status, statusText: "", headers: {}, config };
    if (r.status >= 400) throw new AxiosError("x", "ERR_BAD_REQUEST", config, undefined, response as never);
    return response as never;
  };
  let announced = 0;
  const onAnnounced = () => (announced += 1);

  beforeEach(() => {
    replies = [];
    announced = 0;
    apiClient.defaults.adapter = adapter;
    window.addEventListener(TWO_FACTOR_SETUP_REQUIRED_EVENT, onAnnounced);
  });
  afterEach(() => {
    apiClient.defaults.adapter = original;
    window.removeEventListener(TWO_FACTOR_SETUP_REQUIRED_EVENT, onAnnounced);
  });

  it("announces it and still rejects the request with the original 403", async () => {
    replies.push({ status: 403, data: { statusCode: 403, message: "Two-factor authentication setup is required" } });
    const error = await apiClient.get("/api/v1/admin/orders").catch((e: unknown) => e);
    expect(axios.isAxiosError(error)).toBe(true);
    expect((error as AxiosError).response?.status).toBe(403);
    expect(announced).toBe(1);
  });

  it("does not announce an ordinary 403 or any other error", async () => {
    replies.push({ status: 403, data: { message: "Insufficient permissions to perform this action" } });
    await apiClient.get("/api/v1/admin/orders").catch(() => undefined);
    replies.push({ status: 500, data: { message: "Two-factor authentication setup is required" } });
    await apiClient.get("/api/v1/admin/orders").catch(() => undefined);
    expect(announced).toBe(0);
  });
});
