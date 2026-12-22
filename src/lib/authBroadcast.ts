// Same-origin tabs and pop-ups tell each other when sign-in finishes, so the page that
// started it (e.g. a landlord wizard holding photos in memory) can carry on without a reload.
// BroadcastChannel is used instead of window.opener: Google/Facebook pages set COOP headers
// that cut the opener link.

export const AUTH_CHANNEL = "vouch-auth";

export type AuthMessage = { type: "signed-in" } | { type: "error"; message: string };

export function broadcastAuth(msg: AuthMessage) {
  if (typeof BroadcastChannel === "undefined") return;
  const ch = new BroadcastChannel(AUTH_CHANNEL);
  ch.postMessage(msg);
  ch.close();
}

export function onAuthBroadcast(handler: (msg: AuthMessage) => void): () => void {
  if (typeof BroadcastChannel === "undefined") return () => {};
  const ch = new BroadcastChannel(AUTH_CHANNEL);
  ch.onmessage = (e: MessageEvent<AuthMessage>) => handler(e.data);
  return () => ch.close();
}

export type SocialProvider = "google" | "facebook";

/** Providers switched on for this deployment (NEXT_PUBLIC_AUTH_PROVIDERS=google,facebook). */
export function enabledProviders(userAgent: string): SocialProvider[] {
  const list = (process.env.NEXT_PUBLIC_AUTH_PROVIDERS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter((s): s is SocialProvider => s === "google" || s === "facebook");
  // Google refuses sign-in inside in-app browsers (Facebook, Instagram, LINE…): "disallowed_useragent".
  const inApp = /FBAN|FBAV|FB_IAB|Instagram|Line\//i.test(userAgent);
  return inApp ? list.filter((p) => p !== "google") : list;
}
