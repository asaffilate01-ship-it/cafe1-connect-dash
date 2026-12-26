import { expect, test } from "@playwright/test";

test("counter search accounts for required extras, keeps allergy filters and preserves notes", async ({
  page,
}) => {
  test.setTimeout(75000);
  const items = [
    {
      id: "d1",
      name: "Pasta bowl",
      price_cents: 495,
      category_id: "main",
      allergens: ["Wheat"],
    },
    {
      id: "d2",
      name: "Pasta pot",
      price_cents: 425,
      category_id: "main",
      allergens: ["Milk"],
    },
    {
      id: "d3",
      name: "Pasta small",
      price_cents: 405,
      category_id: "main",
      allergens: [],
    },
    {
      id: "d4",
      name: "Toast",
      price_cents: 150,
      category_id: "bread",
      allergens: ["Wheat"],
    },
  ];
  const fixtures: Record<string, unknown[]> = {
    menu_categories: [
      { id: "main", name: "Pasta" },
      { id: "bread", name: "Breakfast" },
    ],
    menu_items: items,
    menu_modifiers: [
      {
        id: "s",
        item_id: "d1",
        name: "House",
        price_cents: 55,
        group_name: "Base",
        group_type: "single",
        required: true,
      },
    ],
  };
  await page.route("https://e2e.invalid/**", (route) => {
    const table = new URL(route.request().url()).pathname.split("/").pop()!;
    if (!fixtures[table]) return route.abort();
    return route.fulfill({
      json: fixtures[table],
      headers: {
        "access-control-allow-origin": "*",
        "access-control-allow-headers": "*",
        "access-control-allow-methods": "GET,OPTIONS",
      },
    });
  });
  await page.goto("/menu");
  await page.getByRole("button", { name: "Collection", exact: true }).click();
  const button = (name: string | RegExp) => page.getByRole("button", { name });
  await button(/reject non-essential/i).click();
  const input = page.getByRole("textbox", { name: "Search the menu" });
  await input.fill("pasta under £5.50");
  await expect(button("Customise Pasta bowl")).toHaveCount(0);
  await expect(button("Add Pasta pot")).toBeVisible();
  await input.fill("pasta up to £5.50");
  await expect(page.getByText("From £5.50", { exact: true })).toBeVisible();
  await button("Compact list").click();
  await button("Filters").click();
  await page.getByLabel("Exclude an allergen").selectOption("Milk");
  await button("Show 1 item").click();
  await expect(button("Add Pasta pot")).toHaveCount(0);
  await expect(button("Add Pasta small")).toHaveCount(0);
  await expect(button("Customise Pasta bowl")).toBeVisible();
  await input.press("Escape");
  await expect(button("Add Pasta pot")).toHaveCount(0);
  await button("Notes and allergy information for Toast").focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Toast" });
  await expect(dialog).toContainText("Contains Wheat");
  await dialog.getByRole("textbox").fill("Lightly toasted");
  await dialog.getByRole("button", { name: /Add to basket/ }).click();
  await page
    .getByRole("link", { name: /View basket/ })
    .first()
    .click();
  await expect(page.getByRole("region", { name: "Order items" })).toContainText(
    "Lightly toasted",
  );
  await expect(
    page.getByRole("link", { name: "Checkout", exact: true }),
  ).toBeVisible();
  items[3].price_cents = 175;
  await page.reload();
  await expect(page.getByText(/Prices or choices changed/)).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Checkout", exact: true }),
  ).toHaveCount(0);
  items.pop();
  await page.reload();
  await expect(page.getByText(/Remove unavailable items first/)).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Checkout", exact: true }),
  ).toHaveCount(0);
});

test("checkout retains preparations in a single Café 1 order without submitting", async ({
  page,
}) => {
  await page.route("https://e2e.invalid/**", (route) => route.abort());
  await page.addInitScript(() => {
    const updated_at = Date.now();
    localStorage.setItem(
      "cafe1_order_ctx_v1",
      JSON.stringify({
        mode: "collection",
        schedule_mode: "asap",
        updated_at,
      }),
    );
    localStorage.setItem(
      "cafe1_cart_v1",
      JSON.stringify({
        updated_at,
        items: [
          {
            menu_item_id: "10000000-0000-4000-8000-000000000001",
            kitchen: "classics",
            name: "Toast",
            qty: 2,
            price_cents: 225,
            base_price_cents: 200,
            notes: "Lightly toasted",
            modifiers: [
              { id: "spread", name: "Extra spread", price_cents: 25 },
            ],
          },
          {
            menu_item_id: "10000000-0000-4000-8000-000000000002",
            kitchen: "icova",
            name: "Tea",
            qty: 1,
            price_cents: 150,
            base_price_cents: 150,
            modifiers: [],
          },
        ],
      }),
    );
  });
  await page.goto("/checkout");
  const summary = page.getByRole("complementary", { name: "Order summary" });
  await expect(summary.getByRole("listitem")).toHaveCount(2);
  await expect(summary).toContainText("Lightly toasted");
  await expect(summary).toContainText("Extra spread");
  await expect(summary).toContainText("£4.50");
  await expect(summary).toContainText("£1.50");
  await expect(summary).not.toContainText(/Icova|Café 1 Classics/);
  await expect(
    summary.getByRole("link", { name: "Edit basket" }),
  ).toHaveAttribute("href", "/cart");
});

test("checkout upgrades only the chosen preparation after explicit review", async ({
  page,
}) => {
  test.setTimeout(75000);
  const id = "10000000-0000-4000-8000-000000000001";
  const rows: Record<string, unknown[]> = {
    menu_categories: [{ id: "main", name: "Toasties" }],
    menu_items: [{ id, category_id: "main", name: "Cheese", price_cents: 375 }],
    menu_modifiers: [
      {
        id: "spread",
        item_id: id,
        name: "Extra spread",
        group_name: "Extras",
        group_type: "multi",
        required: false,
        price_cents: 25,
      },
    ],
  };
  await page.route("https://e2e.invalid/**", (route) => {
    const key = new URL(route.request().url()).pathname.split("/").pop()!;
    if (!rows[key]) return route.abort();
    return route.fulfill({
      json: rows[key],
      headers: {
        "access-control-allow-origin": "*",
        "access-control-allow-headers": "*",
        "access-control-allow-methods": "GET,OPTIONS",
      },
    });
  });
  await page.addInitScript((itemId) => {
    const updated_at = Date.now();
    localStorage.setItem(
      "cafe1_order_ctx_v1",
      JSON.stringify({ mode: "collection", schedule_mode: "asap", updated_at }),
    );
    localStorage.setItem(
      "cafe1_cart_v1",
      JSON.stringify({
        updated_at,
        items: ["Lightly toasted", "Well done"].map((notes, i) => ({
          menu_item_id: itemId,
          kitchen: "classics",
          name: "Cheese",
          qty: i + 1,
          price_cents: 375,
          base_price_cents: 375,
          notes,
          modifiers: [],
        })),
      }),
    );
  }, id);
  await page.goto("/checkout");
  await page.getByRole("button", { name: /reject non-essential/i }).click();
  const summary = page.getByRole("complementary", { name: "Order summary" });
  await page
    .getByText("Make it a meal or add an extra", { exact: true })
    .click();
  const target = page.getByRole("button", { name: /Well done/ });
  await expect(target).toContainText("From +£0.50 for 2");
  await target.click();
  const sheet = page.getByRole("dialog", { name: "Cheese" });
  await sheet.getByRole("checkbox", { name: /Extra spread/ }).check();
  await expect(sheet.getByText("£0.50 more")).toBeVisible();
  const stored = () =>
    page.evaluate(
      () => JSON.parse(localStorage.getItem("cafe1_cart_v1")!).items,
    );
  expect((await stored())[1].modifiers).toEqual([]);
  await sheet.getByRole("button", { name: /Update basket.*8.00/ }).click();
  await expect(summary.getByRole("listitem")).toHaveCount(2);
  await expect(summary).toContainText("£8.00");
  await expect(page).toHaveURL(/\/checkout/);
  expect(await stored()).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        notes: "Lightly toasted",
        qty: 1,
        price_cents: 375,
        modifiers: [],
      }),
      expect.objectContaining({
        notes: "Well done",
        qty: 2,
        price_cents: 400,
        modifiers: [expect.objectContaining({ id: "spread" })],
      }),
    ]),
  );
});
