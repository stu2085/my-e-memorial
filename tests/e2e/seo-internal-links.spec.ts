import { test, expect } from "@playwright/test";

test("homepage provides a prominent direct pricing link without removing free start", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Begin Their Free MyEMemorial" })).toBeVisible();
  const pricing = page.getByRole("link", { name: "View Plans & Pricing", exact: true });
  await expect(pricing).toBeVisible();
  await expect(pricing).toHaveAttribute("href", "/plans-pricing");
  await pricing.click();
  await expect(page).toHaveURL(/\/plans-pricing$/);
  await expect(page.getByRole("heading", { name: "Choose the MyEMemorial Plan That Fits the Story You Want to Preserve" })).toBeVisible();
});

const guides = [
  { path: "/create-an-online-memorial", label: "compare memorial websites and pricing" },
  { path: "/free-online-memorial", label: "compare free and paid memorial websites" },
  { path: "/online-memorial-vs-obituary", label: "memorial website comparison" },
  { path: "/keeping-your-loved-ones-memory-alive", label: "explore and compare memorial website options", disclosure: "Is an online memorial different from an obituary?" },
];

for (const guide of guides) {
  test(`contextual comparison link in ${guide.path}`, async ({ page }) => {
    await page.goto(guide.path);
    if (guide.disclosure) {
      await page.getByText(guide.disclosure, { exact: true }).click();
    }
    const link = page.getByRole("link", { name: guide.label, exact: true });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute("href", "/best-memorial-websites");
  });
}
