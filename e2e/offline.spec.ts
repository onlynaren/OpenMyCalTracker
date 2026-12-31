import { expect, test } from '@playwright/test';

test('first offline launch after initial online visit renders full app and logs food offline', async ({
  context,
  page
}) => {
  // 1. First online visit: loads app and registers service worker on window load.
  await page.goto('/');
  await expect(page.getByText(/kcal remaining/i)).toBeVisible();

  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    if (reg.active?.state === 'activated') return;
    await new Promise<void>((resolve) => {
      const worker = reg.installing ?? reg.waiting ?? reg.active;
      if (!worker || worker.state === 'activated') return resolve();
      worker.addEventListener('statechange', () => {
        if (worker.state === 'activated') resolve();
      });
    });
  });

  // Clear browser HTTP cache so offline launch depends strictly on Service Worker CacheStorage.
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.clearBrowserCache');

  // 2. Immediately go offline (no second online reload) and reopen in a fresh page.
  await context.setOffline(true);
  await page.close();

  const offlinePage = await context.newPage();
  const failedAssets: string[] = [];
  offlinePage.on('requestfailed', (req) => {
    failedAssets.push(`${req.url()} (${req.failure()?.errorText ?? 'failed'})`);
  });

  await offlinePage.goto('/', { waitUntil: 'domcontentloaded' });

  // Old broken SW serves index.html from cache, then fails /assets/index-*.js -> blank #app.
  await expect(offlinePage.getByText(/kcal remaining/i)).toBeVisible({ timeout: 5000 });
  expect(failedAssets).toEqual([]);

  // 3. Log a meal while offline and reload offline; meal must remain visible.
  await offlinePage.getByRole('button', { name: 'Log food' }).click();
  await offlinePage.getByPlaceholder('Search idli, dosa, sambar, biryani').fill('Idli');
  await offlinePage.getByRole('button', { name: /Idli/i }).first().click();
  await offlinePage.getByRole('button', { name: /Log \d+ kcal/i }).click();

  await offlinePage.reload({ waitUntil: 'domcontentloaded' });
  await expect(offlinePage.getByText('78 /')).toBeVisible({ timeout: 5000 });
});
