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
function queueFunnelEvent(event: string, context: Record<string, unknown> = {}) {
  if (!isProductionTrackingAllowed()) return;
  const target = window as typeof window & { dataLayer?: unknown[] };
  target.dataLayer = target.dataLayer || [];
  // Google tag command format; queues safely before the tag has loaded.
  // Match the Google tag command queue, which expects an Arguments object.
  // eslint-disable-next-line prefer-rest-params, @typescript-eslint/no-unused-vars
  const command = function (..._args: unknown[]) { target.dataLayer!.push(arguments); };
  command("event", event, { ...context, transport_type: "beacon" });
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
      send_to: destinations,
      event_callback: finish,
      event_timeout: timeoutMs,
    });
  } catch {
    finish();
  }
}

export function trackPaidCheckoutStart(context: Record<string, string>) {
  return new Promise<void>((resolve) => {
    trackFunnelBeforeNavigation(
      "begin_checkout",
      context,
      resolve,
      ["G-SLX50BGDQK", "AW-18425931513"],
      1000
    );
  });
}
