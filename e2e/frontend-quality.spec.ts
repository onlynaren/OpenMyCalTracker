import { expect, test } from '@playwright/test';

test('food-logging flow updates dashboard, daily log, and persists across reload', async ({
  page
}) => {
  await page.goto('/');
  await expect(page.getByText(/kcal remaining/i)).toBeVisible();

  await page.getByRole('button', { name: 'Log food' }).click();
  const dialog = page.getByRole('dialog', { name: 'Log food' });
  await expect(dialog).toBeVisible();

  await dialog.getByPlaceholder('Search idli, dosa, sambar, biryani').fill('Masala Dosa');
  await dialog.getByRole('button', { name: /Masala Dosa/i }).first().click();

  await expect(dialog.getByRole('heading', { name: 'Masala Dosa' })).toBeVisible();
  await dialog.getByRole('button', { name: /Log \d+ kcal/i }).click();
  await expect(dialog).toBeHidden();

  await expect(page.getByText('310 /')).toBeVisible();

  await page.getByRole('button', { name: 'Log', exact: true }).click();
  await expect(page.getByText('Masala Dosa')).toBeVisible();

  await page.reload();
  await expect(page.getByText('310 /')).toBeVisible();
});

test('keyboard navigation: modal focus trap, Escape restore, chart focus, and Import JSON reachability', async ({
  page
}) => {
  await page.goto('/');

  // Open QuickLogModal via keyboard on the "Log food" button.
  const logFoodBtn = page.getByRole('button', { name: 'Log food' });
  await logFoodBtn.focus();
  await expect(logFoodBtn).toBeFocused();
  await page.keyboard.press('Enter');

  const dialog = page.getByRole('dialog', { name: 'Log food' });
  await expect(dialog).toBeVisible();

  // Focus starts inside the dialog on desktop.
  await expect(dialog.getByPlaceholder('Search idli, dosa, sambar, biryani')).toBeFocused({
    timeout: 2000
  });

  // Tab repeatedly and verify focus never leaves the modal dialog.
  for (let i = 0; i < 15; i++) {
    await page.keyboard.press('Tab');
    const insideDialog = await page.evaluate(() => {
      const dlg = document.querySelector('[role="dialog"]');
      return Boolean(dlg && dlg.contains(document.activeElement));
    });
    expect(insideDialog).toBe(true);
  }

  // Pressing Escape closes the modal and restores focus to the opener button.
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(logFoodBtn).toBeFocused();

  // Verify chart bars can receive keyboard focus with a visible focus outline.
  const firstBar = page.getByRole('button', { name: /Mon:/i });
  await firstBar.focus();
  await expect(firstBar).toBeFocused();
  const outlineStyle = await firstBar.evaluate((el) => getComputedStyle(el).outlineStyle);
  expect(outlineStyle).not.toBe('none');

  // Verify "Import JSON" file input on More -> Data & Backup tab is keyboard-focusable.
  await page.getByRole('button', { name: 'More', exact: true }).click();
  await page.getByRole('button', { name: 'Data & Backup' }).click();
  const importInput = page.locator('input[type="file"]');
  await importInput.focus();
  await expect(importInput).toBeFocused();
});

test('blocks pinch, multi-tap, ctrl-wheel, and keyboard zoom', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');

  const viewportMeta = await page.locator('meta[name="viewport"]').getAttribute('content');
  expect(viewportMeta).toContain('maximum-scale=1.0');
  expect(viewportMeta).toContain('user-scalable=no');

  const touchAction = await page.evaluate(() => getComputedStyle(document.body).touchAction);
  expect(touchAction).toBe('pan-x pan-y');

  const prevented = await page.evaluate(() => {
    const gesture = new Event('gesturestart', { cancelable: true });
    document.dispatchEvent(gesture);

    const wheel = new WheelEvent('wheel', { ctrlKey: true, deltaY: -100, cancelable: true });
    window.dispatchEvent(wheel);

    const keyZoom = new KeyboardEvent('keydown', { key: '+', ctrlKey: true, cancelable: true });
    window.dispatchEvent(keyZoom);

    const dbl = new MouseEvent('dblclick', { cancelable: true });
    document.dispatchEvent(dbl);

    const tap1 = new Event('touchend', { cancelable: true, bubbles: true });
    const tap2 = new Event('touchend', { cancelable: true, bubbles: true });
    const tap3 = new Event('touchend', { cancelable: true, bubbles: true });
    const tap4 = new Event('touchend', { cancelable: true, bubbles: true });
    document.body.dispatchEvent(tap1);
    document.body.dispatchEvent(tap2);
    document.body.dispatchEvent(tap3);
    document.body.dispatchEvent(tap4);

    return {
      gesture: gesture.defaultPrevented,
      wheel: wheel.defaultPrevented,
      keyZoom: keyZoom.defaultPrevented,
      dbl: dbl.defaultPrevented,
      tap2: tap2.defaultPrevented,
      tap3: tap3.defaultPrevented,
      tap4: tap4.defaultPrevented
    };
  });

  expect(prevented).toEqual({
    gesture: true,
    wheel: true,
    keyZoom: true,
    dbl: true,
    tap2: true,
    tap3: true,
    tap4: true
  });
});
