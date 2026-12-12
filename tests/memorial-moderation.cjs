const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const sharp = require("sharp");

let categories = {};
let approved = false;
let apiAvailable = true;
let apiCalls = 0;
let publicUploads = 0;
let recordedPhotos = 0;
let acceptedUrls = [];
let image;

const review = {
  isApproved: () => approved,
  reject: async (...args) => ({
    status: 422,
    error: "Rejected content",
    reviewable: args[4] !== false
  })
};

const db = {
  storage: {
    from(bucket) {
      return {
        download: async () => ({
          data: new Blob([image]),
          error: null
        }),
        upload: async () => {
          if (bucket === "memorial-photos") publicUploads++;
          return { error: null };
        },
        remove: async () => ({ error: null }),
        getPublicUrl: () => ({
          data: { publicUrl: "https://example.invalid/photo.jpg" }
        })
      };
    }
  },
  from() {
    return {
      insert: async () => {
        recordedPhotos++;
        return { error: null };
      },
      select() {
        return {
          eq() { return this; },
          in(field) {
            if (field === "public_url") {
              return Promise.resolve({
                data: acceptedUrls.map(public_url => ({ public_url })),
                error: null
              });
            }
            return this;
          }
        };
      }
    };
  }
};

function loadModule(path) {
  const compiled = ts.transpileModule(
    fs.readFileSync(path, "utf8"),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true
      }
    }
  ).outputText;

  const mod = { exports: {} };

  function mockRequire(name) {
    if (name === "server-only") return {};
    if (name === "@supabase/supabase-js") {
      return { createClient: () => db };
    }
    if (name === "./memorial-moderation-reviews") {
      return {
        createModerationReviewSession: async () => review
      };
    }
    return require(name);
  }

  new Function("require", "module", "exports", compiled)(
    mockRequire, mod, mod.exports
  );

  return mod.exports;
}

process.env.OPENAI_MODERATION_API_KEY = "test-only";

global.fetch = async (_, options) => {
  apiCalls++;
  const body = JSON.parse(options.body);

  return {
    ok: apiAvailable,
    json: async () => ({
      results: body.input.map(() => ({ categories }))
    })
  };
};

async function main() {
  const { screenMemorialText } =
    loadModule("lib/memorial-moderation.ts");

  const { screenMemorialPhotos } =
    loadModule("lib/memorial-photo-moderation.ts");

  const { releaseScreenedPhotograph } =
    loadModule("lib/release-screened-photograph.ts");

  assert.equal(
    await screenMemorialText(
      { life_story: "A loving grandfather." }, {}, review
    ), null
  );
  console.log("PASS 1: Appropriate memorial text accepted");

  assert.equal(
    (await screenMemorialText(
      { life_story: "bullshit" }, {}, review
    )).status, 422
  );
  console.log("PASS 2: Prohibited language rejected");

  categories = { harassment: true };

  assert.equal(
    (await screenMemorialText(
      { life_story: "Test entry" }, {}, review
    )).status, 422
  );
  console.log("PASS 3: AI-flagged text rejected");

  approved = true;

  assert.equal(
    await screenMemorialText(
      { life_story: "Test entry" }, {}, review
    ), null
  );
  console.log("PASS 4: Approved text accepted");

  categories = { "sexual/minors": true };

  assert.equal(
    (await screenMemorialText(
      { life_story: "Simulated restricted entry" }, {}, review
    )).reviewable, false
  );
  console.log("PASS 5: Restricted content cannot be overridden");

  const previousCalls = apiCalls;

  assert.equal(
    await screenMemorialText(
      { life_story: "Existing text" },
      { life_story: "Existing text" },
      review
    ), null
  );

  assert.equal(apiCalls, previousCalls);
  console.log("PASS 6: Unchanged memorial text not rescreened");

  approved = false;
  categories = {};
  apiAvailable = false;

  assert.equal(
    (await screenMemorialText(
      { life_story: "New text" }, {}, review
    )).status, 503
  );
  console.log("PASS 7: Screening outage blocks new content");

  apiAvailable = true;

  const photo = "https://example.invalid/photo.jpg";
  const previous = { featured_photo_url: photo };

  assert.equal(
    await screenMemorialPhotos(
      previous, previous, "owner", "test-memorial"
    ), null
  );
  console.log("PASS 8: Existing photograph preserved");

  assert.equal(
    (await screenMemorialPhotos(
      previous, {}, "owner", "test-memorial"
    )).status, 422
  );
  console.log("PASS 9: Unscreened photograph rejected");

  acceptedUrls = [photo];

  assert.equal(
    await screenMemorialPhotos(
      previous, {}, "owner", "test-memorial"
    ), null
  );
  console.log("PASS 10: Screened photograph accepted");

  image = await sharp({
    create: {
      width: 64,
      height: 64,
      channels: 3,
      background: "white"
    }
  }).png().toBuffer();

  categories = { sexual: true };

  const release = () => releaseScreenedPhotograph(
    "test-owner", "test-memorial", "owner/test/photo"
  );

  assert.equal((await release()).status, 422);
  assert.equal(publicUploads, 0);
  console.log("PASS 11: Rejected photograph not released publicly");

  approved = true;

  assert.equal((await release()).status, 200);
  assert.equal(publicUploads, 1);
  assert.equal(recordedPhotos, 1);
  console.log("PASS 12: Approved photograph released and recorded");

  categories = { "sexual/minors": true };

  assert.equal((await release()).status, 422);
  assert.equal(publicUploads, 1);
  console.log("PASS 13: Restricted photograph cannot be overridden");

  approved = false;
  categories = {};
  apiAvailable = false;

  assert.equal((await release()).status, 503);
  assert.equal(publicUploads, 1);
  console.log("PASS 14: Screening outage prevents photograph release");

  console.log("\nALL 14 MODERATION TESTS PASSED");
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
