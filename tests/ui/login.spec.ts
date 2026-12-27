import { test, expect } from '../fixtures/test';
import { users } from '../fixtures/users';

// These tests start logged out, so they ignore the saved admin session.
test.use({ storageState: { cookies: [], origins: [] } });

test('a valid user lands on Home', async ({ loginPage, page }) => {
  await loginPage.goto();
  await loginPage.login(users.rep.username, users.rep.password);
  await expect(page.getByRole('heading', { name: 'Welcome, Rohan' })).toBeVisible();
});

test('a wrong password shows an error', async ({ loginPage }) => {
  await loginPage.goto();
  await loginPage.login(users.rep.username, 'not-the-password');
  await expect(loginPage.error).toHaveText('Wrong username or password');
});
