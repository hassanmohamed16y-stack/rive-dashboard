# App lock (fingerprint / PIN) — what it is and what it is not

The app lock in Settings → Security is **a screen cover, not an access control** (finding P2b-S4-14).

- `unlockWithDevice()` in `src/pwa/appLock.ts` asks the browser for a WebAuthn assertion with a random local challenge
  and returns `true` for any successful assertion. Nothing on the server verifies it, and the signed-in session
  cookies stay valid whether the screen is covered or not.
- It protects against a casual glance at an unattended, still-signed-in device. It does not protect against a person
  who can open the browser's developer tools, or who holds the device and its browser profile.
- Real protection: short server session lifetime, ending sessions from the Security page, signing out on shared
  computers (the Settings log-out button revokes the server session), and two-factor authentication.

The UI text (`appSecurity.lockHint`) says the same thing in Arabic and English; a test keeps it honest.
