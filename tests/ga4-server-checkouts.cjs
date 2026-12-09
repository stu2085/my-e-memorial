const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

function load(file, dependencies = {}) {
  const source = fs.readFileSync(file, "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020
    }
  }).outputText;

  const exports = {};
  new Function("require", "exports", compiled)(
    name => dependencies[name] || require(name),
    exports
  );
  return exports;
}

const purchase = load("lib/ga4-purchase.ts");

const {
  canReportServerCheckout: allowed,
  buildGa4Checkout: build,
  sendGa4Checkout: send
} = load("lib/ga4-checkout.ts", {
  "./ga4-purchase": purchase
});

let passed = 0;

function test(name, fn) {
  fn();
  passed++;
  console.log("PASS " + name);
}

process.env.VERCEL_ENV = "production";
process.env.GA4_SERVER_CHECKOUTS_ENABLED = "true";
process.env.GA4_API_SECRET = "mock-test-secret";
process.env.GA4_INTERNAL_IPS = "192.0.2.10";

function request(ip = "192.0.2.20", headers = {}) {
  return new Request(
    "https://www.myememorial.com/api/checkout",
    {
      headers: {
        "x-vercel-forwarded-for": ip,
        ...headers
      }
    }
  );
}

test("Eligible external visitor", () => {
  assert.equal(allowed(request(), true), true);
});

test("Internal IPv4 excluded", () => {
  assert.equal(allowed(request("192.0.2.10"), true), false);
});

test("Mapped internal IPv6 excluded", () => {
  assert.equal(
    allowed(request("::ffff:192.0.2.10"), true), false
  );
});

test("Missing visitor IP excluded", () => {
  assert.equal(allowed(request(""), true), false);
});

test("Invalid visitor IP excluded", () => {
  assert.equal(allowed(request("invalid"), true), false);
});

test("Analytics permission denied", () => {
  assert.equal(allowed(request(), false), false);
});

test("Global Privacy Control respected", () => {
  assert.equal(
    allowed(request("192.0.2.20", {"sec-gpc": "1"}), true),
    false
  );
});

test("Do Not Track respected", () => {
  assert.equal(
    allowed(request("192.0.2.20", {"dnt": "1"}), true),
    false
  );
});

test("Disabled feature switch", () => {
  process.env.GA4_SERVER_CHECKOUTS_ENABLED = "false";
  assert.equal(allowed(request(), true), false);
  process.env.GA4_SERVER_CHECKOUTS_ENABLED = "true";
});

test("Preview environment excluded", () => {
  process.env.VERCEL_ENV = "preview";
  assert.equal(allowed(request(), true), false);
  process.env.VERCEL_ENV = "production";
});

test("Missing internal IP configuration", () => {
  delete process.env.GA4_INTERNAL_IPS;
  assert.equal(allowed(request(), true), false);
  process.env.GA4_INTERNAL_IPS = "192.0.2.10";
});

const prices = {basic: 4995, plus: 6995, premium: 8995};

function session(plan = "basic", type = "departed") {
  return {
    id: "cs_live_mock",
    livemode: true,
    mode: "payment",
    amount_subtotal: prices[plan],
    currency: "usd",
    metadata: {
      checkoutType: "standard",
      plan,
      memorial_type: type,
      ga4_client_id: "123456.123456",
      ga4_session_id: "123456"
    }
  };
}

for (const type of ["departed", "living"]) {
  for (const plan of Object.keys(prices)) {
    test(type + " " + plan, () => {
      const result = build(session(plan, type));
      assert.ok(result);
      const event = result.payload.events[0];
      assert.equal(event.name, "begin_checkout");
      assert.equal(event.params.plan, plan);
      assert.equal(event.params.memorial_type, type);
      assert.equal(event.params.value, prices[plan] / 100);
      assert.equal(event.params.items.length, 1);
      assert.equal(event.params.session_id, 123456);
    });
  }
}

test("Free-to-paid upgrade included", () => {
  const s = session();
  Object.assign(s.metadata, {
    checkoutType: "upgrade",
    fromPlan: "free",
    toPlan: "basic"
  });
  assert.ok(build(s));
});

test("Paid-to-paid upgrade excluded", () => {
  const s = session();
  Object.assign(s.metadata, {
    checkoutType: "upgrade",
    fromPlan: "basic",
    toPlan: "plus"
  });
  assert.equal(build(s), null);
});

for (const type of [
  "gift", "extra_videos", "premium_video_pack",
  "renewal", "celebration_presentation"
]) {
  test(type + " excluded", () => {
    const s = session();
    s.metadata.checkoutType = type;
    assert.equal(build(s), null);
  });
}

test("Missing GA4 client ID excluded", () => {
  const s = session();
  delete s.metadata.ga4_client_id;
  assert.equal(build(s), null);
});

test("Missing GA4 session ID excluded", () => {
  const s = session();
  delete s.metadata.ga4_session_id;
  assert.equal(build(s), null);
});

test("Stripe test-mode session excluded", () => {
  const s = session();
  s.livemode = false;
  assert.equal(build(s), null);
});

async function main() {
  const payload = build(session()).payload;
  let calls = 0;

  const status = await send(
    payload,
    "mock-test-secret",
    async (url, options) => {
      calls++;
      assert.equal(url.hostname, "www.google-analytics.com");
      assert.equal(options.method, "POST");
      assert.equal(
        JSON.parse(options.body).events[0].name,
        "begin_checkout"
      );
      return {status: 204};
    }
  );

  assert.equal(status, 204);
  assert.equal(calls, 1);
  console.log("PASS simulated server delivery");
  passed++;


  const { deliverGa4Checkout: deliver } =
    load("lib/ga4-checkout.ts", {
      "./ga4-purchase": purchase
    });

  function database() {
    const rows = new Map();

    return {
      rows,
      from(table) {
        assert.equal(table, "ga4_checkout_deliveries");
        return {
          async insert(row) {
            if (rows.has(row.checkout_id)) {
              return {error: {code: "23505"}};
            }
            rows.set(row.checkout_id, {...row});
            return {error: null};
          },
          update(fields) {
            return {
              async eq(column, id) {
                assert.equal(column, "checkout_id");
                Object.assign(rows.get(id), fields);
                return {error: null};
              }
            };
          }
        };
      }
    };
  }

  {
    const db = database();
    let count = 0;
    const mock = async () => {
      count++;
      return {status: 204};
    };

    assert.equal(await deliver(
      db, session(), "mock", mock
    ), "http_accepted");

    assert.equal(count, 1);
    assert.equal(
      db.rows.get("cs_live_mock").status,
      "http_accepted"
    );

    console.log("PASS successful delivery recorded");
    passed++;

    assert.equal(await deliver(
      db, session(), "mock", mock
    ), "duplicate");

    assert.equal(count, 1);
    console.log("PASS repeated delivery prevented");
    passed++;
  }

  {
    const db = database();
    let count = 0;
    const mock = async () => {
      count++;
      return {status: 204};
    };

    const results = await Promise.all([
      deliver(db, session(), "mock", mock),
      deliver(db, session(), "mock", mock)
    ]);

    assert.equal(count, 1);
    assert.ok(results.includes("duplicate"));
    assert.ok(results.includes("http_accepted"));
    console.log("PASS concurrent duplicate prevented");
    passed++;
  }

  {
    const db = database();
    assert.equal(await deliver(
      db, session(), "mock",
      async () => ({status: 500})
    ), "failed");

    console.log("PASS Google HTTP failure recorded");
    passed++;
  }

  {
    const db = database();
    assert.equal(await deliver(
      db, session(), "mock",
      async () => { throw new Error("Network failure"); }
    ), "uncertain");

    assert.equal(await deliver(
      db, session(), "mock",
      async () => { throw new Error("Must not resend"); }
    ), "duplicate");

    console.log("PASS uncertain delivery not resent");
    passed++;
  }

  {
    const db = {
      from() {
        return {
          async insert() {
            return {error: {code: "mock_failure"}};
          }
        };
      }
    };

    let count = 0;
    await assert.rejects(deliver(
      db, session(), "mock",
      async () => {
        count++;
        return {status: 204};
      }
    ));

    assert.equal(count, 0);
    console.log("PASS database failure prevents sending");
    passed++;
  }


  const { hasCheckoutAnalyticsPermission: permission } =
    load("lib/ga4-checkout.ts", {
      "./ga4-purchase": purchase
    });

  for (const [name, cookie, expected] of [
    ["missing permission denied", "", false],
    ["explicit permission granted",
      "myem_analytics=granted", true],
    ["explicit permission denied",
      "myem_analytics=denied", false],
    ["unrelated cookies denied",
      "other=granted", false],
    ["conflicting permissions denied",
      "myem_analytics=granted; myem_analytics=denied", false],
    ["malformed permission denied",
      "myem_analytics=granted-extra", false]
  ]) {
    test(name, () => {
      assert.equal(
        permission(request("192.0.2.20", {cookie})),
        expected
      );
    });
  }

  console.log(passed + " server checkout tracking tests passed.");
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
