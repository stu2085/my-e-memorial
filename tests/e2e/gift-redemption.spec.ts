import { test, expect } from "@playwright/test";

test("gift redemption isolates previous memorial and prefills honoree", async ({ page }) => {
  const user = {
    id: "11111111-1111-4111-8111-111111111111",
    aud: "authenticated",
    role: "authenticated",
    email: "test@example.invalid",
    app_metadata: {},
    user_metadata: {},
    created_at: "2026-01-01T00:00:00Z"
  };

  await page.route("**/*", async route => {
    const url = new URL(route.request().url());

    if (url.hostname === "myem-test.invalid" &&
        url.pathname === "/auth/v1/user") {
      return route.fulfill({ json: user });
    }

    if (url.hostname !== "127.0.0.1") return route.abort();

    if (url.pathname === "/api/gift-claim/test-gift/access") {
      return route.fulfill({
        json: {
          valid: true,
          giftId: "test-gift-id",
          plan: "basic",
          giftType: "memorial",
          memorialId: null,
          honoreeName: "Lisa Stum"
        }
      });
    }

    if (url.pathname.startsWith("/api/")) {
      return route.fulfill({ json: {} });
    }

    return route.continue();
  });

  await page.goto("/");

  await page.evaluate(user => {
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const payload = btoa(JSON.stringify({ sub: user.id, exp }));

    localStorage.setItem("sb-myem-test-auth-token", JSON.stringify({
      access_token: `e30.${payload}.test`,
      refresh_token: "test-refresh",
      expires_at: exp,
      expires_in: 3600,
      token_type: "bearer",
      user
    }));

    localStorage.setItem("memorialDraft", JSON.stringify({
      firstName: "Previous",
      lastName: "Memorial",
      plan: "premium"
    }));

    localStorage.setItem("guidedDraftMemorialId", "999");
  }, user);

  await page.goto("/create?gift=test-gift&plan=premium");

  await expect(page.locator('input[name="firstName"]')).toHaveValue("Lisa");
  await expect(page.getByText("Basic Plan", { exact: true }).first()).toBeVisible();
  await expect(page.locator('input[name="lastName"]')).toHaveValue("Stum");

  expect(await page.evaluate(() =>
    JSON.parse(localStorage.getItem("memorialDraft") || "{}").firstName
  )).toBe("Previous");

  expect(await page.evaluate(() =>
    localStorage.getItem("guidedDraftMemorialId")
  )).toBe("999");

  await page.reload();

  await expect(page.locator('input[name="firstName"]')).toHaveValue("Lisa");
  await expect(page.getByText("Basic Plan", { exact: true }).first()).toBeVisible();
  await expect(page.locator('input[name="lastName"]')).toHaveValue("Stum");
});

test("saved gift resumes only its assigned memorial", async ({ page }) => {
  const user = {
    id: "11111111-1111-4111-8111-111111111111",
    aud: "authenticated",
    role: "authenticated",
    email: "test@example.invalid",
    app_metadata: {},
    user_metadata: {},
    created_at: "2026-01-01T00:00:00Z"
  };

  await page.route("**/*", async route => {
    const url = new URL(route.request().url());

    if (url.hostname === "myem-test.invalid") {
      if (url.pathname === "/auth/v1/user") {
        return route.fulfill({ json: user });
      }

      if (url.pathname === "/rest/v1/memorials") {
        expect(url.searchParams.get("id")).toBe("eq.123");

        return route.fulfill({
          json: {
            id: 123,
            owner_id: user.id,
            slug: "lisa-stum",
            first_name: "Lisa",
            last_name: "Stum",
            plan: "basic",
            payment_status: "paid",
            payment_source: "gift",
            is_draft: true,
            is_published: false,
            is_living_preplan: false,
            guided_current_chapter: "basic-information"
          }
        });
      }

      return route.fulfill({ json: [] });
    }

    if (url.hostname !== "127.0.0.1") return route.abort();

    if (url.pathname === "/api/gift-claim/test-gift/access") {
      return route.fulfill({
        json: {
          valid: true,
          giftId: "test-gift-id",
          plan: "basic",
          giftType: "memorial",
          memorialId: 123,
          honoreeName: "Lisa Stum"
        }
      });
    }

    if (url.pathname.startsWith("/api/")) {
      return route.fulfill({ json: {} });
    }

    return route.continue();
  });

  await page.goto("/");

  await page.evaluate(user => {
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const payload = btoa(JSON.stringify({ sub: user.id, exp }));

    localStorage.setItem("sb-myem-test-auth-token", JSON.stringify({
      access_token: `e30.${payload}.test`,
      refresh_token: "test-refresh",
      expires_at: exp,
      expires_in: 3600,
      token_type: "bearer",
      user
    }));

    localStorage.setItem("memorialDraft", JSON.stringify({
      firstName: "Previous",
      lastName: "Memorial",
      plan: "premium"
    }));

    localStorage.setItem("guidedDraftMemorialId", "999");
  }, user);

  await page.goto("/create?gift=test-gift&edit=999");

  await expect(page).toHaveURL(/edit=123/);
  await expect(page.locator('input[name="firstName"]')).toHaveValue("Lisa");
  await expect(page.getByText("Basic Plan", { exact: true }).first()).toBeVisible();
  await expect(page.locator('input[name="lastName"]')).toHaveValue("Stum");

  expect(await page.evaluate(() =>
    JSON.parse(localStorage.getItem("memorialDraft") || "{}").firstName
  )).toBe("Previous");

  expect(await page.evaluate(() =>
    localStorage.getItem("guidedDraftMemorialId")
  )).toBe("999");
});