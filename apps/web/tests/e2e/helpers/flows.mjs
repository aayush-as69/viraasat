// Shared user flows for journey specs.

/** From /start, choose "describe in my own words", type the text and optionally submit it. */
export async function startDescribe(page, text, { submit = true } = {}) {
  await page.locator('a[href="/intake/describe"]').first().click();
  await page.waitForURL(/\/intake\/describe/);
  const textbox = page.locator('textarea#desc');
  await textbox.fill(text);
  const button = page.locator('form button[type="submit"]').first();
  if (submit) {
    await button.click();
    await page.waitForURL(/\/review/);
  }
  return { textbox, submit: button };
}

/** Accept every proposal on /review and confirm, landing on /home. */
export async function acceptAll(page) {
  for (let i = 0; i < 30; i++) {
    const btn = page.locator('.prop:not(.decided) .prop-actions .btn.primary').first();
    if (!(await btn.count())) break;
    await btn.click();
  }
  await page.locator('.confirm-bar .btn.primary').click();
  await page.waitForURL(/\/home/);
}
