import { expect as baseExpect, test, type Page } from "@playwright/test";
import { dishPath } from "../customer-app/dish-link";

// Vite compiles the first menu route on demand in the full application.
const expect = baseExpect.configure({ timeout: 20_000 });
test.describe.configure({ timeout: 60_000 });

const first = "a1000000-0000-4000-8000-000000000001";
const second = "a1000000-0000-4000-8000-000000000002";
const tea = "a1000000-0000-4000-8000-000000000003";
const missing = "a1000000-0000-4000-8000-000000000004";
const hidden = "a1000000-0000-4000-8000-000000000005";
const privateItem = "a1000000-0000-4000-8000-000000000006";
const orphan = "a1000000-0000-4000-8000-000000000007";
const path = dishPath({ id: second });

async function catalogue(page: Page, failOptions = false) {
  await page.route("https://e2e.invalid/**", async (route) => {
    const url = new URL(route.request().url());
    const table = url.pathname.split("/").pop()!;
    const rows: Record<string, unknown[]> = {
      menu_categories: [
        { id: "food", name: "Breakfast" },
        { id: "drink", name: "Hot Drinks" },
      ],
      menu_items: [
        {
          id: first,
          category_id: "food",
          name: "Roll",
          image_url: "/bad-image.webp",
          price_cents: 300,
          allergens: ["Mustard"],
        },
        {
          id: second,
          category_id: "food",
          name: "Roll",
          description: "Baked to order",
          price_cents: 450,
          allergens: ["Wheat", "Milk"],
        },
        {
          id: tea,
          category_id: "drink",
          name: "Tea",
          price_cents: 150,
          allergens: [],
        },
        {
          id: hidden,
          category_id: "food",
          name: "Breakfast special",
          price_cents: 300,
        },
        {
          id: privateItem,
          category_id: "food",
          name: "Roll",
          juror_menu: true,
          price_cents: 300,
        },
        { id: orphan, category_id: "inactive", name: "Roll", price_cents: 300 },
      ],
      menu_modifiers: [
        {
          id: "wrong",
          item_id: first,
          category_id: "food",
          name: "Sausage",
          group_name: "Filling",
          price_cents: 50,
        },
        {
          id: "egg",
          item_id: second,
          name: "Egg",
          group_name: "Filling",
          group_type: "single",
          required: true,
          price_cents: 50,
        },
        {
          id: "sauce",
          category_id: "food",
          item_id: null,
          name: "Sauce",
          group_name: "Extras",
          price_cents: 25,
        },
      ],
    };
    if (!rows[table]) return route.abort();
    const headers = {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "*",
      "access-control-allow-methods": "GET,OPTIONS",
    };
    if (route.request().method() === "OPTIONS")
      return route.fulfill({ headers, status: 204 });
    expect(url.searchParams.get("active")).toBe("eq.true");
    if (
      table === "menu_items" &&
      url.searchParams.get("select")?.includes("allergens")
    ) {
      expect(url.searchParams.get("juror_menu")).toBe("eq.false");
      expect(url.searchParams.get("site_id")).toBe(
        "eq.cafe1000-0000-4000-8000-000000000001",
      );
      expect(url.searchParams.get("price_cents")).toBe("gt.0");
    }
    if (table === "menu_modifiers" && failOptions)
      return route.fulfill({
        headers,
        status: 403,
        json: { message: "Unavailable" },
      });
    return route.fulfill({ headers, json: rows[table] });
  });
}

test("dish link selects the right duplicate, requires choices and preserves the mixed basket", async ({
  page,
}) => {
  await catalogue(page);
  expect(path).toBe(`/menu?dishId=${second}`);
  await page.goto(dishPath({ id: tea }));
  await page.getByRole("button", { name: "Collection", exact: true }).click();
  const drink = page.getByRole("dialog", { name: "Tea" });
  await expect(drink).toContainText("Allergen information unavailable");
  await expect(drink.getByRole("checkbox")).toHaveCount(0);
  await expect(
    page.getByRole("dialog", { name: "Cookie preferences" }),
  ).toHaveCount(0);
  await drink.getByRole("button", { name: /Add to basket.*£1.50/ }).click();
  await expect(page).toHaveURL(/\/menu\?category=drinks$/);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  await page.getByRole("button", { name: /reject non-essential/i }).click();

  await page.goto(path + "&dish=Tea&price=1");
  const sheet = page.getByRole("dialog", { name: "Roll" });
  await expect(sheet).toContainText("Baked to order");
  await expect(sheet).toContainText("Contains Wheat, Milk");
  await expect(sheet).not.toContainText(/Mustard|Sausage/);
  await expect(
    sheet.getByRole("link", { name: "01727 753228" }),
  ).toHaveAttribute("href", "tel:+441727753228");
  await expect(
    sheet.getByRole("button", { name: /choose at least/i }),
  ).toBeDisabled();
  for (const width of [320, 360, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 720 });
    await expect(sheet.getByRole("button", { name: "Close" })).toBeInViewport();
    await expect(
      sheet.getByRole("button", { name: /choose at least/i }),
    ).toBeInViewport();
    expect(await sheet.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    );
  }
  await page.setViewportSize({ width: 360, height: 740 });
  await sheet.getByRole("radio", { name: /egg/i }).check();
  await sheet.getByRole("checkbox", { name: /sauce/i }).check();
  await sheet.getByRole("textbox").fill("Lightly toasted");
  await sheet.getByRole("button", { name: "Increase quantity" }).click();
  await sheet.getByRole("button", { name: /Add to basket.*£10.50/ }).click();
  await expect(page).toHaveURL(/\/menu\?category=breakfast$/);
  await expect(
    page.getByRole("textbox", { name: "Search the menu" }),
  ).toHaveValue("");
  const basket = page.getByRole("link", { name: /view basket/i });
  await expect(basket).toContainText("£12.00");
  await basket.click();
  await expect(
    page.getByRole("heading", { name: "Your basket" }),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Lightly toasted/)).toBeVisible();
  const lines = await page.evaluate(
    () => JSON.parse(localStorage.getItem("cafe1_cart_v1")!).items,
  );
  expect(lines).toMatchObject([
    { menu_item_id: tea, kitchen: "icova", qty: 1 },
    {
      menu_item_id: second,
      kitchen: "classics",
      qty: 2,
      price_cents: 525,
      modifiers: [{ id: "egg" }, { id: "sauce" }],
    },
  ]);
  await page.goBack();
  await expect(
    page.getByRole("navigation", { name: /Food categories|Menu categories/ }),
  ).toBeVisible();
  await expect(sheet).toHaveCount(0);
});

test("dish link dismisses to the exact card and keeps old search links working", async ({
  page,
}) => {
  await catalogue(page);
  await page.goto(path);
  await page.getByRole("button", { name: "Collection", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Roll" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\/menu\?category=breakfast$/);
  await expect(
    page
      .getByRole("article")
      .filter({ hasText: "Baked to order" })
      .getByRole("button", { name: "Customise Roll" }),
  ).toBeFocused();
  await page.getByRole("button", { name: /reject non-essential/i }).click();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Roll", exact: true }),
  ).toHaveCount(2);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page
    .getByRole("navigation", { name: /Food categories|Menu categories/ })
    .getByRole("link", { name: "Drinks" })
    .click();
  await expect(page.getByRole("button", { name: "Add Tea" })).toBeVisible();
  await page.goto("/menu?dish=Roll");
  await expect(
    page.getByRole("textbox", { name: "Search the menu" }),
  ).toHaveValue("Roll");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(
    await page.evaluate(() => localStorage.getItem("cafe1_cart_v1")),
  ).toBeNull();
});

for (const [reason, id] of Object.entries({
  missing,
  malformed: "malformed",
  otherBrand: tea,
  hidden,
  privateItem,
  orphan,
})) {
  test(`dish link rejects ${reason} without a name fallback`, async ({
    page,
  }) => {
    await catalogue(page);
    await page.goto(`/menu?brand=classics&dishId=${id}&dish=Roll`);
    await page.getByRole("button", { name: "Collection", exact: true }).click();
    await expect(page.getByText(/this dish is unavailable/i)).toBeVisible();
    await expect(page.getByRole("dialog", { name: "Roll" })).toHaveCount(0);
    await expect(
      page.getByRole("textbox", { name: "Search the menu" }),
    ).toHaveValue("");
    expect(
      await page.evaluate(() => localStorage.getItem("cafe1_cart_v1")),
    ).toBeNull();
    if (reason === "missing") {
      await page.getByRole("button", { name: /reject non-essential/i }).click();
      await page.getByRole("button", { name: "Browse the full menu" }).click();
      await expect(page.getByRole("button", { name: "Add Tea" })).toBeVisible();
    }
  });
}

test("dish link fails closed when modifier data is unavailable", async ({
  page,
}) => {
  await catalogue(page, true);
  await page.goto(path);
  await page.getByRole("button", { name: "Collection", exact: true }).click();
  await expect(
    page.getByText(/menu is temporarily unavailable/i),
  ).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Roll" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Add Roll/ })).toHaveCount(0);
});

test("dish link edits the selected preparation without losing the order setup", async ({
  page,
}) => {
  await catalogue(page);
  await page.goto(path);
  await page.getByRole("button", { name: "Collection", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Roll" });
  await dialog.getByRole("radio", { name: /Egg/ }).check();
  await dialog.getByRole("textbox").fill("Toast it");
  await dialog.getByRole("button", { name: /Add to basket/ }).click();
  await page.getByRole("button", { name: /reject non-essential/i }).click();
  await page.evaluate(() =>
    localStorage.setItem(
      "cafe1_order_ctx_v1",
      JSON.stringify({
        mode: "collection",
        schedule_mode: "asap",
        updated_at: Date.now(),
      }),
    ),
  );
  await page.goto("/cart");
  const edit = page.getByRole("button", { name: "Edit Roll" });
  await edit.click();
  await expect(dialog.getByRole("radio", { name: /Egg/ })).toBeChecked();
  await expect(dialog.getByRole("textbox")).toHaveValue("Toast it");
  await dialog.getByRole("textbox").fill("Discard this");
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(page.getByText(/Toast it/)).toBeVisible();
  await edit.click();
  await dialog.getByRole("checkbox", { name: /Sauce/ }).check();
  await dialog.getByRole("textbox").fill("Cut in half");
  await dialog.getByRole("button", { name: "Increase quantity" }).click();
  await dialog.getByRole("button", { name: /Update basket.*10\.50/ }).click();
  await page.reload();
  await expect(page.getByText(/Cut in half/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Remove Roll from basket" }),
  ).toHaveCount(1);
  await expect(
    page.getByRole("link", { name: "Checkout", exact: true }),
  ).toBeInViewport();
  const context = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("cafe1_order_ctx_v1")!),
  );
  expect(context.mode).toBe("collection");
});

test("dish link search can expand beyond one category without dropping the query", async ({
  page,
}) => {
  await catalogue(page);
  await page.goto("/menu?category=breakfast");
  await page.getByRole("button", { name: "Collection", exact: true }).click();
  await page.getByRole("button", { name: /reject non-essential/i }).click();
  const search = page.getByRole("textbox", { name: "Search the menu" });
  await search.fill("drinks tea");
  await page
    .getByRole("button", { name: "Show 1 match across all categories" })
    .click();
  await expect(page.getByRole("button", { name: "Add Tea" })).toBeVisible();
  await expect(search).toHaveValue("drinks tea");
  await expect(
    page.getByRole("heading", { name: "Roll", exact: true }),
  ).toHaveCount(0);
});

test("pop-out finds dishes by price and opens the chosen duplicate without dropping allergy filters", async ({
  page,
}) => {
  await catalogue(page);
  await page.goto("/menu?category=drinks");
  await page.getByRole("button", { name: "Collection", exact: true }).click();
  await page.getByRole("button", { name: /reject non-essential/i }).click();
  const trigger = page.getByRole("button", { name: "All categories", exact: true });
  await trigger.click();
  const finder = page.getByRole("dialog", { name: "Categories" });
  const input = finder.getByLabel("Find a category or dish");
  await input.fill("roll under £5");
  await expect(finder.getByRole("button", { name: /Roll/ })).toHaveCount(1);
  await input.fill("roll");
  await expect(finder.getByRole("button", { name: /Roll/ })).toHaveCount(2);
  const baked = finder.getByRole("button", { name: /Baked to order/ });
  await expect(baked).toContainText("£5.00");
  await baked.click();
  const sheet = page.getByRole("dialog", { name: "Roll" });
  await expect(sheet).toContainText("Contains Wheat, Milk");
  await expect(sheet).not.toContainText("Mustard");
  await expect(sheet.getByRole("button", { name: /choose at least/i })).toBeDisabled();
  await sheet.getByRole("button", { name: "Close" }).click();
  await expect(input).toHaveValue("roll");
  await expect(baked).toBeFocused();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Filters" }).click();
  await page.getByLabel("Exclude an allergen").selectOption("Milk");
  await page.getByRole("button", { name: /Show 0 items/ }).click();
  await trigger.click();
  await input.fill("roll");
  await expect(baked).toHaveCount(0);
  await input.press("Enter");
  await expect(sheet).toContainText("Mustard");
  await sheet.getByRole("button", { name: /Add to basket/ }).click();
  await trigger.click();
  await expect(finder.getByRole("link", { name: /View basket/ })).toContainText("£3.00");
});
test("kiosk starts with touch categories and retains the basket and touch layout", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await catalogue(page);
  await page.goto("/menu?kiosk=true");
  await page.getByRole("button", { name: "Collection", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "Choose a category" });
  const drinks = panel.getByRole("link", { name: "Drinks" });
  await expect(drinks).toBeVisible();
  expect((await drinks.boundingBox())?.height).toBeGreaterThanOrEqual(56);
  await page.route("**/bad-image.webp",route=>route.abort());
  await drinks.click();
  await expect(page.getByRole("dialog",{name:"Drinks"})).toBeVisible();
  await expect(page.locator(".c1-finder .dish-art > svg")).toBeVisible();
  await expect(page).toHaveURL(/kiosk=true/);
  await page.getByRole("button", { name: "Add Tea" }).click();
  await page.getByRole("button", { name: /reject non-essential/i }).click();
  await page.getByRole("button", { name: "All categories", exact: true }).click();
  await expect(panel.getByRole("link", { name: /View basket/ })).toContainText("£1.50");
  await panel.getByRole("link", { name: "Breakfast" }).click();
  const breakfast=page.getByRole("dialog",{name:"Breakfast",exact:true});
  await expect(breakfast.locator(".c1-pick")).toHaveCount(2);
  await expect(breakfast.locator(".dish-art img")).toHaveCount(0);
  await expect(breakfast.locator(".dish-art > svg").first()).toBeVisible();
  await expect(breakfast.getByRole("link",{name:/View basket/})).toContainText("£1.50");
  await page.keyboard.press("Escape");
  await expect(panel.getByRole("link",{name:"Breakfast"})).toBeFocused();
  await panel.getByRole("button",{name:"Close"}).click();
  await expect(page.getByRole("heading", { name: "Breakfast", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: /View basket/ }).first()).toContainText("£1.50");
});
test("phone bottom shortcut opens the finder without resetting the list", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 680 });
  await catalogue(page);
  await page.goto("/menu?category=drinks");
  await page.getByRole("button", { name: "Collection", exact: true }).click();
  await page.getByRole("button", { name: /reject non-essential/i }).click();
  await page
    .getByRole("navigation", { name: "Main", exact: true })
    .getByRole("link", { name: "Categories" })
    .click();
  const drawer = page.getByRole("dialog", { name: "Categories" });
  await expect(drawer).toBeVisible();
  await drawer.getByRole("button", { name: "Close" }).click();
  await expect(page).toHaveURL(/category=drinks/);
});
