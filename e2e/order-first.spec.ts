import { expect, test, type Page } from "@playwright/test";

const tea = "bcb725d1-ec93-4c41-ae59-b1e20a43dbee";
async function setup(page: Page) {
  await page.route("https://e2e.invalid/**", (r) => {
    const rows: Record<string, unknown> = {
      menu_categories: [{ id: "c", name: "Breakfast" }],
      menu_items: [{ id: tea, name: "Breakfast roll", category_id: "c", price_cents: 385 }],
      cafe1_public_favourites: ["Breakfast roll"],
      menu_modifiers: [],
    };
    const table = new URL(r.request().url()).pathname.split("/").pop()!;
    if (!rows[table]) return r.abort();
    return r.fulfill({
      json: rows[table],
      headers: {
        "access-control-allow-origin": "*",
        "access-control-allow-headers": "*",
        "access-control-allow-methods": "GET,POST,OPTIONS",
      },
    });
  });
  await page.route("**/_serverFn/**", (r) => {
    const body = r.request().postData() ?? "";
    if (!body.includes("postcode")) return r.abort();
    const inside = body.includes("AL1 3JU");
    const result = inside
      ? { ok: true, postcode: "AL1 3JU", distance_m: 10, message: "Inside the delivery area." }
      : {
          ok: false,
          postcode: "AL2 3JU",
          message: "Outside the delivery area.",
          partners: [
            {
              label: "Just Eat",
              href: "https://www.just-eat.co.uk/",
              checked: false,
              listing: false,
            },
          ],
        };
    return r.fulfill({ json: { result, context: {} } });
  });
  await page.goto("/menu?category=breakfast");
  await page.getByRole("button", { name: /reject non-essential/i }).click();
  await expect(page.getByRole("heading", { name: "How would you like your order?" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add Breakfast roll" })).toHaveCount(0);
  await page.getByRole("button", { name: "Delivery", exact: true }).click();
}
test("order first rejects an incomplete postcode, offers alternatives and keeps the category and basket", async ({
  page,
}) => {
  await setup(page);
  const input = page.getByLabel("Delivery postcode");
  await input.fill("AL1");
  await input.press("Enter");
  await expect(page.getByText(/Enter a full UK postcode/)).toBeVisible();
  await expect(page.getByText("Check delivery partners")).toHaveCount(0);
  await input.fill("AL2 3JU");
  await input.press("Enter");
  await expect(page.getByText("Outside the delivery area.")).toBeVisible();
  await expect(page.getByRole("link", { name: /Just Eat.*Search on partner/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Dine in instead" })).toBeVisible();
  await page.getByRole("button", { name: "Collect instead" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Breakfast");
  await page.getByRole("button", { name: "Add Breakfast roll" }).click();
  await page.getByRole("button", { name: /Collection.*Change/ }).click();
  await page.getByRole("button", { name: "Dine in", exact: true }).click();
  await page.getByRole("button", { name: "Start ordering" }).click();
  await expect(page.getByRole("button", { name: /Dine in.*Change/ })).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Order actions" }).getByRole("link", { name: "Checkout" }),
  ).toBeVisible();
});
test("order first clears edited checks and opens a trending dish by ID", async ({ page }) => {
  await setup(page);
  const input = page.getByLabel("Delivery postcode");
  await input.fill("al13ju");
  await input.press("Enter");
  const proceed = page.getByRole("button", { name: "Continue with delivery" });
  await expect(proceed).toBeVisible();
  await input.fill("AL2");
  await expect(proceed).toHaveCount(0);
  await input.fill("AL1 3JU");
  await input.press("Enter");
  await proceed.click();
  await expect(page.getByRole("button", { name: /Delivery.*AL1 3JU/ })).toBeVisible();
  await page.getByRole("button", { name: "Trending" }).click();
  const panel = page.getByRole("dialog", { name: "Trending at Café 1" });
  await expect(panel.getByRole("button", { name: "Breakfast", exact: false }).last()).toBeVisible();
  await expect(panel.getByRole("link", { name: /Just Eat/ })).toHaveAttribute(
    "href",
    "https://www.just-eat.co.uk/takeaway/st-albans",
  );
  await panel.getByRole("button", { name: /Breakfast roll/ }).click();
  await expect(page).toHaveURL(new RegExp(tea));
  await expect(page.getByRole("dialog", { name: "Breakfast roll" })).toBeVisible();
});

test("food guide search leads to the selected menu category on narrow screens", async ({
  page,
}) => {
  test.setTimeout(60000);
  await page.setViewportSize({ width: 320, height: 720 });
  await page.route("https://e2e.invalid/**", (r) => {
    if (!r.request().url().includes("/blog_posts")) return r.abort();
    const rows = ["Coffee stops", "Lunch near the court"].map((title, index) => ({
      title,
      id: String(index),
      slug: "sample-" + index,
      tags: [index ? "Wraps" : "Drinks"],
      created_at: "2026-12-01",
    }));
    return r.fulfill({
      json: rows,
      headers: {
        "access-control-allow-origin": "*",
        "access-control-allow-headers": "*",
        "access-control-allow-methods": "GET,OPTIONS",
      },
    });
  });
  await page.goto("/blog");
  await page.getByRole("button", { name: /reject non-essential/i }).click();
  await page.getByRole("searchbox", { name: "Search guides" }).fill("wraps");
  await expect(page.getByRole("heading", { name: "Lunch near the court" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Coffee stops" })).toHaveCount(0);
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Coffee stops" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(321);
  const links = page.getByRole("navigation", { name: "Explore the menu" });
  await links.getByRole("link", { name: "Wraps" }).click();
  await expect(page).toHaveURL(/category=wraps/, { timeout: 20000 });
  await page.getByRole("button", { name: "Dine in", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Wraps");
});

test("contact actions fit narrow screens and open the correct phone and email apps", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.route("https://www.google.com/**", (r) => r.abort());
  await page.goto("/contact");
  await page.getByRole("button", { name: /reject non-essential/i }).click();
  const contact = page.getByRole("main");
  await expect(contact.getByRole("link", { name: /01727 753228/ })).toHaveAttribute(
    "href",
    "tel:+441727753228",
  );
  await expect(contact.getByRole("link", { name: /info@/ })).toHaveAttribute(
    "href",
    "mailto:info@cafe1stalbans.co.uk",
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
