// Real React components in an isolated browser with all network requests intercepted.
// Run with MYEM_TEST_CHROMIUM=/path/to/chromium when using a system browser.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const { chromium } = require("@playwright/test");

function compile(file) {
  return ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true
    }
  }).outputText;
}

const modules = Object.fromEntries([
  ["react", "react/cjs/react.production.js"],
  ["react/jsx-runtime", "react/cjs/react-jsx-runtime.production.js"],
  ["react-dom", "react-dom/cjs/react-dom.production.js"],
  ["react-dom/client", "react-dom/cjs/react-dom-client.production.js"],
  ["scheduler", "scheduler/cjs/scheduler.production.js"]
].map(([key, path]) => [key, fs.readFileSync("node_modules/" + path, "utf8")]));

for (const file of [
  "app/components/PrivacyNotice.tsx",
  "app/components/useTrackingDecision.ts",
  "app/privacy-preferences/page.tsx",
  "app/components/ProductionTracking.tsx",
  "app/components/GooglePageTracking.tsx",
  "lib/browser-privacy-preferences.ts",
  "lib/privacy-preferences.ts",
  "lib/tracking-environment.ts",
  "lib/ga4-page.ts",
  "lib/ga4-purchase.ts"
]) modules[file.replace(/\.tsx?$/, "")] = compile(file);
const server = {};
new Function("exports", modules["lib/privacy-preferences"])(server);

const origin = "https://www.myememorial.com";
const decisionPath = "/api/privacy-preferences";
const defaultScenario = {country:"US",region:"PA",master:true,approved:"PA"};
let passed = 0;
const realTag = process.env.GA4_TEST_SCRIPT ? fs.readFileSync(process.env.GA4_TEST_SCRIPT, "utf8") : null;

(async () => {
  const browser = await chromium.launch({
    ...(process.env.MYEM_TEST_CHROMIUM ? {executablePath:process.env.MYEM_TEST_CHROMIUM} : {}),
    args:["--no-sandbox"]
  });
  try {
    async function scenario(name, options, run) {
      const opts = {...defaultScenario, ...options};
      const context = await browser.newContext({serviceWorkers:"block"});
      const requests = [];
      const payloads = [];
      try {
        if (opts.cookies) await context.addCookies(Object.entries(opts.cookies).map(([name,value]) =>
          ({name,value,url:origin})));
        if (opts.clientSignal) await context.addInitScript(() =>
          Object.defineProperty(navigator, "globalPrivacyControl", {value:true, configurable:true}));
        await context.route("**/*", async route => {
          const request = route.request();
          const url = new URL(request.url());
          if (url.origin === origin && url.pathname === decisionPath) {
            if (opts.fail) return route.fulfill({status:503});
            const {cookie = ""} = await request.allHeaders();
            const decision = server.resolveTrackingDecision(cookie, opts.country, opts.region,
              Boolean(opts.signal),opts.master,opts.approved);
            return route.fulfill({contentType:"application/json",body:JSON.stringify(decision)});
          }
          if (url.origin === origin && request.isNavigationRequest()) {
            return route.fulfill({contentType:"text/html",body:"<!doctype html><title>PrivateMarker Person</title><div id='root'></div>"});
          }
          if (url.origin !== origin) {
            requests.push(url.href);
            payloads.push([url.href, request.postData() || "", (await request.allHeaders()).referer || ""]);
          }
          if (realTag && url.hostname === "www.googletagmanager.com" && url.pathname === "/gtag/js") {
            return route.fulfill({status:200,contentType:"application/javascript",body:realTag});
          }
          // Never send a real third-party request, even if a regression loads a tracker.
          return route.fulfill({status:200,contentType:"application/javascript",body:""});
        });
        await context.addInitScript(({modules,origin}) => {
          const cache = {};
          const process = {env:{NODE_ENV:"production"}};
          function resolve(from, name) {
            if (!name.startsWith(".")) return name;
            const parts = from.split("/").slice(0,-1);
            for (const part of name.split("/")) {
              if (part === "..") parts.pop();
              else if (part !== ".") parts.push(part);
            }
            return parts.join("/");
          }
          function load(id) {
            if (cache[id]) return cache[id].exports;
            if (id === "next/navigation") return {usePathname:() => location.pathname};
            if (id === "next/link") return {__esModule:true,default:({children,...props}) =>
              load("react").createElement("a",props,children)};
            if (id.endsWith(".module.css")) return {__esModule:true,default:{notice:"notice",links:"links",accept:"accept"}};
            if (id === "lib/purchase-tracking") return {clearPendingPurchaseTracking() {}};
            if (["app/components/Ga4NavigationTracking","app/components/PurchaseTracking","app/components/CheckoutAnalyticsContext"].includes(id))
              return {__esModule:true,default:() => null};
            if (!modules[id]) throw Error("Unmapped module: " + id);
            const module = {exports:{}};
            cache[id] = module;
            new Function("module","exports","require","process",modules[id])(
              module,module.exports,name => load(resolve(id,name)),process);
            return module.exports;
          }
          window.dataLayer = [];
          document.addEventListener("DOMContentLoaded", () => {
            const React = load("react");
            const root = load("react-dom/client").createRoot(document.getElementById("root"));
            const Production = load("app/components/ProductionTracking").default;
            const Notice = load("app/components/PrivacyNotice").default;
            const Preferences = load("app/privacy-preferences/page").default;
            root.render(React.createElement(React.Fragment,null,
              React.createElement(Production),
              location.pathname === "/privacy-preferences" ? React.createElement(Preferences) : null,
              React.createElement(Notice)));
          });
        }, {modules,origin});
        const page = await context.newPage();
        const errors = [];
        page.on("pageerror",error => errors.push(error.message));
        const notice = page.getByRole("complementary",{name:"Analytics cookies"});
        const tag = page.locator("#_next-ga");
        async function goto(path = "/") {
          await page.goto(origin+path);
          if (opts.fail) await notice.waitFor({state:"visible"}).catch(()=>{});
          else await page.waitForFunction(() => window.__myemTrackingPreferences !== undefined);
          // Wait for React to render the preference request result.
          await page.waitForTimeout(100);
        }
        async function verify(analytics, visible) {
          if (analytics) await tag.waitFor({state:"attached"});
          else assert.equal(await tag.count(),0);
          assert.equal(await notice.isVisible(),visible);
          if (analytics) {
            const commands = await page.evaluate(() => window.dataLayer.map(x => Array.from(x)));
            assert.equal(commands.filter(x => x[0] === "event" && x[1] === "page_view").length,1);
            assert.doesNotMatch(JSON.stringify(commands),/PrivateMarker/);
            assert.equal(commands.find(x => x[0] === "consent")[2].ad_storage,"denied");
          }
          if (realTag && analytics) {
            const deadline = Date.now() + 15000;
            while (Date.now() < deadline && !/en=page_view\b/.test(payloads.flat().join("&"))) await page.waitForTimeout(250);
            // Allow any dispatch following the page_view to occur.
            await page.waitForTimeout(3000);
            const summary = payloads.map(([url, body]) => {
              const parsed = new URL(url);
              const params = [parsed.searchParams, ...body.split("\n").map(line => new URLSearchParams(line))];
              return {host: parsed.hostname, events: params.map(p => p.get("en")).filter(Boolean)};
            });
            console.log("Full consent actual tag request summary:", JSON.stringify(summary));
            assert.match(payloads.flat().join("&"), /en=page_view\b/);
            assert.doesNotMatch(payloads.flat().join("&"), /PrivateMarker/i);
            assert.ok(requests.every(url => /^(www\.googletagmanager\.com|analytics\.google\.com|(?:[a-z0-9-]+\.)?google-analytics\.com)$/.test(new URL(url).hostname)),
              "Unexpected external tracker hosts: " + [...new Set(requests.map(url => new URL(url).hostname))].join(", "));
          } else {
            assert.ok(requests.every(url => new URL(url).hostname === "www.googletagmanager.com"),
              "Unexpected external tracker: " + requests.join(", "));
          }
          assert.deepEqual(errors,[]);
        }
        await run({page,notice,tag,goto,verify});
        passed++;
        console.log("PASS " + name);
      } finally { await context.close(); }
    }
    await scenario("Approved state: one sanitized page view, no banner, old ad consent ignored",
      {cookies:{myem_advertising:"granted"}},async ({goto,verify,page}) => {
      await goto("/memorial/PrivateMarker?token=PrivateMarker");
      await verify(true,false);
      assert.equal((await page.evaluate(()=>window.__myemTrackingPreferences)).advertising,false);
    });
    if (realTag) {
      console.log("PASS full production consent + actual Google tag; requests intercepted");
      return;
    }
    await scenario("Master switch off: no tracking, banner", {master:false},
      async ({goto,verify}) => {await goto();await verify(false,true);});
    await scenario("Nonapproved state: no tracking, banner", {region:"WA"},
      async ({goto,verify}) => {await goto();await verify(false,true);});
    await scenario("International visitor: no tracking, banner", {country:"DE",region:""},
      async ({goto,verify}) => {await goto();await verify(false,true);});
    await scenario("Explicit decline overrides state default", {cookies:{myem_analytics:"denied"}},
      async ({goto,verify}) => {await goto();await verify(false,false);});
    await scenario("Explicit international consent", {country:"DE",region:"",cookies:{myem_analytics:"granted"}},
      async ({goto,verify}) => {await goto();await verify(true,false);});
    await scenario("Browser GPC overrides approved default", {clientSignal:true},
      async ({goto,verify}) => {await goto();await verify(false,false);});
    await scenario("Server privacy signal overrides explicit permission", {signal:true,cookies:{myem_analytics:"granted"}},
      async ({goto,verify}) => {await goto();await verify(false,false);});
    await scenario("API failure: no tracking with consent prompt available", {fail:true},
      async ({goto,verify}) => {await goto();await verify(false,true);});
    await scenario("Consent button persists choice and reloads", {master:false},
      async ({goto,page,notice,verify}) => {
        await goto();
        await Promise.all([page.waitForEvent("load"), notice.getByRole("button",{name:"Allow analytics"}).click()]);
        await page.waitForFunction(() => window.__myemTrackingPreferences?.analytics === true);
        await verify(true,false);
        assert.match(await page.evaluate(()=>document.cookie),/myem_analytics=granted/);
      });
    await scenario("Preferences page shows default status; declining reloads and disables tracking", {},
      async ({goto,page,verify}) => {
        await goto("/privacy-preferences");
        await page.getByText("Analytics: Enabled by default in your region").waitFor();
        await verify(true,false);
        await Promise.all([page.waitForEvent("load"),page.getByRole("button",{name:"Decline analytics"}).click()]);
        await page.getByText("Analytics: Declined").waitFor();
        await verify(false,false);
        assert.match(await page.evaluate(()=>document.cookie),/myem_analytics=denied/);
      });
    console.log(passed + " browser privacy tests passed; every third-party request was intercepted.");
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
