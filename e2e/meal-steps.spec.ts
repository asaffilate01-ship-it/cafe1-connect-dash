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
      await sheet.getByRole("button", { name: /Add to basket.*7.50/ }).click();
      await page.getByRole("link", { name: "Add a drink" }).click();
      await page.getByRole("button", { name: "Add Chai" }).click();
      await page
        .getByRole("navigation", { name: "Complete your order" })
        .getByRole("link", { name: "Desserts" })
        .click();
      await page.getByRole("button", { name: "Add Cake" }).click();
      await page
        .getByRole("link", { name: /View basket/ })
        .first()
        .click();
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
