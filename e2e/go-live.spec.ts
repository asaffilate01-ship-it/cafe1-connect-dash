import { expect, test, type Page } from "@playwright/test";

async function openHealthy(page: Page, path: string) {
  const response = await page.goto(path, { waitUntil: "domcontentloaded" });
  expect(response, `${path} did not return a document response`).not.toBeNull();
  expect(response!.status(), `${path} returned a server error`).toBeLessThan(500);
}

test.beforeEach(async ({ page }) => {
  await page.route("https://e2e.invalid/**", (route) => route.abort());
});

test("homepage shows the official logo and keeps private routes off public navigation", async ({ page }) => {
  await openHealthy(page, "/");
  await expect(page).toHaveTitle(/Caf[eé]/i);
  await expect(page).toHaveTitle(/St Albans/i);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Breakfast.");
  await expect(page.getByRole("link", { name: /choose your food/i })).toHaveAttribute("href", "/menu");
  await expect(page.locator("header").getByAltText("Café 1 logo")).toBeVisible();
  await expect(page.locator('a:is([href^="/jur"],[href^="/judg"],[href^="/court-staff"],[href^="/staff"],[href^="/admin"],[href^="/tab"])')).toHaveCount(0);
  await expect(page.locator("#visit")).toContainText("6 Bricket Road, St Albans, AL1 3JU");
  await expect(page.locator(".front-intro")).toContainText("£2.99 with no minimum order");
  const apps = page.getByRole("navigation", { name: "Delivery platforms" });
  for (const [name, href] of [["Uber Eats · Benchside Café", "https://www.ubereats.com/gb/store/benchside-cafe/Rm0y_P3MX3iT_yDd6TFXLQ"], ["Just Eat", "https://www.just-eat.co.uk/restaurants-benchside-cafe-st-albans/menu"], ["Deliveroo", "https://deliveroo.co.uk/"]]) {
    await expect(apps.getByRole("link", { name, exact: true })).toHaveAttribute("href", href);
  }
  await expect(page.getByRole("navigation", { name: "Explore St Albans" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Request a quote" })).toHaveAttribute("href", /^mailto:info@cafe1stalbans\.co\.uk/);
  await openHealthy(page, "/january");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Breakfast.");
  await expect(page.getByRole("link", { name: "All stories" })).toHaveAttribute("href", "/blog");
  await expect(page.getByRole("link", { name: "Judges’ tabs" })).toHaveCount(0);
  await expect(page.getByText("AL1 3JU", { exact: false }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: /choose your food/i })).toHaveAttribute("href", "/menu");
  const categories = page.getByRole("region", { name: "Explore the menu" });
  await expect(categories.getByRole("link", { name: /See all dishes/i })).toHaveAttribute("href", "/menu");
  await expect(page.getByRole("navigation", { name: "Drinks and desserts on the menu" })).toHaveCount(0);
});

test("menu and empty basket remain usable without a signed-in session", async ({ page }) => {
  await openHealthy(page, "/menu");
  await page.getByRole("button", { name: "Collection", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Café 1 menu", level: 1 })).toBeVisible();
  await expect(page.getByRole("textbox", { name: /search/i })).toBeVisible();

  await openHealthy(page, "/menu?brand=classics");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Café 1 menu");
  await openHealthy(page, "/cart");
  await expect(page.getByRole("heading", { name: /your basket/i, level: 1 })).toBeVisible();
  await expect(page.getByText(/basket is empty/i)).toBeVisible();
});

test("legacy jury URL asks for verification rather than unlocking a private menu", async ({ page }) => {
  await openHealthy(page, "/menu?juror=true");
  await expect(page).toHaveURL(/\/jury-menu$/);
  await expect(page.getByLabel("Juror ID", { exact:true })).toBeVisible();
  await expect(page.getByRole("link",{name:"Checkout"})).toHaveCount(0);
});

test.describe("public legal information", () => {
  for (const [name, path, heading] of [
    ["privacy", "/privacy", /privacy/i],
    ["terms", "/terms", /terms/i],
    ["complaints", "/complaints", /complaints/i],
  ] as const) {
    test(`${name} page is publicly reachable`, async ({ page }) => {
      await openHealthy(page, path);
      await expect(page.getByRole("heading", { name: heading, level: 1 })).toBeVisible();
    });
  }
});

test("manager security route cannot expose its dashboard anonymously", async ({ page }) => {
  await openHealthy(page, "/admin/security");

  await expect(page).toHaveURL(/\/admin\/login(?:\?|$)/);
  await expect(page.getByRole("heading", { name: /cafe1 admin sign in/i, level: 1 })).toBeVisible();
  await expect(page.getByLabel(/admin email/i)).toBeVisible();
  await expect(page.getByText(/immutable audit trail/i)).toHaveCount(0);
});

test("critical public pages do not overflow the viewport", async ({ page }) => {
  for (const path of ["/", "/menu", "/cart"] as const) {
    await openHealthy(page, path);
    const dimensions = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      content: document.documentElement.scrollWidth,
    }));
    expect(dimensions.content, `${path} has horizontal overflow`).toBeLessThanOrEqual(
      dimensions.viewport + 1,
    );
  }
});

test("social consent opens the canonical TikTok creator feed", async ({ page }) => {
  await openHealthy(page, "/socials");
  const banner = page.getByRole("dialog", { name: /cookie preferences/i });
  await expect(banner).toBeVisible();
  await banner.getByRole("button", { name: /reject non-essential/i }).click();
  await expect(banner).toBeHidden();

  const placeholder = page.getByRole("button", { name: /allow and show tiktok/i }).first();
  await expect(placeholder).toBeVisible();
  await expect(page.locator("blockquote.tiktok-embed")).toHaveCount(0);
  await placeholder.click();

  const feed = page.locator("blockquote.tiktok-embed").first();
  await expect(feed).toHaveAttribute("data-unique-id", "cafe1_stalbans");
  await expect(feed).toHaveAttribute("data-embed-type", "creator");
  const consent = await page.evaluate(() => JSON.parse(localStorage.getItem("cafe1_cookie_consent") || "{}"));
  expect(consent.marketing).toBe(true);
  expect(consent.analytics).toBe(false);
});

test("browse and customise without blocking setup or clipped controls", async ({page}) => {
  await page.route("https://e2e.invalid/**", async route=>{
    const table=new URL(route.request().url()).pathname.split("/").pop();
    const fixtures:Record<string,unknown[]> = {
      menu_categories:[{id:"c1",name:"Breakfast"},{id:"c2",name:"Hot Drinks"}],
      menu_items:[{id:"d1",category_id:"c1",name:"Breakfast roll",price_cents:450,description:"Freshly cooked with your choice of filling",needs_cooking:true},
        {id:"d2",category_id:"c2",name:"Tea",price_cents:150}],
      menu_modifiers:[{id:"m1",item_id:"d1",name:"Egg",group_name:"Filling",group_type:"single",required:true,min_selections:1,max_selections:1,price_cents:0}]
    };
    if(!table || !fixtures[table]) return route.abort();
    await route.fulfill({json:fixtures[table],headers:{"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"GET,OPTIONS"}});
  });
  await openHealthy(page,"/menu");
  await page.getByRole("button",{name:/reject non-essential/i}).click();
  await page.getByRole("button", { name: "Collection", exact: true }).click();
  const customise=page.getByRole("button",{name:"Customise Breakfast roll"});
  await expect(customise).toBeVisible();
  for(const width of [320,360,390,768,1024,1440]){
    await page.setViewportSize({width,height:810});
    await expect(customise).toBeInViewport();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1);
  }
  const search=page.getByRole("textbox",{name:"Search the menu"});
  await search.fill("Tea");
  await expect(customise).toHaveCount(0);
  await search.fill("");
  await customise.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog",{name:"Breakfast roll"})).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog",{name:"Breakfast roll"})).toHaveCount(0);
  await page.setViewportSize({width:360,height:760});
  const dish = page.getByRole("heading",{name:"Breakfast roll"});
  await dish.scrollIntoViewIfNeeded();
  const titleBox = await dish.boundingBox();
  if (!titleBox) throw new Error("Missing dish title");
  await page.mouse.click(titleBox.x+12,titleBox.y+10);
  await page.getByRole("radio",{name:/egg/i}).check();
  await page.getByRole("button",{name:/add to basket/i}).click();
  const basket = page.getByRole("link",{name:/view basket/i});
  await expect(basket).toContainText("£4.50");
  const categories = page.getByRole("navigation",{name:"Food categories"});
  await categories.getByRole("link",{name:"Drinks"}).click();
  const drinkList=page.getByRole("dialog",{name:"Drinks",exact:true});
  await expect(drinkList).toBeVisible();
  await expect(drinkList.getByRole("link",{name:/View basket/})).toContainText("£4.50");
  await drinkList.getByRole("button",{name:"Close"}).click();
  await expect(page.getByRole("heading",{level:1})).toHaveText("Drinks");
  await expect(dish).toHaveCount(0);
  await page.getByRole("button",{name:"Add Tea"}).click();
  await expect(basket).toContainText("£6.00");
  await categories.getByRole("link",{name:"Breakfast"}).click();
  const breakfastList=page.getByRole("dialog",{name:"Breakfast",exact:true});
  await expect(breakfastList.getByRole("button",{name:"Customise Breakfast roll"})).toBeVisible();
  await breakfastList.getByRole("button",{name:"Close"}).click();
  await expect(dish).toBeVisible();
  await expect(basket).not.toContainText("brands");
  await basket.click();
  await expect(page.getByRole("heading",{name:"Your basket"})).toBeVisible();
  await page.reload();
  await expect(page.getByRole("region",{name:"Order items"}).getByRole("listitem")).toHaveCount(2);
  await expect(page.getByText(/Icova|Café 1 Classics|another brand/)).toHaveCount(0);
  await expect(page.getByText("Egg",{exact:true})).toBeVisible();
  await expect(page.getByText("£6.00",{exact:true})).toBeVisible();
  await expect(page.getByRole("link",{name:"Checkout",exact:true})).toHaveCount(1);
  await page.getByRole("button",{name:"Remove Tea from basket"}).click();
  await expect(page.getByRole("heading",{name:"Icova",exact:true})).toHaveCount(0);
  const another=page.getByRole("link",{name:/All drinks/});
  await expect(another).toHaveAttribute("href",/category=drinks/);
  await expect(page.getByText("Egg",{exact:true})).toBeVisible();
  await page.setViewportSize({width:1440,height:900});
  await another.click();
  await page.getByRole("button",{name:"Add Tea"}).click();
  const summary=page.getByRole("complementary").filter({hasText:"Your basket"});
  await expect(summary).toContainText("Tea");
  await expect(summary).toContainText("Breakfast roll");
  await expect(summary.getByRole("link",{name:/View basket/i})).toContainText("£6.00");
});

test("usher balances have their own private entry without starting a delivery", async ({ page }) => {
  await openHealthy(page, "/jury-menu");
  await page.getByRole("button", { name: /reject non-essential/i }).click();
  const usher = page.getByRole("button", { name: "Usher orders", exact: true });
  await usher.click();
  const id = page.getByLabel("Juror ID", { exact: true });
  const pin = page.getByLabel("Private six-digit PIN");
  await expect(id).toHaveAttribute("type", "password");
  await expect(pin).toHaveAttribute("type", "password");
  await id.fill("FIXTURE-ONLY");
  await pin.fill("123");
  await page.getByRole("button", { name: "Check balance" }).click();
  expect(await pin.evaluate((input) => input.matches(":invalid"))).toBe(true);
  await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
  await expect(pin).toHaveValue("");
  await expect(id).toHaveValue("");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Order food", exact: true }).click();
  await expect(page.getByRole("button", { name: /Open the Jury Only menu/i })).toBeVisible();
  await expect(pin).toHaveCount(0);
});

test("public delivery pricing agrees across terms and FAQ", async ({ page }) => {
  await openHealthy(page, "/terms");
  await expect(page.getByText(/Standard website delivery costs £2\.99 with no minimum order/)).toBeVisible();
  await expect(page.locator("body")).not.toContainText("minimum order of £10");
  await openHealthy(page, "/faq");
  await page.getByText("Can I order online for collection or delivery?", { exact: true }).click();
  await expect(page.getByText(/Standard website delivery costs £2\.99 with no minimum order/)).toBeVisible();
});
