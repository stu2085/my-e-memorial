export type TrackingPreferences = {
  analytics: boolean;
  advertising: boolean;
};

export type TrackingDecision = TrackingPreferences & {
  analyticsDefaultAllowed: boolean;
  privacySignal: boolean;
};

const usStates = new Set(
  "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" ")
);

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
  return matches.length === 1 && matches[0] === name + "=granted";
}

export function resolveTrackingDecision(
  cookies: string,
  country: string,
  region: string,
  privacySignal: boolean,
  allowUsAnalyticsDefault: boolean,
  approvedStates: string
): TrackingDecision {
  // State-level approval is explicit. An unset, unknown or invalid location
  // cannot enable analytics by default. Consent still works in every region.
  const approved = new Set(approvedStates.split(",").map(value => value.trim().toUpperCase()));
  const analyticsDefaultAllowed = !privacySignal &&
    allowUsAnalyticsDefault && country === "US" &&
    usStates.has(region) && approved.has(region);

  return {
    analytics: !privacySignal && resolvePreference(cookies, "myem_analytics", analyticsDefaultAllowed),
    // Advertising is paused site-wide, even for previously granted choices.
    advertising: false,
    analyticsDefaultAllowed,
    privacySignal
  };
}

export function requestTrackingDecision(req: Request): TrackingDecision {
  return resolveTrackingDecision(
    req.headers.get("cookie") || "",
    req.headers.get("x-vercel-ip-country") || "",
    req.headers.get("x-vercel-ip-country-region") || "",
    req.headers.get("sec-gpc") === "1" || req.headers.get("dnt") === "1",
    process.env.MYEM_US_ANALYTICS_DEFAULT === "true",
    process.env.MYEM_US_ANALYTICS_STATES || ""
  );
}

// Server-side checkout and purchase tracking share the exact same policy.
export function requestTrackingPreferences(req: Request): TrackingPreferences {
  const { analytics, advertising } = requestTrackingDecision(req);
  return { analytics, advertising };
}
