export type TrackingPreferences = {
  analytics: boolean;
  advertising: boolean;
};

export function resolvePreference(
  cookies: string,
  name: string,
  defaultAllowed: boolean
): boolean {
  const matches = cookies
    .split(";")
    .map(value => value.trim())
    .filter(value => value.startsWith(name + "="));

  if (matches.length === 0) return defaultAllowed;

  return matches.length === 1 &&
    matches[0] === name + "=granted";
}

export function resolveTrackingPreferences(
  cookies: string,
  country: string,
  privacySignal: boolean,
  allowUsAnalyticsDefault: boolean,
  allowUsAdvertisingDefault: boolean
): TrackingPreferences {
  if (privacySignal) {
    return {
      analytics: false,
      advertising: false
    };
  }

  const analyticsDefault =
    country === "US" && allowUsAnalyticsDefault;

  const advertisingDefault =
    country === "US" && allowUsAdvertisingDefault;

  return {
    analytics: resolvePreference(
      cookies,
      "myem_analytics",
      analyticsDefault
    ),
    advertising: resolvePreference(
      cookies,
      "myem_advertising",
      advertisingDefault
    )
  };
}

export function requestTrackingPreferences(
  req: Request
): TrackingPreferences {
  return resolveTrackingPreferences(
    req.headers.get("cookie") || "",
    req.headers.get("x-vercel-ip-country") || "",
    req.headers.get("sec-gpc") === "1" ||
      req.headers.get("dnt") === "1",
    process.env.MYEM_US_ANALYTICS_DEFAULT === "true",
    process.env.MYEM_US_ADVERTISING_DEFAULT === "true"
  );
}
