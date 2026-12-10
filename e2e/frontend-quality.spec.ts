import { expect, test } from '@playwright/test';

test('food-logging flow updates dashboard, daily log, and persists across reload', async ({
  page
}) => {
  await page.goto('/');
  await expect(page.getByText("Today's intake")).toBeVisible();

  await page.getByRole('button', { name: 'Log food' }).click();
  const dialog = page.getByRole('dialog', { name: 'Log food' });
  await expect(dialog).toBeVisible();

  await dialog.getByPlaceholder('Search foods, macros, or brands').fill('Masala Dosa');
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
  await expect(dialog.getByPlaceholder('Search foods, macros, or brands')).toBeFocused({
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

  // Verify "Import JSON" file input on More tab is keyboard-focusable (not display:none).
  await page.getByRole('button', { name: 'More', exact: true }).click();
  const importInput = page.locator('input[type="file"]');
  await importInput.focus();
  await expect(importInput).toBeFocused();
});

test('supports pinch zoom and renders cleanly at 200% text zoom without horizontal overflow', async ({
  page
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');

  const viewportMeta = await page.locator('meta[name="viewport"]').getAttribute('content');
  expect(viewportMeta).not.toContain('user-scalable=no');
  expect(viewportMeta).not.toContain('maximum-scale=1');

  // Apply 200% root text zoom.
  await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });

  for (const tabName of ['Dashboard', 'Log', 'Plan', 'More'] as const) {
    await page.getByRole('button', { name: tabName, exact: true }).click();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow, `Horizontal overflow on ${tabName} tab at 200% text zoom`).toBeLessThanOrEqual(
      1
    );
  }

  // Also check QuickLogModal at 200% text zoom.
  await page.getByRole('button', { name: 'Log food' }).click();
  await expect(page.getByRole('dialog', { name: 'Log food' })).toBeVisible();
  const modalOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  expect(modalOverflow).toBeLessThanOrEqual(1);
});
