import { expect, test } from "@playwright/test";
test("search categories and choose an offer without committing an order", async ({ page }) => {
  test.setTimeout(75000);
  const fixtures: Record<string, unknown[]> = {
    menu_categories: [
      { id: "b", name: "Breakfast" },
      { id: "d", name: "Drinks" },
    ],
    menu_items: [
      { id: "eggs", name: "Poached eggs", category_id: "b", price_cents: 450 },
      { id: "tea", name: "Tea", category_id: "d", price_cents: 150, image_url:"/test-tea.png" },
    ],
    menu_modifiers: [],
    cafe1_menu_offers: [
      {
        code: "SYNTHETIC",
        discount_type: "percent",
        discount_value: 15,
        applies_to: "collection",
        min_subtotal_cents: 500,
        first_order_only: true,
        expires_at: null,
      },
    ],
  };
  await page.route("https://e2e.invalid/**", (route) => {
    const key = new URL(route.request().url()).pathname.split("/").pop()!;
    if (!fixtures[key]) return route.abort();
    return route.fulfill({
      json: fixtures[key],
      headers: {
        "access-control-allow-origin": "*",
        "access-control-allow-methods": "GET,POST,OPTIONS",
        "access-control-allow-headers": "*",
      },
    });
  });
  await page.route("**/test-tea.png",route=>route.fulfill({contentType:"image/png",body:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=","base64")}));
  await page.goto("/menu");
  await page.getByRole("button", { name: "Collection", exact: true }).click();
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await page.getByRole("button", { name: /reject non-essential/i }).click();
  await button("All categories").click();
  const finder = page.getByRole("dialog", { name: "Categories" });
  await finder.getByLabel("Find a category").fill("drink");
  await expect(finder.getByRole("link")).toHaveCount(1);
  await finder.getByRole("link", { name: "Drinks" }).click();
  await expect(button("Add Tea")).toBeVisible();
  await expect(button("Add Poached eggs")).toHaveCount(0);
  const panel=page.getByRole("dialog",{name:"Drinks",exact:true});
  await expect(panel).toBeInViewport();
  await expect(panel).toHaveCSS("right","0px");
  await expect(panel.locator(".dish-art")).toHaveAttribute("data-photo","false");
  await expect(panel.locator(".dish-art > svg")).toBeVisible();
  await panel.locator(".c1-pick").click();
  const options=page.getByRole("dialog",{name:"Tea",exact:true});
  await expect(options.locator(".dish-art").first()).toHaveAttribute("data-photo","false");
  const photo = options.getByRole("img", { name: "Tea", exact: true });
  await expect(photo).toHaveAttribute("src", "/test-tea.png");
  await expect(photo).toHaveJSProperty("complete", true);
  await expect.poll(() => photo.evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await options.getByRole("button",{name:"Close"}).click();
  await panel.getByRole("button",{name:"Back to categories"}).click();
  await expect(finder.getByLabel("Find a category")).toHaveValue("drink");
  await finder.getByRole("button",{name:"Close"}).click();
  await expect(button("Add Tea")).toBeVisible();
  await button("Offers").click();
  await expect(page.getByText("15% off", { exact: true })).toBeVisible();
  await button("Choose SYNTHETIC").click();
  await expect(button("Remove SYNTHETIC")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(button("Offers")).toBeFocused();
  await button("Offers").click();
  await button("Remove SYNTHETIC").click();
  await button("Back to menu").click();
  await expect(button("Add Tea")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});
