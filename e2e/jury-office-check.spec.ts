import { expect, test } from "@playwright/test";

test("jury-office reports only the newest complete local comparison", async ({ page }) => {
  await page.route("https://e2e.invalid/**", (route) => route.abort());
  await page.addInitScript(() => {
    const nativeText = File.prototype.text;
    File.prototype.text = function () {
      if (this.name !== "old-slow.csv") return nativeText.call(this);
      const readText = nativeText.bind(this);
      return new Promise<string>((resolve, reject) => {
        window.addEventListener("release-synthetic-court-file", () => {
          void readText().then((value) => {
            resolve(value);
            document.documentElement.dataset.slowCourtRead = "completed";
          }, reject);
        }, { once: true });
        document.documentElement.dataset.slowCourtRead = "started";
      });
    };
    localStorage.setItem("cafe1_cookie_consent", JSON.stringify({ analytics: false, marketing: false }));
  });
  await page.goto("/jury-office-check");
  await expect(page.getByRole("heading", { name: "Check meal claims" })).toBeVisible();
  const cafe = page.locator("#cafe-claim-file");
  const court = page.locator("#court-claim-file");
  const file = (name: string, csv: string) => ({
    name, mimeType: "text/csv", buffer: Buffer.from(csv),
  });
  await expect(cafe).toBeEnabled();
  await expect(court).toBeEnabled();
  await cafe.setInputFiles(file("cafe.csv", "Date,Juror ID,Transactions,Amount claimed GBP\n2026-11-02,J-TEST,2,5.71"));
  await expect(page.getByText("1 funded juror-days in claim")).toBeVisible();
  const overlap = "Juror ID,Date,Status\nJ-TEST,2026-11-02,paid";
  await court.setInputFiles(file("court.csv", overlap));
  await expect(page.getByText("1 eligible paid records loaded")).toBeVisible();
  await expect(page.getByText("1 matching entries to check")).toBeVisible();
  const download = page.getByRole("button", { name: "Export review CSV" });
  await expect(download).toBeVisible();

  await court.setInputFiles(file("old-slow.csv", overlap));
  await expect(page.locator("html")).toHaveAttribute("data-slow-court-read", "started");
  await expect(download).toHaveCount(0);
  await court.setInputFiles(file("new.csv", "Juror ID,Date,Status\nJ-OTHER,2026-11-02,paid"));
  await expect(page.getByText("0 matching entries to check")).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event("release-synthetic-court-file")));
  await expect(page.locator("html")).toHaveAttribute("data-slow-court-read", "completed");
  await expect(page.getByText("0 matching entries to check")).toBeVisible();

  await court.setInputFiles(file("malformed.csv", "Juror ID,Date,Status\nJ-TEST,,paid"));
  await expect(page.getByRole("alert").filter({ hasText: "missing its Juror ID or Date" })).toBeVisible();
  await expect(download).toHaveCount(0);
  await court.setInputFiles(file("corrected.csv", overlap));
  await expect(page.getByText("1 matching entries to check")).toBeVisible();
  await expect(download).toBeVisible();
});
