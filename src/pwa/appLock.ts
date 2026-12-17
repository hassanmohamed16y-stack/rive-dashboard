/**
 * App lock with the device's fingerprint / face / PIN (WebAuthn platform authenticator).
 * It is a lock on THIS device's app (like a phone app lock): the account itself is still
 * protected by the password, 2FA and server sessions.
 */

const KEY = "rive_admin_app_lock_v1";

export type AppLockConfig = { credentialId: string; lockAfterMinutes: number };

const toB64 = (buf: ArrayBuffer): string => {
  const bytes = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < bytes.length; i += 1) s += String.fromCharCode(bytes[i]);
  return btoa(s);
};
const fromB64 = (b64: string): Uint8Array<ArrayBuffer> => {
  const raw = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
};
const random = (n: number): Uint8Array<ArrayBuffer> => {
  const out = new Uint8Array(new ArrayBuffer(n));
  crypto.getRandomValues(out);
  return out;
};

export function getAppLock(): AppLockConfig | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AppLockConfig>;
    if (typeof parsed.credentialId !== "string") return null;
    return {
      credentialId: parsed.credentialId,
      lockAfterMinutes: typeof parsed.lockAfterMinutes === "number" ? parsed.lockAfterMinutes : 5,
    };
  } catch {
    return null;
  }
}

export function saveAppLock(config: AppLockConfig | null): void {
  try {
    if (config) localStorage.setItem(KEY, JSON.stringify(config));
    else localStorage.removeItem(KEY);
  } catch {
    /* storage unavailable: the lock simply stays off */
  }
}

export async function isAppLockSupported(): Promise<boolean> {
  try {
    const PKC = (
      window as Window & {
        PublicKeyCredential?: { isUserVerifyingPlatformAuthenticatorAvailable?: () => Promise<boolean> };
      }
    ).PublicKeyCredential;
    if (!PKC?.isUserVerifyingPlatformAuthenticatorAvailable || !window.isSecureContext) return false;
    return await PKC.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

/** Registers the device's fingerprint/face for this app. */
export async function enableAppLock(userLabel: string, lockAfterMinutes = 5): Promise<AppLockConfig> {
  const credential = (await navigator.credentials.create({
    publicKey: {
      challenge: random(32),
      rp: { name: "RIVÉ Admin", id: window.location.hostname },
      user: { id: random(16), name: userLabel || "admin", displayName: userLabel || "RIVÉ Admin" },
      pubKeyCredParams: [
        { type: "public-key", alg: -7 },
        { type: "public-key", alg: -257 },
      ],
      authenticatorSelection: {
        authenticatorAttachment: "platform",
        userVerification: "required",
        residentKey: "discouraged",
      },
      timeout: 60_000,
      attestation: "none",
    },
  })) as PublicKeyCredential | null;
  if (!credential) throw new Error("cancelled");
  const config = { credentialId: toB64(credential.rawId), lockAfterMinutes };
  saveAppLock(config);
  return config;
}

/** Asks for the fingerprint/face. Resolves true when the person passed. */
export async function unlockWithDevice(config: AppLockConfig): Promise<boolean> {
  try {
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge: random(32),
        allowCredentials: [{ type: "public-key", id: fromB64(config.credentialId) }],
        userVerification: "required",
        timeout: 60_000,
      },
    });
    return Boolean(assertion);
  } catch {
    return false;
  }
}
