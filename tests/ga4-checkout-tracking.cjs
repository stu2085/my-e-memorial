const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");

const source = fs.readFileSync("lib/funnel-tracking.ts", "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2020
  }
}).outputText;

function setup(enabled = true, fail = false, preferences = {
  analytics: true,
  advertising: true
}) {
  const events = [];
  const timers = new Map();
  let id = 0;

  const window = {
    __myemTrackingPreferences: preferences,
    dataLayer: {
      push(command) {
        if (fail) throw new Error("Analytics unavailable");
        events.push(Array.from(command));
      }
    },
    setTimeout(callback, delay) {
      timers.set(++id, { callback, delay });
      return id;
    },
    clearTimeout(id) {
      timers.delete(id);
    }
  };

  const exports = {};
  vm.runInNewContext(compiled, {
    exports,
    window,
    require: () => ({
      isProductionTrackingAllowed: () => enabled
    })
  });

  return {
    events,
    timers,
    start: exports.trackPaidCheckoutStart,
    funnel: exports.trackFunnel
  };
}

async function main() {
  let passed = 0;

  for (const type of ["departed", "living"]) {
    for (const plan of ["basic", "plus", "premium"]) {
      const test = setup();
      const pending = test.start({
        plan,
        memorial_type: type
      });

      assert.equal(test.events.length, 1);
      const [command, event, params] = test.events[0];

      assert.equal(command, "event");
      assert.equal(event, "begin_checkout");
      assert.equal(params.plan, plan);
      assert.equal(params.memorial_type, type);
      assert.equal(params.transport_type, "beacon");
      assert.equal(params.event_timeout, 1000);
      assert.deepEqual(Array.from(params.send_to), [
        "G-SLX50BGDQK",
        "AW-18425931513"
      ]);

      params.event_callback();
      await pending;
      assert.equal(test.timers.size, 0);
      console.log("PASS", type, plan);
      passed++;
    }
  }

  {
    const test = setup();
    const pending = test.start({
      plan: "basic", memorial_type: "departed"
    });
    const timer = [...test.timers.values()][0];
    assert.equal(timer.delay, 1000);
    timer.callback();
    await pending;
    console.log("PASS missing callback fallback");
    passed++;
  }

  {
    const test = setup(true, true);
    await test.start({
      plan: "basic", memorial_type: "departed"
    });
    assert.equal(test.timers.size, 0);
    console.log("PASS analytics failure fallback");
    passed++;
  }

  {
    const test = setup();
    const pending = test.start({
      plan: "premium", memorial_type: "living"
    });
    const callback = test.events[0][2].event_callback;
    const timer = [...test.timers.values()][0];
    timer.callback();
    callback();
    callback();
    await pending;
    assert.equal(test.events.length, 1);
    assert.equal(test.timers.size, 0);
    console.log("PASS repeated and late callbacks");
    passed++;
  }

  {
    const test = setup(false);
    await test.start({
      plan: "plus", memorial_type: "living"
    });
    assert.equal(test.events.length, 0);
    assert.equal(test.timers.size, 0);
    console.log("PASS localhost tracking disabled");
    passed++;
  }


  {
    const test = setup();
    const pending = test.start({
      plan: "basic",
      memorial_type: "departed"
    }, "server");

    assert.equal(test.events.length, 1);
    const params = test.events[0][2];

    assert.equal(params.send_to, "AW-18425931513");

    params.event_callback();
    await pending;

    console.log("PASS server ownership routes browser event to Ads only");
    passed++;
  }

  {
    const test = setup();
    const pending = test.start({
      plan: "premium",
      memorial_type: "living"
    }, "unknown");

    assert.equal(test.events.length, 1);

    const params = test.events[0][2];

    assert.deepEqual(Array.from(params.send_to), [
      "G-SLX50BGDQK",
      "AW-18425931513"
    ]);

    params.event_callback();
    await pending;

    console.log("PASS unknown ownership preserves browser fallback");
    passed++;
  }


  for (const [name, preferences, owner, destination] of [
    ["analytics only", {analytics: true, advertising: false}, "browser", "G-SLX50BGDQK"],
    ["advertising only", {analytics: false, advertising: true}, "browser", "AW-18425931513"],
    ["both declined", {analytics: false, advertising: false}, "browser", null],
    ["preferences unavailable", null, "browser", null],
    ["server owned with ads declined", {analytics: true, advertising: false}, "server", null],
    ["server owned with ads allowed", {analytics: true, advertising: true}, "server", "AW-18425931513"]
  ]) {
    const test = setup(true, false, preferences);

    const pending = test.start({
      plan: "basic",
      memorial_type: "departed"
    }, owner);

    if (destination === null) {
      assert.equal(test.events.length, 0);
      assert.equal(test.timers.size, 0);
    } else {
      assert.equal(test.events.length, 1);
      const params = test.events[0][2];
      assert.equal(params.send_to, destination);
      params.event_callback();
    }

    await pending;
    assert.equal(test.timers.size, 0);
    console.log("PASS " + name);
    passed++;
  }

  {
    const test = setup();
    test.funnel("plan_selected", {plan: "basic"});
    assert.equal(test.events.length, 1);
    assert.equal(
      test.events[0][2].send_to,
      "G-SLX50BGDQK"
    );
    console.log("PASS funnel event explicitly routed to GA4");
    passed++;
  }

  {
    const test = setup(true, false, {
      analytics: false,
      advertising: true
    });
    test.funnel("plan_selected", {plan: "basic"});
    assert.equal(test.events.length, 0);
    console.log("PASS analytics declined blocks funnel event");
    passed++;
  }

  console.log(`${passed} checkout tracking helper tests passed.`);
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
