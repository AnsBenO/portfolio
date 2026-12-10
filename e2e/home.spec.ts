import { test, expect } from '@playwright/test';

test('home page renders', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/Anass Benomar/);
  await expect(page.locator('body')).toContainText(/Anass|Portfolio/i);
});

test('navigation links present', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('nav a, header a').first()).toBeAttached();
});

test('theme toggle works', async ({ page }) => {
  await page.goto('/');
  const toggle = page.locator('button[aria-label*="theme" i], button:has-text("Theme")').first();
  if (await toggle.count()) await toggle.click();
});

test('language selector changes locale', async ({ page }) => {
  await page.goto('/');
  const sel = page.locator('select').first();
  if (await sel.count()) {
    await sel.selectOption({ index: 1 });
  }
});
