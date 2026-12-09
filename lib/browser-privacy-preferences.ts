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
