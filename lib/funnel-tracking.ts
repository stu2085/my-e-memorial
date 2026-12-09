import { isProductionTrackingAllowed } from "./tracking-environment";

// Only enumerated plan/mode values are sent. Never send redirect URLs or form contents.
export function funnelContext(path: string) {
  const params = new URL(path, "https://www.myememorial.com").searchParams;
  const candidate = params.get("plan") || "";
  return {
    plan: ["free", "basic", "plus", "premium"].includes(candidate) ? candidate : "unspecified",
    memorial_type: ["personal", "preplan"].includes(params.get("mode") || "") ? "living" : "departed",
  };
}
declare global {
  interface Window {
    __myemTrackingPreferences?: {
      analytics: boolean;
      advertising: boolean;
    };
  }
}

function permittedDestinations(
  destinations: string | string[]
): string | string[] | null {
  const preferences = window.__myemTrackingPreferences;
  if (!preferences) return null;

  const allowed = (
    Array.isArray(destinations)
      ? destinations
      : [destinations]
  ).filter(destination =>
    (destination === "G-SLX50BGDQK" &&
      preferences.analytics) ||
    (destination === "AW-18425931513" &&
      preferences.advertising)
  );

  if (!allowed.length) return null;

  return allowed.length === 1 ? allowed[0] : allowed;
}

function queueFunnelEvent(event: string, context: Record<string, unknown> = {}) {
  if (!isProductionTrackingAllowed()) return;
  const target = window as typeof window & { dataLayer?: unknown[] };
  target.dataLayer = target.dataLayer || [];
  // Google tag command format; queues safely before the tag has loaded.
  // Match the Google tag command queue, which expects an Arguments object.
  // eslint-disable-next-line prefer-rest-params, @typescript-eslint/no-unused-vars
  const command = function (..._args: unknown[]) { target.dataLayer!.push(arguments); };
  const destinations = permittedDestinations(
    (context.send_to as string | string[] | undefined)
      || "G-SLX50BGDQK"
  );

  if (!destinations) return;

  command("event", event, {
    ...context,
    send_to: destinations,
    transport_type: "beacon"
  });
}

export function trackFunnel(event: string, context: Record<string, string> = {}) {
  queueFunnelEvent(event, context);
}

export function trackFunnelBeforeNavigation(
  event: string,
  context: Record<string, string>,
  navigate: () => void,
  destinations: string | string[] = "G-SLX50BGDQK",
  timeoutMs = 400
) {
  if (!isProductionTrackingAllowed()) {
    navigate();
    return;
  }

  const allowed = permittedDestinations(destinations);

  if (!allowed) {
    navigate();
    return;
  }

  let completed = false;
  const finish = () => {
    if (completed) return;
    completed = true;
    window.clearTimeout(timeout);
    navigate();
  };

  const timeout = window.setTimeout(finish, timeoutMs);

  try {
    queueFunnelEvent(event, {
      ...context,
      send_to: allowed,
      event_callback: finish,
      event_timeout: timeoutMs,
    });
  } catch {
    finish();
  }
}

export function trackPaidCheckoutStart(
  context: Record<string, string>,
  ga4CheckoutOwner: unknown = "browser"
) {
  return new Promise<void>((resolve) => {
    trackFunnelBeforeNavigation(
      "begin_checkout",
      context,
      resolve,
      ga4CheckoutOwner === "server"
        ? "AW-18425931513"
        : ["G-SLX50BGDQK", "AW-18425931513"],
      1000
    );
  });
}
