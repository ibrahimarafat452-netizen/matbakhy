import { expect, test } from '@playwright/test';
// Demo build (VITE_DEMO_MODE=true): the demo badge is visible. The prod project asserts it is absent.
test('demo build shows the demo badge', async ({ page: p }) => {
  await p.goto('/');
  await p.getByRole('button', { name: 'تخطي' }).click();
  await p.getByRole('button', { name: 'يلا نبدأ' }).click();
  await expect(p.getByText('عرض تجريبي').first()).toBeVisible();
});

test('demo build: dev-states panel unlocks after 5 taps', async ({ page: p }) => {
  await p.goto('/');
  await p.getByRole('button', { name: 'تخطي' }).click();
  await p.getByRole('button', { name: 'يلا نبدأ' }).click();
  await p.getByRole('button', { name: 'الإعدادات' }).click();
  for (let i = 0; i < 5; i++) await p.getByRole('button', { name: /الإصدار|0\.1/ }).click();
  await expect(p.getByText('حالات الشاشات')).toBeVisible();
});
