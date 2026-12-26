import { expect, test } from "@playwright/test";

for (const skip of [false, true])
  test(
    "before checkout " +
      (skip ? "skips extras unchanged" : "reviews an illustrated upgrade once"),
    async ({ page }) => {
      test.setTimeout(75000);
      const rows: Record<string, unknown[]> = {
        menu_categories: [
          { id: "m", name: "Toasties" },
          { id: "d", name: "Drinks" },
          { id: "cake", name: "Desserts" },
        ],
        menu_items: [
          { id: "a", category_id: "m", name: "Cheese", price_cents: 375 },
          { id: "b", category_id: "d", name: "Water", price_cents: 150 },
          { id: "c", category_id: "cake", name: "Cake", price_cents: 225 },
        ],
        menu_modifiers: [
          {
            id: "pair",
            item_id: "a",
            group_name: "Make it a meal",
            group_type: "single",
            name: "Chips & Water",
            required: false,
            price_cents: 200,
          },
        ],
      };
      await page.route("https://e2e.invalid/**", (r) => {
        const key = new URL(r.request().url()).pathname.split("/").pop()!;
        if (!rows[key]) return r.abort();
        return r.fulfill({
          json: rows[key],
          headers: {
            "access-control-allow-origin": "*",
            "access-control-allow-headers": "*",
            "access-control-allow-methods": "GET,OPTIONS",
          },
        });
      });
      await page.addInitScript(() => {
        const updated_at = Date.now();
        localStorage.setItem(
          "cafe1_order_ctx_v1",
          JSON.stringify({
            updated_at,
            mode: "collection",
            schedule_mode: "asap",
          }),
        );
        localStorage.setItem(
          "cafe1_cart_v1",
          JSON.stringify({
            updated_at,
            items: [
              {
                menu_item_id: "a",
                kitchen: "classics",
                name: "Cheese",
                qty: 2,
                notes: "Lightly toasted",
                price_cents: 375,
                base_price_cents: 375,
                modifiers: [],
              },
            ],
          }),
        );
      });
      await page.goto(skip ? "/cart?checkout=true" : "/cart");
      const basket = page.getByRole("link", { name: "Checkout", exact: true });
      if (!skip) {
        const suggestions = page.getByRole("region", { name: "Complete your meal" });
        await expect(suggestions).toBeVisible();
        expect(await suggestions.evaluate(el=>!!(el.compareDocumentPosition(document.querySelector("#basket-summary")!) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
        await page.getByRole("button", { name: /reject non-essential/i }).click();
        await basket.click();
      }
      const offer = page.getByRole("dialog", { name: "Complete your order" });
      await expect(offer).toBeVisible();
      await expect(offer.locator('[data-art="toasties"]')).toBeVisible();
      await expect(
        offer.getByRole("button", { name: /Make it a meal/ }),
      ).toContainText("+£4.00 for 2");
      await expect(offer.getByRole("button", { name: /Water/ })).toHaveCount(0);
      await expect(offer.getByRole("button", { name: /Cake/ })).toBeVisible();
      if (skip)
        await offer
          .getByRole("link", { name: /Continue without extras/ })
          .click();
      else {
        await offer.getByRole("button", { name: /Make it a meal/ }).click();
        const sheet = page.getByRole("dialog", { name: "Cheese" });
        await sheet.getByRole("button", { name: /Chips/ }).click();
        await sheet.getByRole("combobox").selectOption({ label: "Water" });
        await sheet
          .getByRole("button", { name: /Update basket.*11.50/ })
          .click();
        await expect(
          page.getByRole("region", { name: "Complete your meal" }),
        ).not.toContainText("Water");
        await basket.click();
      }
      await expect(page).toHaveURL(/\/checkout/);
      const items = await page.evaluate(
        () => JSON.parse(localStorage.getItem("cafe1_cart_v1")!).items,
      );
      expect(items).toEqual([
        expect.objectContaining({
          qty: 2,
          notes: "Lightly toasted",
          price_cents: skip ? 375 : 575,
          modifiers: skip ? [] : [expect.objectContaining({ id: "pair" })],
        }),
      ]);
    },
  );
