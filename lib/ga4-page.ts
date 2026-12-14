// Only site-owned route labels go into analytics. Never copy a document title,
// memorial slug, query, fragment, token or arbitrary pathname into the payload.
const publicRoutes = new Set([
  "advertise", "best-memorial-slideshow-makers", "best-memorial-websites",
  "celebration-of-life-presentation", "celebration-of-life-slideshow",
  "cemetery", "contact", "content-removal", "create", "create-an-online-memorial",
  "digital-legacy", "dmca", "free-online-memorial", "funeral-home", "gift",
  "how-to-add-music", "how-to-make-a-celebration-of-life-presentation",
  "keeping-your-loved-ones-memory-alive", "life-story-gift", "login",
  "meaningful-gifts-for-parents", "memorial-slideshow-maker", "memorial-websites",
  "memorials", "my-memorials", "online-memorial", "online-memorial-vs-obituary",
  "our-story", "partners", "personal-e-memorials", "plans-pricing",
  "preserve-your-life-story", "privacy", "privacy-preferences", "refund-policy",
  "renew", "renew-success", "reset-password", "search", "terms",
  "what-is-an-online-memorial"
]);

function describe(path: string) {
  if (path === "/") return { path: "/", title: "MyEMemorial" };
  const [, section, , action] = path.split("/");
  if (section === "memorial") {
    const area = ["edit", "manage", "presentation", "review-submission"].includes(action)
      ? action : "view";
    return { path: "/memorial/" + area, title: area === "view" ? "Online Memorial" : "Memorial " + area };
  }
  if (publicRoutes.has(section)) {
    return { path: "/" + section, title: section.replaceAll("-", " ") };
  }
  return { path: "/other", title: "Other page" };
}

function safeReferrer(value: string, origin: string) {
  try {
    const ref = new URL(value);
    if (!["https:", "http:"].includes(ref.protocol)) return "";
    if (ref.hostname === "www.myememorial.com" || ref.hostname === "myememorial.com") {
      return origin + describe(ref.pathname).path;
    }
    // Keep the referring site for acquisition reports, never its search terms.
    return ref.origin + "/";
  } catch {
    return "";
  }
}

// Enhanced Measurement can read these directly from the browser independently
// of page_location. Do not initialize the tag on a search landing URL.
export function hasSearchTerms(search: string) {
  return Array.from(new URLSearchParams(search).keys()).some(key =>
    ["q", "s", "search", "query", "keyword"].includes(key.toLowerCase()));
}

export function pageFields(origin: string, pathname: string, referrer: string) {
  const page = describe(pathname);
  return {
    page_location: origin + page.path,
    page_title: page.title,
    page_referrer: safeReferrer(referrer, origin)
  };
}
