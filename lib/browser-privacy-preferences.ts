import type { TrackingDecision } from "./privacy-preferences";

export type Preference = "granted" | "denied" | "unset";

export function readPreference(name: string): Preference {
  const matches = document.cookie
    .split(";")
    .map(value => value.trim())
    .filter(value => value.startsWith(name + "="));

  if (matches.length !== 1) return "unset";
  if (matches[0] === name + "=granted") return "granted";
  if (matches[0] === name + "=denied") return "denied";
  return "unset";
}

function savePreference(
  name: string,
  value: "granted" | "denied"
) {
  document.cookie =
    name + "=" + value +
    "; Path=/; Max-Age=15552000; SameSite=Lax" +
    (location.protocol === "https:" ? "; Secure" : "");
}

function clearPendingTrackingRecords() {
  for (const name of ["localStorage", "sessionStorage"] as const) {
    try {
      const storage = window[name];

      for (let i = storage.length - 1; i >= 0; i--) {
        const key = storage.key(i);

        if (key?.startsWith("myememorial:pending-purchase:")) {
          storage.removeItem(key);
        }
      }
    } catch {
      // Browser storage may be unavailable.
    }
  }
}


export type PreferenceName =
  "myem_analytics" | "myem_advertising";

export function savePrivacyChoices(
  choices: Partial<Record<PreferenceName, "granted" | "denied">>
): boolean {
  const entries = Object.entries(choices) as [
    PreferenceName, "granted" | "denied"
  ][];

  for (const [name, value] of entries) {
    savePreference(name, value);
  }

  clearPendingTrackingRecords();

  window.__myemTrackingPreferences = {
    analytics: false,
    advertising: false
  };

  window.dispatchEvent(
    new Event("myem:privacy-changed")
  );

  try {
    localStorage.setItem(
      "myememorial:privacy-changed",
      String(Date.now())
    );
  } catch {}

  return entries.every(([name, value]) =>
    readPreference(name) === value
  );
}


export function hasBrowserPrivacySignal(): boolean {
  const browser = navigator as Navigator & { globalPrivacyControl?: boolean };
  return browser.globalPrivacyControl === true || browser.doNotTrack === "1";
}

// A blocked/failed preference request never authorizes optional tracking.
export async function fetchTrackingDecision(signal?: AbortSignal): Promise<TrackingDecision | null> {
  try {
    const response = await fetch("/api/privacy-preferences", {
      cache: "no-store",
      credentials: "same-origin",
      signal
    });
    if (!response.ok || signal?.aborted) return null;
    const result = await response.json();
    if (signal?.aborted ||
        typeof result?.analytics !== "boolean" ||
        result.advertising !== false ||
        typeof result.analyticsDefaultAllowed !== "boolean" ||
        typeof result.privacySignal !== "boolean") return null;

    const privacySignal = result.privacySignal || hasBrowserPrivacySignal();
    return {
      analytics: result.analytics && !privacySignal,
      advertising: false,
      analyticsDefaultAllowed: result.analyticsDefaultAllowed && !privacySignal,
      privacySignal
    };
  } catch {
    return null;
  }
}
