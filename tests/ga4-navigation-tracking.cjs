const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const { chromium } = require("@playwright/test");

function compile(file) {
  return ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020
    }
  }).outputText;
}

const sources = {
  environment: compile("lib/tracking-environment.ts"),
  funnel: compile("lib/funnel-tracking.ts"),
  clarity: compile("app/components/PublicClarity.tsx")
};

const html = `
<!doctype html>
<html><body>
<a id="sample" href="/memorial/daniel-james-whitmore"
 data-ga4-event="sample_memorial_clicked"
 data-ga4-entry-page="home">Sample Memorial</a>
<a id="recent" href="/memorial/test"
 data-ga4-event="homepage_memorial_clicked"
 data-ga4-entry-page="home"
 data-ga4-carousel-position="2">Recent Memorial</a>
<a id="browse" href="/search"
 data-ga4-event="homepage_browse_memorials_clicked"
 data-ga4-entry-page="home">Browse Memorials</a>
</body></html>`;

async function setup(browser, mode = "callback", local = false) {
  const context = await browser.newContext({
    serviceWorkers: "block"
  });

  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    if (route.request().isNavigationRequest() &&
        ["www.myememorial.com", "127.0.0.1"].includes(url.hostname)) {
      return route.fulfill({
        status: 200,
        contentType: "text/html",
        body: html
      });
    }
    return route.abort();
  });

  await context.addInitScript(({ sources, mode }) => {
    const record = value => {
      const events = JSON.parse(sessionStorage.getItem("ga4-test") || "[]");
      events.push(value);
      sessionStorage.setItem("ga4-test", JSON.stringify(events));
    };

    window.__myemTrackingPreferences = {
      analytics: true,
      advertising: true
    };

    window.dataLayer = [];
    window.dataLayer.push = function (...items) {
      if (mode === "throw") throw new Error("Mock blocked analytics");
      for (const item of items) {
        const args = Array.from(item);
        if (args[0] === "event") {
          record({ name: args[1], params: args[2] });
          const callback = args[2]?.event_callback;
          if (typeof callback === "function") {
            window.__lateCallback = callback;
            if (mode === "callback") queueMicrotask(callback);
          }
        }
      }
      return Array.prototype.push.apply(this, items);
    };

    function load(source, dependencies = {}) {
      const module = { exports: {} };
      new Function("require", "module", "exports", "process", source)(
        name => {
          if (!(name in dependencies)) throw new Error(name);
          return dependencies[name];
        },
        module,
        module.exports,
        { env: { NODE_ENV: "production" } }
      );
      return module.exports;
    }

    document.addEventListener("DOMContentLoaded", () => {
      const environment = load(sources.environment);
      const funnel = load(sources.funnel, {
        "./tracking-environment": environment
      });

      window.__testFunnel = funnel;

      if (location.pathname === "/") {
        window.__myemClarityStarted = true;
        window.clarity = (...args) => record({ clarity: args });
        window.clarity.v = "mock";

        const clarity = load(sources.clarity, {
          react: {
            useEffect: fn => fn(),
            useLayoutEffect: fn => fn()
          },
          "next/navigation": {
            usePathname: () => location.pathname
          },
          "../../lib/tracking-environment": environment,
          "../../lib/funnel-tracking": funnel
        });

        clarity.default();

        document.querySelectorAll("[data-ga4-event]").forEach(link => {
          link.addEventListener("click", () => {
            const params = { entry_page: link.dataset.ga4EntryPage };
            if (link.dataset.ga4CarouselPosition) {
              params.carousel_position = link.dataset.ga4CarouselPosition;
            }
            funnel.trackFunnel(link.dataset.ga4Event, params);
          });
        });
      }

      window.__testReady = true;
    });
  }, { sources, mode });

  const page = await context.newPage();
  await page.goto(local
    ? "http://127.0.0.1:3100/"
    : "https://www.myememorial.com/");
  await page.waitForFunction(() => window.__testReady);
  return { context, page };
}

async function records(page) {
  return page.evaluate(() =>
    JSON.parse(sessionStorage.getItem("ga4-test") || "[]"));
}

(async () => {
  const browser = await chromium.launch();
  let passed = 0;

  async function test(name, fn) {
    await fn();
    passed++;
    console.log("PASS " + name);
  }

  try {
    for (const [id, event, destination] of [
      ["sample", "sample_memorial_clicked", "/memorial/daniel-james-whitmore"],
      ["recent", "homepage_memorial_clicked", "/memorial/test"],
      ["browse", "homepage_browse_memorials_clicked", "/search"]
    ]) {
      await test(event + " exactly once before navigation", async () => {
        const { context, page } = await setup(browser);
        await page.locator("#" + id).click();
        await page.waitForURL(url => url.pathname === destination);
        const events = await records(page);
        const matches = events.filter(e => e.name === event);
        assert.equal(matches.length, 1);
        assert.equal(matches[0].params.entry_page, "home");
        assert.equal(matches[0].params.send_to, "G-SLX50BGDQK");
        if (id === "recent") {
          assert.equal(matches[0].params.carousel_position, "2");
        }
        assert.ok(events[0].clarity.includes("stop"));
        await context.close();
      });
    }

    await test("Ctrl-click tracks once and leaves homepage open", async () => {
      const { context, page } = await setup(browser);
      const popupPromise = context.waitForEvent("page");
      await page.locator("#sample").click({ modifiers: ["Control"] });
      await popupPromise;
      assert.equal(new URL(page.url()).pathname, "/");
      assert.equal((await records(page)).filter(
        e => e.name === "sample_memorial_clicked").length, 1);
      await context.close();
    });

    await test("Missing Google callback does not prevent navigation", async () => {
      const { context, page } = await setup(browser, "blocked");
      await page.locator("#sample").click();
      await page.waitForURL("**/memorial/daniel-james-whitmore", {
        timeout: 5000
      });
      assert.equal((await records(page)).filter(
        e => e.name === "sample_memorial_clicked").length, 1);
      await context.close();
    });

    await test("Analytics exception does not prevent navigation", async () => {
      const { context, page } = await setup(browser, "throw");
      await page.locator("#sample").click();
      await page.waitForURL("**/memorial/daniel-james-whitmore", {
        timeout: 5000
      });
      await context.close();
    });

    await test("Late callback cannot trigger duplicate navigation", async () => {
      const { context, page } = await setup(browser, "blocked");
      await page.evaluate(() => {
        window.__navigationCount = 0;
        window.__testFunnel.trackFunnelBeforeNavigation(
          "sample_memorial_clicked",
          { entry_page: "home" },
          () => window.__navigationCount++
        );
      });
      await page.waitForFunction(() => window.__navigationCount === 1);
      await page.evaluate(() => window.__lateCallback());
      assert.equal(await page.evaluate(() => window.__navigationCount), 1);
      await context.close();
    });

    await test("Localhost tracking remains disabled", async () => {
      const { context, page } = await setup(browser, "callback", true);
      await page.evaluate(() => {
        window.__testFunnel.trackFunnel("sample_memorial_clicked");
      });
      assert.equal((await records(page)).length, 0);
      await context.close();
    });

    console.log(passed + " navigation tracking tests passed.");
    console.log("All external requests mocked or blocked.");
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});