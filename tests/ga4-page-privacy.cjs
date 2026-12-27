const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const { chromium } = require("@playwright/test");

const compile = file => ts.transpileModule(fs.readFileSync(file, "utf8"), {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS }
}).outputText;

const sources = {
  fields: compile("lib/ga4-page.ts"),
  tracker: compile("app/components/GooglePageTracking.tsx"),
  purchase: compile("lib/ga4-purchase.ts")
};
const origin = "https://www.myememorial.com";
const tag = process.env.GA4_TEST_SCRIPT;
const ga = "G-SLX50BGDQK";

(async () => {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ serviceWorkers: "block" });
    const requests = [];
    let scripts = 0;
    await context.route("**/*", route => {
      const request = route.request();
      const url = new URL(request.url());
      if (request.isNavigationRequest() && url.origin === origin) {
        return route.fulfill({ contentType: "text/html", body: "<title>PrivateMarker Person</title>" });
      }
      if (url.hostname === "www.googletagmanager.com" && url.pathname === "/gtag/js") {
        scripts++;
        return route.fulfill({ contentType: "application/javascript",
          body: tag ? fs.readFileSync(tag, "utf8") : "" });
      }
      requests.push([url.href, request.postData() || "", request.headers().referer || ""]);
      return route.fulfill({ status: 204, headers: {
        "access-control-allow-origin": origin, "access-control-allow-credentials": "true"
      } });
    });
    const page = await context.newPage();
    await page.goto(origin + "/memorial/PrivateMarker?token=PrivateMarker#PrivateMarker",
      { referer: origin + "/memorial/PrivateMarker?x=PrivateMarker" });
    await page.evaluate(sources => {
      function load(code, dependencies = {}) {
        const exports = {};
        new Function("exports", "require", code)(exports, key => dependencies[key]);
        return exports;
      }
      const fields = load(sources.fields);
      const ref = { current: null };
      const component = load(sources.tracker, {
        react: { useLayoutEffect: fn => fn(), useRef: () => ref },
        "next/navigation": { usePathname: () => location.pathname },
        "../../lib/ga4-page": fields,
        "../../lib/ga4-purchase": load(sources.purchase)
      });
      window.renderTracker = () => component.default({ analytics: true });
      window.fields = fields;
      const landing = location.href;
      history.replaceState({}, "", "/search?q=PrivateMarker");
      window.renderTracker();
      if (document.getElementById("_next-ga")) throw Error("Search landing loaded the tag");
      history.replaceState({}, "", landing);
      window.renderTracker();
      window.renderTracker();
    }, sources);
    await page.waitForFunction(() => document.getElementById("_next-ga"));
    const fields = await page.evaluate(() => window.fields.pageFields(
      location.origin, "/memorial/PrivateMarker/review-submission/PrivateMarker",
      "https://www.google.com/search?q=PrivateMarker"));
    assert.deepEqual(fields, {
      page_title: "Memorial review-submission",
      page_location: origin + "/memorial/review-submission",
      page_referrer: "https://www.google.com/"
    });
    if (tag) await page.waitForTimeout(1600);
    await page.evaluate(() => {
      history.pushState({}, "", "/create?q=PrivateMarker");
      window.renderTracker();
      window.renderTracker();
      window.gtag("event", "plan_selected", { plan: "basic", send_to: "G-SLX50BGDQK" });
    });
    if (tag) {
      // Google's tag may batch subsequent hits. Wait for the expected intercepted
      // events instead of assuming a fixed 2.7-second network delivery time.
      const until = Date.now() + 15000;
      while (Date.now() < until) {
        const payload = requests.flat().join("&");
        if ((payload.match(/en=page_view\b/g) || []).length >= 2 && /en=plan_selected/.test(payload)) break;
        await page.waitForTimeout(250);
      }
    }
    const commands = await page.evaluate(() => window.dataLayer
      .filter(item => ["config", "event"].includes(item[0])).map(item => Array.from(item)));
    assert.doesNotMatch(JSON.stringify(commands), /PrivateMarker/i);
    const views = commands.filter(item => item[1] === "page_view");
    assert.equal(views.length, 2);
    assert.equal(views[0][2].page_location, origin + "/memorial/view");
    assert.equal(views[1][2].page_location, origin + "/create");
    assert.equal(views[1][2].page_referrer, origin + "/memorial/view");
    assert.equal(scripts, 1);
    if (tag) {
      assert.ok(requests.every(request => !/PrivateMarker/i.test(request.join(""))),
        "Unexpected private marker in a network request");
      const payload = requests.flat().join("&");
      console.log("Intercepted event summary:", JSON.stringify(requests.map(([url, body]) => {
        const parsed = new URL(url);
        const events = [parsed.searchParams, ...body.split("\n").map(line => new URLSearchParams(line))];
        return { host: parsed.hostname, events: events.map(params => params.get("en")).filter(Boolean) };
      })));
      assert.equal((payload.match(/en=page_view\b/g) || []).length, 2);
      assert.match(payload, /en=plan_selected/);
    }
    console.log("PASS page privacy and navigation" + (tag ? " including intercepted Google tag requests" : ""));
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
