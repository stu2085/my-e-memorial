import { test, expect } from "@playwright/test";

const user = {
  id: "11111111-1111-4111-8111-111111111111",
  aud: "authenticated",
  role: "authenticated",
  email: "recipient@example.invalid",
  app_metadata: {},
  user_metadata: {},
  created_at: "2026-01-01T00:00:00Z",
};

const exp = Math.floor(Date.now() / 1000) + 3600;
const payload = Buffer.from(
  JSON.stringify({ sub: user.id, exp })
).toString("base64url");

const session = {
  access_token: `e30.${payload}.test`,
  refresh_token: "test-refresh",
  expires_at: exp,
  expires_in: 3600,
  token_type: "bearer",
  user,
};

const firstId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const secondId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const scenarios = [
  {
    name: "cross-device recovery for first gift",
    requestId: firstId,
    returnPath: "/gift/claim/first-gift",
    expected: /\/gift\/claim\/first-gift/,
    status: 200,
    expectRequest: true,
  },
  {
    name: "cross-device recovery for second gift",
    requestId: secondId,
    returnPath: "/gift/claim/second-gift",
    expected: /\/gift\/claim\/second-gift/,
    status: 200,
    expectRequest: true,
  },
  {
    name: "ordinary password reset without recovery identifier",
    requestId: null,
    returnPath: null,
    expected: /\/login/,
    status: 200,
    expectRequest: false,
  },
  {
    name: "invalid recovery identifier",
    requestId: "invalid-recovery-id",
    returnPath: null,
    expected: /\/login/,
    status: 200,
    expectRequest: false,
  },
  {
    name: "expired recovery response",
    requestId: firstId,
    returnPath: null,
    expected: /\/login/,
    status: 200,
    expectRequest: true,
  },
  {
    name: "previously consumed recovery response",
    requestId: firstId,
    returnPath: null,
    expected: /\/login/,
    status: 200,
    expectRequest: true,
  },
  {
    name: "unauthorized recovery response",
    requestId: firstId,
    returnPath: null,
    expected: /\/login/,
    status: 401,
    expectRequest: true,
  },
  {
    name: "unsafe external redirect rejected",
    requestId: firstId,
    returnPath: "https://example.invalid",
    expected: /\/login/,
    status: 200,
    expectRequest: true,
  },
  {
    name: "recovery API unavailable",
    requestId: firstId,
    returnPath: null,
    expected: /\/login/,
    status: 500,
    expectRequest: true,
  },
];

for (const scenario of scenarios) {
  test(scenario.name, async ({ page }) => {
    let passwordUpdated = false;
    let recoveryRequests = 0;

    await page.route("**/*", async route => {
      const url = new URL(route.request().url());
      const method = route.request().method();

      if (url.hostname === "myem-test.invalid") {
        if (url.pathname === "/auth/v1/verify") {
          return route.fulfill({ json: session });
        }

        if (url.pathname === "/auth/v1/user") {
          if (method === "PUT") {
            passwordUpdated = true;
          }

          return route.fulfill({ json: user });
        }

        return route.fulfill({ json: [] });
      }

      if (url.hostname !== "127.0.0.1") {
        return route.abort();
      }

      if (url.pathname === "/api/gift-password-recovery") {
        expect(method).toBe("PUT");
        expect(passwordUpdated).toBe(true);

        expect(
          route.request().headers().authorization
        ).toBe(`Bearer ${session.access_token}`);

        expect(route.request().postDataJSON()).toEqual({
          requestId: scenario.requestId,
        });

        recoveryRequests++;

        return route.fulfill({
          status: scenario.status,
          json: {
            returnPath: scenario.returnPath,
          },
        });
      }

      if (url.pathname.startsWith("/api/")) {
        return route.fulfill({ json: {} });
      }

      return route.continue();
    });

    const query = scenario.requestId
      ? `?recovery_id=${encodeURIComponent(scenario.requestId)}`
      : "";

    await page.goto(
      `/reset-password${query}#token_hash=test-recovery`
    );

    await expect(
      page.getByPlaceholder("New password", { exact: true })
    ).toBeVisible();

    expect(await page.evaluate(() =>
      localStorage.getItem("pendingGiftPasswordReturn")
    )).toBeNull();

    await page.getByPlaceholder(
      "New password", { exact: true }
    ).fill("TestPassword123!");

    await page.getByPlaceholder(
      "Confirm new password"
    ).fill("TestPassword123!");

    await page.getByRole("button", {
      name: "Update Password",
    }).click();

    await expect(page).toHaveURL(scenario.expected);

    expect(passwordUpdated).toBe(true);
    expect(recoveryRequests).toBe(
      scenario.expectRequest ? 1 : 0
    );
  });
}
