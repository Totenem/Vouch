import type { BrowserContext, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { PNG, fetchMagicLink, uniqueEmail } from "./helpers";

// Real Google/Facebook can't run in CI, so the provider hop is stubbed. Everything on our side is
// real: the PKCE request, the pop-up, the callback's code exchange and the hand-off back to the page.
// The code exchange uses a real PKCE magic link, which lands on /auth/callback exactly like OAuth does.

async function stubProviders(context: BrowserContext) {
  await context.route("**/auth/v1/authorize**", (route) =>
    route.fulfill({ status: 200, contentType: "text/html", body: "<title>Provider</title><p>stub provider</p>" }),
  );
}

/**
 * Sends the email code from an EmailOtpForm and returns the /auth/callback?code=… URL that the
 * emailed link redirects to, marked as a pop-up.
 */
async function realCallbackUrl(page: Page): Promise<string> {
  const email = uniqueEmail("popup");
  await page.getByLabel("Email address").fill(email);
  await page.getByTestId("send-code").click();
  await expect(page.getByTestId("spam-note")).toBeVisible();
  const verify = await page.request.get(await fetchMagicLink(email), { maxRedirects: 0 });
  const back = new URL(verify.headers()["location"]);
  expect(back.searchParams.get("code"), "magic link should redirect with a PKCE code").toBeTruthy();
  back.searchParams.set("popup", "1");
  return `${back.pathname}${back.search}`;
}

test("Google button opens a pop-up to the provider with a PKCE request back to /auth/callback", async ({ page, context }) => {
  await stubProviders(context);
  await page.goto("/landlord/rooms");
  await expect(page.getByTestId("sign-in-google")).toBeVisible();
  await expect(page.getByTestId("sign-in-facebook")).toBeVisible();

  const [popup] = await Promise.all([page.waitForEvent("popup"), page.getByTestId("sign-in-google").click()]);
  await popup.waitForURL(/\/auth\/v1\/authorize/);
  const url = new URL(popup.url());
  expect(url.searchParams.get("provider")).toBe("google");
  expect(url.searchParams.get("code_challenge")).toBeTruthy();
  const back = new URL(url.searchParams.get("redirect_to")!);
  expect(back.pathname).toBe("/auth/callback");
  expect(back.searchParams.get("popup")).toBe("1");
  expect(back.searchParams.get("next")).toBe("/landlord/rooms");

  await expect(page.getByTestId("social-waiting")).toContainText("Finish signing in with Google");
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByTestId("sign-in-google")).toBeVisible();
});

test("pop-up sign-in completes: the pop-up says so and the original page carries on", async ({ page }) => {
  await page.goto("/landlord/rooms");
  const callback = await realCallbackUrl(page);
  const [popup] = await Promise.all([
    page.waitForEvent("popup"),
    page.evaluate((u) => window.open(u, "vouch-oauth"), callback),
  ]);
  // The opener moves on to My Rooms by itself
  await expect(page.getByRole("heading", { name: "My Rooms", exact: true })).toBeVisible();
  await expect(page.getByText("No listings yet")).toBeVisible();
  // window.close() works for script-opened windows; otherwise it shows the signed-in message
  await expect.poll(() => popup.isClosed() || popup.getByTestId("popup-signed-in").isVisible()).toBe(true);
});

test("a provider error in the pop-up is shown on the original page", async ({ page, context }) => {
  await stubProviders(context);
  await page.goto("/landlord/rooms");
  const [popup] = await Promise.all([page.waitForEvent("popup"), page.getByTestId("sign-in-facebook").click()]);
  await expect(page.getByTestId("social-waiting")).toBeVisible();
  await popup.goto("/auth/callback?popup=1&error=access_denied&error_description=User+cancelled+login");
  await expect(page.getByTestId("error-note")).toHaveText("User cancelled login (VOUCH-AUTH-010)");
  await expect(page.getByTestId("social-waiting")).toHaveCount(0);
  await expect(popup.getByText("That link didn't work")).toBeVisible();
});

test("pop-ups blocked: falls back to a full-page redirect", async ({ page, context }) => {
  await stubProviders(context);
  await page.addInitScript(() => {
    window.open = () => null;
  });
  await page.goto("/landlord/rooms");
  await page.getByTestId("sign-in-facebook").click();
  await page.waitForURL(/\/auth\/v1\/authorize/);
  const url = new URL(page.url());
  expect(url.searchParams.get("provider")).toBe("facebook");
  expect(new URL(url.searchParams.get("redirect_to")!).searchParams.get("popup")).toBeNull();
});

test("inside Facebook's in-app browser only Facebook is offered (Google blocks webviews)", async ({ browser }) => {
  const ctx = await browser.newContext({
    userAgent:
      "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/470.0.0.0;]",
  });
  const page = await ctx.newPage();
  await page.goto("/landlord/rooms");
  await expect(page.getByTestId("sign-in-facebook")).toBeVisible();
  await expect(page.getByTestId("sign-in-google")).toHaveCount(0);
  await ctx.close();
});

test("landlord wizard: signing in through a pop-up publishes the draft without losing photos", async ({ page }) => {
  await page.goto("/landlord/new");
  await page.getByRole("button", { name: "Real", exact: true }).click();
  await page.getByTestId("next").click();
  await page.getByTestId("listing-kind-bedspace").click();
  await page.getByTestId("next").click();
  await page.getByLabel(/Monthly rent/).fill("3100");
  await page.getByTestId("next").click();
  await page.getByLabel("Mobile number for tenants").fill("0917 765 4321");
  await page.getByTestId("photo-input").setInputFiles([
    { name: "a.png", mimeType: "image/png", buffer: PNG },
    { name: "b.png", mimeType: "image/png", buffer: PNG },
  ]);
  await expect(page.getByTestId("sign-in-google")).toBeVisible();

  const callback = await realCallbackUrl(page);
  await Promise.all([page.waitForEvent("popup"), page.evaluate((u) => window.open(u, "vouch-oauth"), callback)]);

  await page.waitForURL(/\/landlord\/rooms\?new=/, { timeout: 30_000 });
  await expect(page.getByTestId("live-banner")).toBeVisible();
  const id = new URL(page.url()).searchParams.get("new")!;
  await page.goto(`/listing/${id}`);
  await expect(page.getByTestId("gallery").locator("img")).toHaveCount(2);
});

test("regression: clicking the emailed sign-in link signs you in (was 'code verifier not found')", async ({ page, browser }) => {
  await page.goto("/landlord/rooms");
  const email = uniqueEmail("link");
  await page.getByLabel("Email address").fill(email);
  await page.getByTestId("send-code").click();
  await expect(page.getByTestId("spam-note")).toBeVisible();
  const link = await fetchMagicLink(email);

  // Opened in a second tab of the same browser: that tab signs in, and the waiting tab carries on too
  const tab = await page.context().newPage();
  await tab.goto(link);
  await expect(tab).toHaveURL(/\/landlord\/rooms$/);
  await expect(tab.getByRole("heading", { name: "My Rooms", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "My Rooms", exact: true })).toBeVisible();

  // Opened in a different browser, it explains why it can't work there
  const other = await (await browser.newContext()).newPage();
  await other.goto(link);
  await expect(other.getByText("That link didn't work")).toBeVisible();
});
