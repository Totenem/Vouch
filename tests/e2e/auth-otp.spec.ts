import { expect, test } from "./fixtures";
import { createBedspaceListing, fetchOtp, uniqueEmail } from "./helpers";

test.describe("email OTP sign-in: edge cases", () => {
  test("invalid email keeps Send disabled; wrong code shows a coded error; change email + resend cooldown", async ({
    page,
  }) => {
    await page.goto("/landlord/rooms");
    await expect(page.getByRole("heading", { name: "Sign in to My Rooms" })).toBeVisible();

    const send = page.getByTestId("send-code");
    const emailInput = page.getByLabel("Email address");
    await expect(send).toBeDisabled();
    for (const bad of ["juan", "juan@", "juan@mail", "ju an@mail.com"]) {
      await emailInput.fill(bad);
      await expect(send).toBeDisabled();
    }

    const email = uniqueEmail("otp-edge");
    await emailInput.fill(`  ${email.toUpperCase()}  `); // trimmed + lowercased
    await send.click();
    await expect(page.getByTestId("spam-note")).toBeVisible();
    await expect(page.getByText(email, { exact: true })).toBeVisible(); // shown normalized

    const resend = page.getByRole("button", { name: /Resend in \d+s/ });
    await expect(resend).toBeDisabled();

    // code input strips non-digits and caps at 6; Verify needs exactly 6
    const code = page.getByLabel("6-digit code");
    const verify = page.getByTestId("verify-code");
    await code.fill("12a3");
    await expect(code).toHaveValue("123");
    await expect(verify).toBeDisabled();
    await code.fill("1234567");
    await expect(code).toHaveValue("123456");

    const real = await fetchOtp(email.trim());
    const wrong = real === "000000" ? "111111" : "000000";
    await code.fill(wrong);
    await verify.click();
    await expect(page.getByTestId("error-note")).toContainText("VOUCH-AUTH-002");
    await expect(page).toHaveURL(/\/landlord\/rooms$/);

    // correct code now works
    await code.fill(real);
    await verify.click();
    await expect(page.getByRole("heading", { name: "My Rooms" })).toBeVisible();
    await expect(page.getByText(email.trim())).toBeVisible();
    await expect(page.getByText("No listings yet")).toBeVisible();

    // sign out → back to sign-in, change-email path works
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByRole("heading", { name: "Sign in to My Rooms" })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: "Sign in to My Rooms" })).toBeVisible();
    await page.getByLabel("Email address").fill(uniqueEmail("change"));
    await page.getByTestId("send-code").click();
    await page.getByRole("button", { name: "Change email" }).click();
    await expect(page.getByLabel("Email address")).toBeVisible();
  });

  test("signed-in landlord posts a second listing without another OTP, and sees both", async ({ page }) => {
    const first = await createBedspaceListing(page, { barangay: "Bucal" });

    await page.getByRole("link", { name: "+ Add another room" }).click();
    await page.getByRole("button", { name: "Pansol", exact: true }).click();
    await page.getByTestId("next").click();
    await page.getByTestId("listing-kind-apartment").click();
    await page.getByTestId("next").click();
    await page.getByLabel(/Monthly rent/).fill("9500");
    await page.getByTestId("next").click();
    await page.getByTestId("photo-input").setInputFiles([
      { name: "a.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64") },
      { name: "b.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64") },
    ]);
    await page.getByLabel("Mobile number for tenants").fill("09181234567");

    await expect(page.getByText(`Posting as ${first.email}`)).toBeVisible();
    await expect(page.getByLabel("Email address")).toHaveCount(0);
    await page.getByTestId("publish").click();
    await page.waitForURL(/\/landlord\/rooms\?new=/);

    await expect(page.getByTestId("my-room")).toHaveCount(2);
    const apt = page.getByTestId("my-room").filter({ hasText: "Apartment in Pansol" });
    await expect(apt.getByTestId("slots-label")).toHaveText("Available now");
  });

  test("magic-link callback: shows link errors and refuses open redirects", async ({ page }) => {
    await page.goto("/auth/callback?error_description=Email+link+is+invalid+or+has+expired");
    await expect(page.getByText("That link didn't work")).toBeVisible();
    await expect(page.getByText(/VOUCH-AUTH-010/)).toBeVisible();

    await page.goto("/auth/callback?next=//evil.example.com");
    await page.waitForURL(/\/landlord\/rooms$/);
    await page.goto("/auth/callback?next=https://evil.example.com");
    await page.waitForURL(/\/landlord\/rooms$/);
    expect(new URL(page.url()).host).not.toContain("evil");
  });
});
