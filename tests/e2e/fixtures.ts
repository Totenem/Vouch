import { test as base, expect } from "@playwright/test";

/**
 * Every spec imports `test` from here: any uncaught error in any page (including extra pages
 * opened via browser.newContext()) fails the test with the error message, instead of surfacing
 * later as an unrelated timeout.
 */
export const test = base.extend<{ failOnPageErrors: void }>({
  failOnPageErrors: [
    async ({ context, browser }, use) => {
      const errors: string[] = [];
      const watch = (ctx: typeof context) => {
        ctx.on("page", (p) => p.on("pageerror", (e) => errors.push(`${p.url()}: ${e.message}`)));
        ctx.pages().forEach((p) => p.on("pageerror", (e) => errors.push(`${p.url()}: ${e.message}`)));
      };
      watch(context);
      const origNewContext = browser.newContext.bind(browser);
      browser.newContext = async (...args) => {
        const c = await origNewContext(...args);
        watch(c);
        return c;
      };
      await use();
      browser.newContext = origNewContext;
      expect(errors, "uncaught errors in the page").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
