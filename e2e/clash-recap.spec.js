import { expect, test } from '@playwright/test';

test('the completed clash keeps its calculation available until Weiter', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /sofort spielen/i }).click();
  await page.locator('.arena-card-wrapper .card-stat').first().click();
  await page.getByRole('button', { name: /angreifen/i }).click();
  const clash = page.getByRole('dialog', { name: 'Clash-Ergebnis' });
  const toggle = clash.getByRole('button', { name: /rechenweg/i });
  const table = clash.getByRole('table', { name: 'Schadensberechnung' });
  const outcome = clash.locator('.clash-recap__outcome');
  const next = clash.getByRole('button', { name: 'WEITER', exact: true });

  const bars = clash.locator('.clash-hp-value');
  await expect(bars).toHaveCount(2);
  const initialHp = await bars.allTextContents();
  await expect(clash).toHaveAttribute('data-clash-phase', 'resolved', { timeout: 7000 });
  await expect(clash.getByRole('img', { name: 'VS' })).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(table).toBeHidden();
  const hp = await bars.allTextContents();
  const hit = hp[0] !== initialHp[0] ? 0 : 1;
  await expect(outcome).toBeVisible();
  await expect(outcome).toContainText(`${initialHp[hit] - hp[hit]} HP`);
  const values = await clash.locator('[data-clash-value]').allTextContents();
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(table).toBeVisible();
  await expect(table.locator('tbody tr').first().locator('td').first()).toHaveText(values.join(' − '));
  if (hp[hit] !== initialHp[hit]) await expect(table.locator('tfoot')).toContainText(`${initialHp[hit]} → ${hp[hit]} HP`);
  for (const width of [1280, 1920, 2560]) {
    await page.setViewportSize({ width, height: width * 9 / 16 });
    await expect(table).toBeInViewport({ ratio: 1 });
    await expect(next).toBeInViewport({ ratio: 1 });
    const [left, center, right] = await Promise.all([
      clash.locator('.clash-card--player').boundingBox(),
      table.boundingBox(),
      clash.locator('.clash-card--enemy').boundingBox(),
    ]);
    expect(left.x + left.width).toBeLessThan(center.x);
    expect(center.x + center.width).toBeLessThan(right.x);
  }
  await toggle.press('Enter');
  await expect(table).toBeHidden();
  await expect(outcome).toBeVisible();
  await toggle.press('Space');
  await expect(table).toBeVisible();
  await expect(bars).toHaveText(hp);
  await next.click();
  await expect(clash).toBeHidden();

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.getByRole('button', { name: /blocken/i }).click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  const remaining = await bars.allTextContents();
  await expect(outcome).toHaveText(hp[0] !== remaining[0] ? `Du verlierst ${hp[0] - remaining[0]} HP` : /0 HP/);
  await toggle.click();
  await expect(table).toBeVisible();
  const [defender, attacker] = await clash.locator('[data-clash-value]').allTextContents();
  await expect(table.locator('tbody tr').first().locator('td').first()).toHaveText(`${attacker} − ${defender}`);
});
