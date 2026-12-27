// Interrupted work (owner: J): the offline state is announced in words, typed work survives a lost
// connection, and the app recovers when the connection returns.
import { test, expect } from '@playwright/test';
import { open, routeExists, translator } from './helpers/app.mjs';
import { OPENING } from './helpers/api.mjs';
import { startDescribe } from './helpers/flows.mjs';

for (const width of [390, 1440]) {
  test(`offline status is shown in words and recovers at ${width}px`, async ({ page, context }) => {
    const t = await translator('en');
    await page.setViewportSize({ width, height: 844 });
    await open(page, '/');
    await context.setOffline(true);
    // Words, not only a coloured dot (WCAG 1.4.1), and announced through a live region.
    await expect(page.getByText(t('state.offline')).first()).toBeVisible();
    const live = page.locator('[role="status"], [aria-live]').filter({ hasText: t('state.offline') });
    await expect(live.first()).toBeAttached();
    await context.setOffline(false);
    await expect(page.getByText(t('state.offline'))).toHaveCount(0);
  });
}

test('typed description survives a lost connection and the step can be retried', async ({ page, context, request }) => {
  test.fixme(!(await routeExists(request, '/start')), '/start is not built yet (owner E)');
  const t = await translator('en');
  await open(page, '/start');
  const text = OPENING.sample_banks.en;
  const { textbox, submit } = await startDescribe(page, text, { submit: false });
  await context.setOffline(true);
  await submit.click();
  // A calm error that keeps the answers, never a blank screen.
  await expect(page.getByRole('alert').first()).toBeVisible();
  await expect(textbox).toHaveValue(text);
  await context.setOffline(false);
  await expect(page.getByText(t('state.offline'))).toHaveCount(0);
  await submit.click();
  await page.waitForURL(/\/review/);
});
