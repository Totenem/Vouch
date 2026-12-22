import { expect, test } from "./fixtures";

const noSideScroll = async (page: import("@playwright/test").Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

test("landing: both audiences have a way in, safety and FAQ are there, footer links work", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("commute time");
  await noSideScroll(page);

  await expect(page.getByTestId("safety-block")).toContainText("Never pay a reservation fee");
  await expect(page.getByTestId("faq-item")).toHaveCount(5);
  const faq = page.getByTestId("faq-item").filter({ hasText: "How accurate" });
  await faq.locator("summary").click();
  await expect(faq).toContainText("estimates");

  await expect(page.getByTestId("support-email")).toHaveAttribute("href", "mailto:philippinesvouch@gmail.com");

  await page.getByTestId("cta-landlord-2").click();
  await expect(page).toHaveURL(/\/landlord\/new$/);
  await page.goto("/");
  await page.getByTestId("cta-tenant").click();
  await expect(page).toHaveURL(/\/start$/);

  await page.goto("/");
  await page.getByTestId("footer-privacy").click();
  await expect(page.getByRole("heading", { name: "Privacy Policy" })).toBeVisible();
  await page.getByTestId("legal-page").getByTestId("footer-terms").click(); // the landing page stays mounted (hidden) in Next 16
  await expect(page.getByRole("heading", { name: "Terms of Use" })).toBeVisible();
});

test("privacy policy covers what Facebook/Google and the Data Privacy Act require", async ({ page }) => {
  await page.goto("/privacy");
  await noSideScroll(page);
  const body = page.getByTestId("legal-page");
  for (const text of [
    "Republic Act No. 10173",
    "National Privacy Commission",
    "Deleting your data",
    "Delete my account",
    "Continue with Google",
    "philippinesvouch@gmail.com",
  ]) {
    await expect(body).toContainText(text);
  }
  // Deep link for Facebook's "data deletion instructions URL"
  await page.goto("/privacy#delete");
  await expect(page.locator("#delete")).toBeInViewport();
});

test("terms say Vouch takes no payments and what 'Verified' means", async ({ page }) => {
  await page.goto("/terms");
  await noSideScroll(page);
  const body = page.getByTestId("legal-page");
  await expect(body).toContainText("Vouch never handles money");
  await expect(body).toContainText("landlord verified their email address");
  await expect(body.getByRole("link", { name: "Privacy Policy" })).toHaveAttribute("href", "/privacy");
});

test("sign-in forms link to the Terms and Privacy Policy in a new tab (draft state is kept)", async ({ page }) => {
  await page.goto("/landlord/rooms");
  const note = page.getByTestId("consent-note");
  await expect(note).toBeVisible();
  const [tab] = await Promise.all([page.waitForEvent("popup"), note.getByRole("link", { name: "Privacy Policy" }).click()]);
  await expect(tab.getByRole("heading", { name: "Privacy Policy" })).toBeVisible();
  await expect(page).toHaveURL(/\/landlord\/rooms$/);
});

test("link previews: Open Graph tags and a 1200×630 image", async ({ page, request }) => {
  await page.goto("/");
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", /Calamba/);
  const img = await page.locator('meta[property="og:image"]').getAttribute("content");
  expect(img).toBeTruthy();
  const res = await request.get(new URL(img!).pathname + new URL(img!).search);
  expect(res.ok()).toBe(true);
  expect(res.headers()["content-type"]).toBe("image/png");
  const buf = await res.body();
  // PNG header: width/height are big-endian at bytes 16–23
  expect([buf.readUInt32BE(16), buf.readUInt32BE(20)]).toEqual([1200, 630]);
});
