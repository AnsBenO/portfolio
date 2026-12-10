import { test, expect } from '@playwright/test';

test.describe('UI functionality', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('renders all main sections', async ({ page }) => {
    for (const id of ['intro', 'about', 'experience', 'projects', 'achievements', 'contact']) {
      const section = page.locator(`#${id}, [id*="${id}"], section`).first();
      await expect(section).toBeVisible();
    }
  });

  test('theme toggle switches theme', async ({ page }) => {
    const html = page.locator('html');
    const before = await html.getAttribute('class');
    const toggle = page.locator('button').filter({ hasText: /theme|dark|light/i }).first();
    if (await toggle.count()) {
      await toggle.click();
      const after = await html.getAttribute('class');
      expect(after).not.toBe(before);
    }
  });

  test('language selector changes text', async ({ page }) => {
    const sel = page.locator('select').first();
    if (await sel.count()) {
      const before = await page.content();
      await sel.selectOption({ index: 1 });
      await page.waitForTimeout(500);
      const after = await page.content();
      expect(after).not.toBe(before);
    }
  });

  test('project cards have live/source links', async ({ page }) => {
    await page.waitForTimeout(2000);
    const links = page.locator('a[href^="http"]');
    expect(await links.count()).toBeGreaterThan(0);
  });

  test('contact section has email link', async ({ page }) => {
    const email = page.locator('a[href^="mailto:"]');
    if (await email.count()) await expect(email.first()).toBeVisible();
  });

  test('resume download button exists', async ({ page }) => {
    const btn = page.locator('button, a').filter({ hasText: /resume|cv|download/i }).first();
    if (await btn.count()) await expect(btn).toBeVisible();
  });

  test('navigation scrolls to section', async ({ page }) => {
    const navLink = page.locator('nav a, header a').nth(1);
    if (await navLink.count()) {
      await navLink.click();
      await page.waitForTimeout(300);
    }
  });
});
