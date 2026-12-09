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

function setup(enabled = true, fail = false) {
  const events = [];
  const timers = new Map();
  let id = 0;

  const window = {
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
    start: exports.trackPaidCheckoutStart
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

  console.log(`${passed} checkout tracking helper tests passed.`);
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
