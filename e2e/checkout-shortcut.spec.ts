import { expect, test, type Page } from "@playwright/test";

async function sample(page: Page) {
  const menu: Record<string, unknown[]> = {
    menu_categories: [{ id: "drinks", name: "Drinks" }],
    menu_items: [{ id: "tea", name: "Tea", category_id: "drinks", price_cents: 150 }],
    menu_modifiers: [],
  };
  await page.route("https://e2e.invalid/**", (r) => {
    const table = new URL(r.request().url()).pathname.split("/").pop()!;
    if (!menu[table]) return r.abort();
    return r.fulfill({
      json: menu[table],
      headers: {
        "access-control-allow-origin": "*",
        "access-control-allow-headers": "*",
        "access-control-allow-methods": "GET,OPTIONS",
      },
    });
  });
  await page.goto("/menu");
  await page.getByRole("button", { name: /reject non-essential/i }).click();
  await page.getByRole("button", { name: "Collection", exact: true }).click();
  return menu;
}

const privateLinks = 'a[href^="/jury-menu"],a[href^="/judges"],a[href^="/juror"]';

test("right drawer adds a dish and offers checkout without searching for the basket", async ({
  page,
}) => {
  test.setTimeout(75000);
  await sample(page);
  await expect(page.locator(privateLinks)).toHaveCount(0);
  const checkout = page.getByRole("link", { name: "Checkout", exact: true });
  await expect(checkout).toHaveCount(0);
  await page.getByRole("button", { name: "All categories" }).click();
  const drawer = page.getByRole("dialog", { name: "Categories" });
  await expect(drawer).toHaveCSS("right", "0px");
  await drawer.getByRole("link", { name: "Drinks" }).click();
  await page.getByRole("button", { name: "Add Tea", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(checkout).toBeInViewport();
  await expect(checkout).toContainText("£1.50");
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(checkout).toBeInViewport();
  await checkout.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/checkout$/);
  await expect(page.locator(privateLinks)).toHaveCount(0);
  await expect(page.getByText(/judges’ room|jury vouchers|court services/i)).toHaveCount(0);
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("cafe1_cart_v1")!).items[0].menu_item_id,
    ),
  ).toBe("tea");
});
test("drawer checkout stops on changed pricing and never substitutes another dish", async ({
  page,
}) => {
  test.setTimeout(75000);
  const data = await sample(page);
  await page.getByRole("button", { name: "Add Tea", exact: true }).click();
  await page.getByRole("button", { name: "All categories" }).click();
  data.menu_items = [{ id: "tea", name: "Tea", category_id: "drinks", price_cents: 250 }];
  await page
    .getByRole("dialog", { name: "Categories" })
    .getByRole("link", { name: "Checkout" })
    .click();
  await expect(page.getByText(/Prices or choices changed/)).toBeVisible();
  await expect(page).toHaveURL(/\/cart$/);
  await expect(page.getByRole("link", { name: "Checkout", exact: true })).toHaveCount(0);
});
test("private account entry ignores an old tab handle and keeps room details off the sign-in screen", async ({
  page,
}) => {
  await page.route("https://e2e.invalid/**", (route) => route.abort());
  await page.addInitScript(() =>
    sessionStorage.setItem(
      "cafe1-tab",
      JSON.stringify({ judicial: true, code: "J:expired", name: "Old account" }),
    ),
  );
  await page.goto("/judges");
  await expect(page.getByLabel("Your private code")).toHaveAttribute("type", "password");
  await expect(page.getByText(/Judges’ room|weekly tab|Old account/i)).toHaveCount(0);
  await expect(page.locator(privateLinks)).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Add / })).toHaveCount(0);
});
