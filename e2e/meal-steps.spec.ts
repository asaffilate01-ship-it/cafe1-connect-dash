import { expect, test } from "@playwright/test";

for (const category of ["Pasta", "Noodles", "Curry"]) {
  test(
    "guided meal with drink, dessert and edits · " + category,
    async ({ page }) => {
      test.setTimeout(75000);
      const steps =
        category === "Curry"
          ? [
              ["Protein", "Chicken"],
              ["Side", "Naan"],
            ]
          : [
              ["Base", "House base"],
              ["Sauce", "Garlic"],
              ["Protein", "Chicken"],
            ];
      const modifiers = steps.flatMap(([group_name, name], index) =>
        [name, "Other " + name].map((choice, n) => ({
          id: "m" + index + n,
          name: choice,
          item_id: "food",
          group_name,
          group_type: "single",
          required: true,
          price_cents: index === 1 ? 50 : 0,
        })),
      );
      const rows: Record<string, unknown[]> = {
        menu_categories: [
          { id: "main", name: category },
          { id: "drink", name: "Hot Drinks" },
          { id: "sweet", name: "Desserts" },
        ],
        menu_items: [
          {
            id: "food",
            category_id: "main",
            price_cents: 600,
            name: "Build your own " + category,
            allergens: ["Wheat"],
          },
          { id: "tea", category_id: "drink", name: "Chai", price_cents: 150 },
          { id: "cake", category_id: "sweet", name: "Cake", price_cents: 250 },
        ],
        menu_modifiers: [
          ...modifiers.reverse(),
          {
            id: "extra",
            item_id: "food",
            name: "Extra salad",
            price_cents: 100,
            group_name: "Extras",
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
      await page.goto("/menu?category=" + category.toLowerCase());
      await page.getByRole("button", { name: /reject non-essential/i }).click();
      await page.getByRole("button", { name: "Collection", exact: true }).click();
      await page
        .getByRole("button", { name: /Customise Build your own/ })
        .click();
      const sheet = page.getByRole("dialog", { name: /Build your own/ });
      await expect(sheet).toContainText("Contains Wheat");
      for (const [group, choice] of steps) {
        await expect(
          sheet.getByRole("heading", {
            name: "Choose your " + group.toLowerCase(),
          }),
        ).toBeVisible();
        const next = sheet.getByRole("button", { name: /^(Next|Review) ·/ });
        await expect(next).toBeDisabled();
        await sheet
          .getByRole("radio", { name: new RegExp("^" + choice) })
          .check();
        await next.click();
      }
      await sheet.getByRole("checkbox", { name: /Extra salad/ }).check();
      await sheet.getByRole("button", { name: "Clear extras" }).click();
      await expect(
        sheet.getByRole("checkbox", { name: /Extra salad/ }),
      ).not.toBeChecked();
      await expect(
        sheet.getByRole("button", { name: /Protein · Chicken/ }),
      ).toBeVisible();
      await sheet.getByRole("checkbox", { name: /Extra salad/ }).check();
      await sheet.getByRole("button", { name: /Add to basket.*7.50/ }).click();
      await page.getByRole("link", { name: "Add a drink" }).click();
      await page.getByRole("button", { name: "Add Chai" }).click();
      await page
        .getByRole("navigation", { name: "Complete your order" })
        .getByRole("link", { name: "Desserts" })
        .click();
      await page.getByRole("button", { name: "Add Cake" }).click();
      await expect(page.getByRole("status").filter({ hasText: "Cake · 1 in basket" })).toBeVisible();
      await page
        .getByRole("link", { name: /View basket/ })
        .first()
        .click();
      await expect(page).toHaveURL(/\/cart(?:[?#]|$)/);
      await expect(page.getByText("Subtotal", { exact: true })).toBeVisible();
      await expect(page.getByText("£11.50", { exact: true })).toBeVisible();
      await page.getByRole("button", { name: /Edit Build your own/ }).click();
      await sheet.getByRole("button", { name: /Protein · Chicken/ }).click();
      await sheet.getByRole("radio", { name: /Other Chicken/ }).check();
      if (category === "Curry")
        await sheet.getByRole("button", { name: /^Next/ }).click();
      await sheet.getByRole("button", { name: /^Review ·/ }).click();
      await expect(
        sheet.getByRole("checkbox", { name: /Extra salad/ }),
      ).toBeChecked();
      await sheet.getByRole("button", { name: /Update basket/ }).click();
      await expect(
        page.getByText("Other Chicken", { exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("link", { name: "Checkout", exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("region", { name: "Order items" }).getByRole("listitem"),
      ).toHaveCount(3);
    },
  );
}

test("category menu upgrades use one exact combination and reset the drink when switching sides", async ({
  page,
}) => {
  test.setTimeout(75000);
  const rows: Record<string, unknown[]> = {
    menu_categories: [{ id: "main", name: "Toasties" }],
    menu_items: [
      { id: "toastie", category_id: "main", name: "Cheese", price_cents: 375 },
    ],
    menu_modifiers: ["Chips & Water", "Chips & Cola", "Crisp & Juice"].map(
      (name, i) => ({
        name,
        id: "bundle" + i,
        item_id: "toastie",
        group_name: "Make it a meal",
        group_type: "single",
        required: false,
        max_selections: 1,
        price_cents: i === 2 ? 200 : 250,
      }),
    ),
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
  await page.goto("/menu");
  await page.getByRole("button", { name: /reject non-essential/i }).click();
  await page.getByRole("button", { name: "Collection", exact: true }).click();
  await expect(
    page.getByRole("button", { name: /Customise Cheese/ }),
  ).toBeVisible();
  if ((page.viewportSize()?.width ?? 1024) < 1024) {
    await page
      .getByRole("button", { name: "All categories", exact: true })
      .click();
    const picker = page.getByRole("navigation", { name: "Choose a category" });
    const category = picker.getByRole("link", {
      name: "Toasties",
      exact: true,
    });
    await expect(
      category.locator('[data-print="toasties"] image'),
    ).toBeVisible();
    await category.click();
    await expect(picker).toBeHidden();
    await expect(page).toHaveURL(/category=toasties/);
  }
  await page.getByRole("button", { name: /Customise Cheese/ }).click();
  const sheet = page.getByRole("dialog", { name: "Cheese" });
  await expect(
    sheet.getByRole("button", { name: /Add to basket.*3.75/ }),
  ).toBeEnabled();
  await sheet.getByRole("button", { name: /Chips/ }).click();
  await sheet.getByRole("combobox").selectOption({ label: "Cola" });
  await expect(
    sheet.getByRole("button", { name: /Add to basket.*6.25/ }),
  ).toBeEnabled();
  await sheet.getByRole("button", { name: /Crisps/ }).click();
  await expect(
    sheet.getByRole("button", { name: "Choose your drink" }),
  ).toBeDisabled();
  await expect(sheet.getByRole("option", { name: "Cola" })).toHaveCount(0);
  await sheet.getByRole("combobox").selectOption({ label: "Juice" });
  await sheet.getByRole("button", { name: /Add to basket.*5.75/ }).click();
  await expect(page.getByRole("status").filter({ hasText: "Cheese · 1 in basket" })).toBeVisible();
  await expect(page.locator('[data-sonner-toast][data-type="success"]')).toHaveCount(0);
  await page
    .getByRole("link", { name: /View basket/ })
    .first()
    .click();
  const saved = await page.evaluate(
    () => JSON.parse(localStorage.getItem("cafe1_cart_v1")!).items,
  );
  expect(saved[0].modifiers).toEqual([
    expect.objectContaining({ id: "bundle2", price_cents: 200 }),
  ]);
  await page.getByRole("button", { name: "Edit Cheese" }).click();
  await expect(sheet.getByRole("combobox")).toHaveValue("bundle2");
  await sheet.getByRole("button", { name: /On its own/ }).click();
  await sheet.getByRole("button", { name: /Update basket.*3.75/ }).click();
  await expect(page.getByText("Crisp & Juice", { exact: true })).toHaveCount(0);

  const upgrade = page.getByRole("button", { name: /Make it a meal/ });
  await expect(upgrade).toContainText("From +£2.00");
  await page
    .getByRole("button", { name: "Increase quantity of Cheese" })
    .click();
  await expect(upgrade).toContainText("From +£4.00 for 2");
  await upgrade.click();
  await sheet.getByRole("button", { name: /Chips/ }).click();
  await sheet.getByRole("combobox").selectOption({ label: "Water" });
  await expect(sheet.getByText("£5.00 more")).toBeVisible();
  await sheet.getByRole("button", { name: "Close", exact: true }).click();
  await expect(upgrade).toContainText("From +£4.00 for 2");
  await upgrade.click();
  await expect(sheet.getByRole("combobox")).toHaveCount(0);
  await sheet.getByRole("button", { name: /Crisps/ }).click();
  await sheet.getByRole("combobox").selectOption({ label: "Juice" });
  await expect(sheet.getByText("£4.00 more")).toBeVisible();
  await sheet.getByRole("button", { name: /Update basket.*11.50/ }).click();
  await expect(upgrade).toHaveCount(0);
  const updated = await page.evaluate(
    () => JSON.parse(localStorage.getItem("cafe1_cart_v1")!).items,
  );
  expect(updated).toEqual([
    expect.objectContaining({
      qty: 2,
      price_cents: 575,
      modifiers: [expect.objectContaining({ id: "bundle2" })],
    }),
  ]);
});
