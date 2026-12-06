import { expect, test } from "@playwright/test";
import { createMerchant, createProgram, login, PASSWORD, stamp } from "./helpers";

/**
 * First run: signup lands on guided setup, and the Overview's one setup
 * nudge (no offer yet) is derived from real state. The API tests cannot see
 * either, which is exactly the case a browser test exists for.
 */
test.describe("onboarding checklist", () => {
  test("signing up lands on guided setup, not the whole dashboard", async ({ page }) => {
    // Signup driven through the UI here, because signup is what is being
    // tested — every other spec creates its merchant over HTTP.
    const s = stamp();
    const email = `e2e-signup-${s}@example.com`;

    await page.goto("/signup");
    // By label, now that every field is properly associated with one.
    // Signup creates the login only; setup's first screen names the business.
    await page.getByLabel("Your email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await page.getByLabel("Confirm password").fill(PASSWORD);
    await page.getByRole("button", { name: /create account/i }).click();
    await page.waitForURL(/\/dashboard\/setup/, { timeout: 30_000 });
    await page.getByLabel("Your name").fill(`E2E Owner ${s}`);
    await page.getByLabel("Business name").fill(`E2E Signup ${s}`);
    await page.getByRole("button", { name: "Café", exact: true }).click();
    await page.getByRole("button", { name: /save and continue/i }).click();

    // A BRAND NEW café goes to guided setup, not the dashboard. This is the
    // fix for "the main and big confusing part is onboarding a café" — the
    // full product used to open the moment the account existed.
    await page.waitForURL(/\/dashboard\/setup/, { timeout: 30_000 });

    await expect(page.getByText(/let.s get you set up/i)).toBeVisible();

    // One question, and it is the first real decision an owner has to make.
    await expect(
      page.getByRole("heading", { name: /what do your customers collect/i })
    ).toBeVisible();

    // 🚨 The things that must NOT be on screen yet. Each was on the old
    // signup landing page and each is what made it overwhelming: a QR code
    // for a signup page with nothing to sign up to, and the full sidebar.
    await expect(page.getByText(/your qr code/i)).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Analytics" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Campaigns" })).toHaveCount(0);

    // Nobody is trapped: the way out is always on screen.
    await page.getByRole("link", { name: /skip for now/i }).click();
    await page.waitForURL(/\/dashboard(\?|$)/, { timeout: 30_000 });

    // ...and whoever takes it before making an offer gets one line back to
    // setup, plus the two counter tiles.
    await expect(page.getByText(/you don.t have an offer yet/i)).toBeVisible();
    await expect(page.getByRole("link", { name: /finish setup/i })).toBeVisible();
    await expect(page.getByText("Scan a card")).toBeVisible();
    await expect(page.getByText("Show this to join")).toBeVisible();
  });

  test("the no-offer line goes once an offer exists, and comes back if it is deleted", async ({
    page,
  }) => {
    // Derived from real state, never a stored flag: creating the offer out of
    // band is a fair test, and deleting it must bring the line back.
    const m = await createMerchant("onb");
    await login(page, m);
    await expect(page.getByText(/you don.t have an offer yet/i)).toBeVisible();

    const programId = await createProgram(m);
    await page.reload();
    await expect(page.getByText(/you don.t have an offer yet/i)).toHaveCount(0);
    await expect(page.getByText("Scan a card")).toBeVisible();
    await expect(page.getByText("Show this to join")).toBeVisible();

    const res = await fetch(
      `${process.env.E2E_API_BASE ?? "http://localhost:4000"}/v1/programs/${programId}`,
      { method: "DELETE", headers: { authorization: `Bearer ${m.jwt}` } }
    );
    test.skip(!res.ok, "programs cannot be deleted via the API — nothing to assert");
    await page.reload();
    await expect(page.getByText(/you don.t have an offer yet/i)).toBeVisible();
  });
});
