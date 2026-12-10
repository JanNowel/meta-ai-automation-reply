import { expect, test } from '@playwright/test';

test.describe('Personal Messenger AI Assistant Dashboard E2E', () => {
  test('enforces dashboard authentication and displays personal Messenger compliance banner', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('Personal Messenger AI Assistant')).toBeVisible();
    await expect(page.getByText('Zero Facebook credential collection')).toBeVisible();

    await page.getByRole('button', { name: 'Create Account' }).click();
    const uniqueEmail = `e2e_${Date.now()}@local.messenger-ai`;
    await page.getByLabel('Full Name').fill('E2E Operator');
    await page.getByLabel('Email Address').fill(uniqueEmail);
    await page.getByLabel('Password').fill('StrongPass123!');
    await page.getByRole('button', { name: 'Create Account' }).nth(1).click();

    await expect(page.getByText('Operations Overview')).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('Personal Facebook Messenger API Limitation')).toBeVisible();
  });

  test('navigates across Models, Messaging Connector, Automation Controls, and Emergency Stop', async ({ page }) => {
    await page.goto('/');
    const uniqueEmail = `e2e_nav_${Date.now()}@local.messenger-ai`;
    await page.getByRole('button', { name: 'Create Account' }).click();
    await page.getByLabel('Full Name').fill('Nav Tester');
    await page.getByLabel('Email Address').fill(uniqueEmail);
    await page.getByLabel('Password').fill('StrongPass123!');
    await page.getByRole('button', { name: 'Create Account' }).nth(1).click();

    await expect(page.getByText('Operations Overview')).toBeVisible({ timeout: 10000 });

    await page.getByRole('link', { name: 'NVIDIA AI Models' }).click();
    await expect(page.getByText('NVIDIA Multi-Model AI Configuration')).toBeVisible();

    await page.getByRole('link', { name: 'Messaging Connector' }).click();
    await expect(page.getByText('Meta Personal Messenger Policy & Security Diagnostics')).toBeVisible();

    await page.getByRole('link', { name: 'Automation Controls' }).click();
    await expect(page.getByText('Emergency Stop Kill-Switch')).toBeVisible();

    await page.getByTestId('emergency-stop-btn').click();
    await expect(page.getByText('EMERGENCY STOPPED')).toBeVisible();
  });
});
