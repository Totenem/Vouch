import { expect, type Page } from "@playwright/test";

const MAILPIT_API = process.env.MAILPIT_API ?? "http://127.0.0.1:54324/api/v1";

// 1×1 PNG, enough for the photo step (the app re-encodes it as JPEG).
export const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

export const uniqueEmail = (tag: string) =>
  `${tag}+${Date.now()}-${Math.random().toString(36).slice(2, 7)}@vouch.test`;

/** Polls the Mailpit inbox (local Supabase) for the newest OTP sent to `email`. */
export async function fetchOtp(email: string): Promise<string> {
  let code: string | undefined;
  await expect
    .poll(
      async () => {
        const res = await fetch(`${MAILPIT_API}/search?query=${encodeURIComponent(`to:"${email}"`)}&limit=1`);
        if (!res.ok) return undefined;
        const { messages } = (await res.json()) as { messages: { ID: string }[] };
        if (!messages?.length) return undefined;
        const msg = await (await fetch(`${MAILPIT_API}/message/${messages[0].ID}`)).json();
        code = /code is (\d{6})/.exec(`${msg.Text ?? ""} ${msg.HTML ?? ""}`)?.[1];
        return code;
      },
      { message: `OTP email for ${email} never arrived in Mailpit (${MAILPIT_API})`, timeout: 20_000 },
    )
    .toMatch(/^\d{6}$/);
  return code!;
}

/** The sign-in link (…/auth/v1/verify?…) from the newest email to `email`. */
export async function fetchMagicLink(email: string): Promise<string> {
  let link: string | undefined;
  await expect
    .poll(
      async () => {
        const res = await fetch(`${MAILPIT_API}/search?query=${encodeURIComponent(`to:"${email}"`)}&limit=1`);
        if (!res.ok) return undefined;
        const { messages } = (await res.json()) as { messages: { ID: string }[] };
        if (!messages?.length) return undefined;
        const msg = await (await fetch(`${MAILPIT_API}/message/${messages[0].ID}`)).json();
        const raw = /href="([^"]*\/auth\/v1\/verify[^"]*)"/.exec(msg.HTML ?? "")?.[1]?.replaceAll("&amp;", "&");
        // Emails point at Supabase's own URL (127.0.0.1:54321), which a Playwright container can't
        // reach; go through the app's /supabase proxy instead, like the browser does.
        if (raw) {
          const u = new URL(raw);
          link = `${process.env.BASE_URL ?? "http://localhost:3000"}/supabase${u.pathname}${u.search}`;
        }
        return link;
      },
      { message: `sign-in link for ${email} never arrived in Mailpit`, timeout: 20_000 },
    )
    .toContain("/auth/v1/verify");
  return link!;
}

/** Completes an on-page EmailOtpForm (email → code from Mailpit → verify). Returns the email used. */
export async function verifyEmailInline(
  scope: Page | import("@playwright/test").Locator,
  tag = "tenant",
  email = uniqueEmail(tag),
): Promise<string> {
  await scope.getByLabel("Email address").fill(email);
  // Auth allows one code per email per second; a test that just signed this email in via the API
  // can trip it ("you can only request this after N seconds"), so retry that case only.
  await expect(async () => {
    if (await scope.getByTestId("spam-note").isVisible()) return;
    await scope.getByTestId("send-code").click();
    await expect(scope.getByTestId("spam-note")).toBeVisible({ timeout: 4_000 });
  }).toPass({ timeout: 20_000, intervals: [1_200] });
  await scope.getByLabel("6-digit code").fill(await fetchOtp(email));
  await scope.getByTestId("verify-code").click();
  return email;
}

export type NewListing = { id: string; email: string };

/** Runs the full 4-step landlord wizard and returns the created listing id. */
export async function createBedspaceListing(
  page: Page,
  opts: {
    barangay?: string;
    total?: number;
    available?: number;
    price?: string;
    phone?: string;
    messenger?: string;
    /** e.g. [["Upper bunk", "2800"], ["Lower bunk", "3200"]] — priced per bed type instead of `price` */
    bedPrices?: [string, string][];
  } = {},
): Promise<NewListing> {
  const {
    barangay = "Canlubang",
    total = 4,
    available = 2,
    price = "2800",
    phone = "0917 123 4567",
    messenger = "",
    bedPrices,
  } = opts;
  const email = uniqueEmail("landlord");

  await page.goto("/landlord/new");
  await expect(page.getByTestId("progress")).toHaveAttribute("data-step", "1");

  // 1 — pin
  await page.getByRole("button", { name: barangay, exact: true }).click();
  await page.getByTestId("next").click();

  // 2 — kind + slots
  await expect(page.getByTestId("progress")).toHaveAttribute("data-step", "2");
  await page.getByTestId("listing-kind-bedspace").click();
  await setStepper(page, "total-slots", total);
  await setStepper(page, "available-slots", available);
  await page.getByTestId("next").click();

  // 3 — price + rules
  await expect(page.getByTestId("progress")).toHaveAttribute("data-step", "3");
  if (bedPrices) await fillBedPrices(page, bedPrices);
  else await page.getByLabel(/Monthly rent/).fill(price);
  await page.getByRole("button", { name: "WiFi", exact: true }).click();
  await page.getByRole("button", { name: "Allowed Magluto", exact: true }).click();
  await page.getByTestId("next").click();

  // 4 — photos, contact, email OTP
  await expect(page.getByTestId("progress")).toHaveAttribute("data-step", "4");
  await page.getByLabel("Mobile number for tenants").fill(phone);
  if (messenger) await page.getByLabel(/Messenger username/).fill(messenger);
  await page.getByTestId("photo-input").setInputFiles([
    { name: "room-1.png", mimeType: "image/png", buffer: PNG },
    { name: "room-2.png", mimeType: "image/png", buffer: PNG },
  ]);
  await page.getByLabel("Email address").fill(email);
  await page.getByTestId("send-code").click();
  await expect(page.getByTestId("spam-note")).toBeVisible();

  const otp = await fetchOtp(email);
  await page.getByLabel("6-digit code").fill(otp);
  await page.getByTestId("verify-code").click();

  await page.waitForURL(/\/landlord\/rooms\?new=/, { timeout: 30_000 });
  await expect(page.getByTestId("live-banner")).toBeVisible();
  const id = new URL(page.url()).searchParams.get("new")!;
  return { id, email };
}

/** Switches the price step to per-bed-type pricing and fills each row. */
export async function fillBedPrices(page: Page, rows: [string, string][]) {
  if (!(await page.getByTestId("bed-prices").isVisible())) await page.getByTestId("bed-prices-toggle").click();
  for (let i = 0; i < rows.length; i++) {
    if (!(await page.getByLabel(`Bed type ${i + 1}`, { exact: true }).isVisible()))
      await page.getByRole("button", { name: "+ Add bed type" }).click();
    await page.getByLabel(`Bed type ${i + 1}`, { exact: true }).fill(rows[i][0]);
    await page.getByLabel(`Price for bed type ${i + 1}`).fill(rows[i][1]);
  }
}

export async function setStepper(page: Page, testId: string, target: number) {
  const box = page.getByTestId(testId);
  const value = box.getByTestId(`${testId}-value`);
  for (let i = 0; i < 60; i++) {
    const current = Number(await value.textContent());
    if (current === target) return;
    await box.getByRole("button", { name: current < target ? /Increase/ : /Decrease/ }).click();
  }
  await expect(value).toHaveText(String(target));
}
