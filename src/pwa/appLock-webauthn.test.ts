import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { enableAppLock, getAppLock, isAppLockSupported, saveAppLock, unlockWithDevice } from "./appLock";

const KEY = "rive_admin_app_lock_v1";
const rawId = new Uint8Array([1, 2, 3, 250, 251, 252]).buffer;

function setCredentials(impl: { create?: unknown; get?: unknown }) {
  Object.defineProperty(navigator, "credentials", { value: impl, configurable: true });
}

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(window, "PublicKeyCredential");
});

describe("getAppLock / saveAppLock", () => {
  it("round-trips and defaults lockAfterMinutes to 5 when missing or wrong type", () => {
    saveAppLock({ credentialId: "abc", lockAfterMinutes: 15 });
    expect(getAppLock()).toEqual({ credentialId: "abc", lockAfterMinutes: 15 });
    localStorage.setItem(KEY, JSON.stringify({ credentialId: "abc" }));
    expect(getAppLock()?.lockAfterMinutes).toBe(5);
    localStorage.setItem(KEY, JSON.stringify({ credentialId: "abc", lockAfterMinutes: "15" }));
    expect(getAppLock()?.lockAfterMinutes).toBe(5);
  });

  it('treats missing, corrupt or credential-less data as "no lock"', () => {
    expect(getAppLock()).toBeNull();
    localStorage.setItem(KEY, "{broken");
    expect(getAppLock()).toBeNull();
    localStorage.setItem(KEY, JSON.stringify({ lockAfterMinutes: 5 }));
    expect(getAppLock()).toBeNull();
    localStorage.setItem(KEY, JSON.stringify({ credentialId: 42 }));
    expect(getAppLock()).toBeNull();
    localStorage.setItem(KEY, "null");
    expect(getAppLock()).toBeNull();
  });

  it("saving null removes the lock", () => {
    saveAppLock({ credentialId: "abc", lockAfterMinutes: 5 });
    saveAppLock(null);
    expect(getAppLock()).toBeNull();
  });

  it("does not throw when storage is unavailable", () => {
    vi.spyOn(window.Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    expect(() => saveAppLock({ credentialId: "a", lockAfterMinutes: 1 })).not.toThrow();
    vi.spyOn(window.Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(getAppLock()).toBeNull();
  });
});

describe("isAppLockSupported", () => {
  const stub = (available: () => Promise<boolean>, secure = true) => {
    Object.defineProperty(window, "PublicKeyCredential", {
      value: { isUserVerifyingPlatformAuthenticatorAvailable: available },
      configurable: true,
    });
    Object.defineProperty(window, "isSecureContext", { value: secure, configurable: true });
  };

  it("is true only with a platform authenticator in a secure context", async () => {
    stub(async () => true);
    expect(await isAppLockSupported()).toBe(true);
    stub(async () => false);
    expect(await isAppLockSupported()).toBe(false);
    stub(async () => true, false);
    expect(await isAppLockSupported()).toBe(false);
  });

  it("is false without WebAuthn or when the check throws", async () => {
    Object.defineProperty(window, "isSecureContext", { value: true, configurable: true });
    expect(await isAppLockSupported()).toBe(false);
    stub(async () => {
      throw new Error("boom");
    });
    expect(await isAppLockSupported()).toBe(false);
  });
});

describe("enableAppLock", () => {
  it("requires user verification on the device, stores base64 id and returns the config", async () => {
    const create = vi.fn().mockResolvedValue({ rawId });
    setCredentials({ create });
    const config = await enableAppLock("sara", 10);
    const options = create.mock.calls[0][0].publicKey;
    expect(options.authenticatorSelection).toMatchObject({
      authenticatorAttachment: "platform",
      userVerification: "required",
    });
    expect(options.attestation).toBe("none");
    expect(options.challenge).toHaveLength(32);
    expect(options.user).toMatchObject({ name: "sara", displayName: "sara" });
    expect(options.rp.id).toBe(window.location.hostname);
    expect(config).toEqual({ credentialId: btoa(String.fromCharCode(1, 2, 3, 250, 251, 252)), lockAfterMinutes: 10 });
    expect(getAppLock()).toEqual(config);
  });

  it("uses fresh random challenges each time", async () => {
    const create = vi.fn().mockResolvedValue({ rawId });
    setCredentials({ create });
    await enableAppLock("a");
    await enableAppLock("a");
    const [a, b] = create.mock.calls.map((c) => Array.from(c[0].publicKey.challenge as Uint8Array).join());
    expect(a).not.toBe(b);
  });

  it("defaults to 5 minutes and a generic label", async () => {
    const create = vi.fn().mockResolvedValue({ rawId });
    setCredentials({ create });
    const config = await enableAppLock("");
    expect(config.lockAfterMinutes).toBe(5);
    expect(create.mock.calls[0][0].publicKey.user.name).toBe("admin");
  });

  it("throws and stores nothing when the person cancels", async () => {
    setCredentials({ create: vi.fn().mockResolvedValue(null) });
    await expect(enableAppLock("x")).rejects.toThrow("cancelled");
    expect(getAppLock()).toBeNull();
  });
});

describe("unlockWithDevice", () => {
  const config = { credentialId: btoa(String.fromCharCode(1, 2, 3)), lockAfterMinutes: 5 };

  it("asks for the saved credential with user verification required", async () => {
    const get = vi.fn().mockResolvedValue({ id: "ok" });
    setCredentials({ get });
    await expect(unlockWithDevice(config)).resolves.toBe(true);
    const pk = get.mock.calls[0][0].publicKey;
    expect(pk.userVerification).toBe("required");
    expect(Array.from(pk.allowCredentials[0].id as Uint8Array)).toEqual([1, 2, 3]);
  });

  it("stays locked when the person fails, cancels, or nothing comes back", async () => {
    setCredentials({ get: vi.fn().mockResolvedValue(null) });
    await expect(unlockWithDevice(config)).resolves.toBe(false);
    setCredentials({ get: vi.fn().mockRejectedValue(new globalThis.DOMException("no", "NotAllowedError")) });
    await expect(unlockWithDevice(config)).resolves.toBe(false);
  });

  it("stays locked (does not throw) on a corrupted stored credential id", async () => {
    setCredentials({ get: vi.fn().mockResolvedValue({ id: "x" }) });
    await expect(unlockWithDevice({ credentialId: "%%%not-base64%%%", lockAfterMinutes: 5 })).resolves.toBe(false);
  });
});
