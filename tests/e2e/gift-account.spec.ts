import { test, expect } from "@playwright/test";

const recipient = "recipient+gift@example.invalid";
const invitation = "/gift/claim/switch-test";

function makeSession(email: string) {
  const id = email === recipient ? "recipient" : "other";
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const payload = Buffer.from(JSON.stringify({ sub: id, exp })).toString("base64url");
  return {
    access_token: `e30.${payload}.test`,
    refresh_token: "test-refresh", expires_at: exp, expires_in: 3600, token_type: "bearer",
    user: { id, email, aud: "authenticated", role: "authenticated", app_metadata: {},
      user_metadata: {}, created_at: "2026-01-01T00:00:00Z" },
  };
}

for (const action of ["invitation", "navigation", "signup"] as const) {
  test(`gift account switch via ${action} retains invitation and recipient`, async ({page}) => {
    let session = makeSession("other@example.invalid");
    let claims = 0;
    await page.route("**/*", async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.hostname === "myem-test.invalid") {
        if (url.pathname === "/auth/v1/user") return route.fulfill({json: session.user});
        if (url.pathname === "/auth/v1/logout") {
          expect(url.searchParams.get("scope")).toBe("local");
          return route.fulfill({status: 204});
        }
        if (url.pathname === "/auth/v1/token") {
          expect(request.postDataJSON().email).toBe(recipient);
          session = makeSession(recipient);
          return route.fulfill({json: session});
        }
        return route.fulfill({json: []});
      }
      if (url.hostname !== "127.0.0.1") return route.abort();
      if (url.pathname === "/api/gift-claim/switch-test") {
        return route.fulfill({json: {gift: {recipientEmail: recipient, recipientName: "Sam",
          purchaserName: "Chris", plan: "plus", giftType: "personal", claimed: action === "navigation"}}});
      }
      if (url.pathname === "/api/gift-claim/switch-test/claim") {
        expect(request.headers().authorization).toBe("Bearer " + session.access_token);
        expect(session.user.email).toBe(recipient);
        claims++;
        return route.fulfill({json: {plan: "plus"}});
      }
      if (url.pathname.startsWith("/api/")) return route.fulfill({json: {}});
      return route.continue();
    });
    await page.goto("/");
    await page.evaluate(value => {
      localStorage.setItem("sb-myem-test-auth-token", JSON.stringify(value));
      sessionStorage.setItem("myememorial:account-email-prefill", "stale@example.invalid");
    }, session);
    await page.goto(invitation);
    await expect(page.getByText("You are signed in with a different email address.")).toBeVisible();
    if (action === "navigation") {
      const menu = page.getByRole("button", {name: "Menu", exact: true});
      if (await menu.isVisible()) await menu.click();
      await page.getByRole("button", {name: "Log Out", exact: true}).click();
    } else {
      await page.getByRole("button", {name: /Log Out and Use/}).click();
    }
    await page.getByRole("link", {name: action === "signup" ? "Create New Account" : "I Already Have an Account"}).click();
    const email = page.getByPlaceholder("Email", {exact: true});
    await expect(email).toHaveValue(recipient);
    const params = new URL(page.url()).searchParams;
    expect(params.has("email")).toBe(false);
    expect(params.get("redirect")).toBe(invitation + "?autoClaim=1");
    expect(claims).toBe(0);
    if (action === "signup") {
      await expect(page.getByPlaceholder("Confirm Email")).toHaveValue("");
      return;
    }
    await page.getByPlaceholder("Password", {exact: true}).fill("TestPassword123!");
    await page.evaluate(() => {
      const field = document.createElement("input");
      field.type = "hidden";
      field.name = "cf-turnstile-response";
      field.value = "mock-response";
      document.body.appendChild(field);
    });
    await page.locator("form button[type=submit]").click();
    if (action === "navigation") {
      await page.getByRole("button", {name: "Continue Creating Your Memorial"}).click();
    }
    await expect(page).toHaveURL(/\/create\?gift=switch-test&plan=plus&mode=personal/);
    expect(claims).toBe(action === "navigation" ? 0 : 1);
  });
}
