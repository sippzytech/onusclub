import { expect, test } from "@playwright/test";
import { createMerchant, createProgram } from "./helpers";

/**
 * The public customer signup page, the single most important screen in the
 * product. A browser test that fills it in and completes a real signup,
 * because the old birthday control once shipped impossible to fill and only
 * a click could have caught that.
 *
 * Only the name is required now; phone, email and birthday are optional, and
 * the birthday is a calendar (the phone's own date picker).
 */
test.describe("public customer signup", () => {
  test("a customer can pick a birthday and get a card", async ({ page }) => {
    const m = await createMerchant("enrol-dob");
    await createProgram(m, 6);

    await page.goto(`/m/${m.publicSlug}`);

    await expect(
      page.getByRole("heading", { name: new RegExp(m.businessName, "i") })
    ).toBeVisible();

    const birthday = page.getByLabel(/your birthday/i);
    await birthday.fill("1990-12-05");
    await expect(birthday).toHaveValue("1990-12-05");
    // Shown in words, so day and month can't be mixed up.
    await expect(page.getByText("5 December 1990")).toBeVisible();

    await page.getByLabel("Your name").fill("E2E Birthday Tester");
    await page.getByLabel(/^email/i).fill(`e2e-enrol-${Date.now()}@example.com`);

    await page.getByRole("button", { name: /get my card/i }).click();

    await expect(
      page.getByText(/added|your card|wallet|you.re in/i).first()
    ).toBeVisible({ timeout: 30_000 });
  });

  test("a name alone is enough to get a card", async ({ page }) => {
    const m = await createMerchant("enrol-nameonly");
    await createProgram(m, 6);

    await page.goto(`/m/${m.publicSlug}`);
    await page.getByLabel("Your name").fill("Just A Name");
    await page.getByRole("button", { name: /get my card/i }).click();

    await expect(page.getByText(/you.re in/i)).toBeVisible({ timeout: 30_000 });
  });
});
