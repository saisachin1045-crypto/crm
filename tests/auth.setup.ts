import { test as setup, expect } from '@playwright/test';
import { users } from './fixtures/users';

setup('reset the data and save the admin session', async ({ request }) => {
  const login = await request.post('/api/login', { data: users.admin });
  expect(login.ok()).toBeTruthy();
  expect((await request.post('/api/reset')).ok()).toBeTruthy();
  await request.storageState({ path: '.auth/admin.json' });
});
