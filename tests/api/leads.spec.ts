import { test, expect } from '@playwright/test';
import { buildLead } from '../fixtures/data';
import { users } from '../fixtures/users';

test('a duplicate email is rejected', async ({ request }) => {
  const lead = buildLead();
  expect((await request.post('/api/leads', { data: lead })).status()).toBe(201);
  expect((await request.post('/api/leads', { data: lead })).status()).toBe(409);
});

test('a viewer cannot create a lead', async ({ playwright, baseURL }) => {
  const viewer = await playwright.request.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  await viewer.post('/api/login', { data: users.viewer });
  expect((await viewer.post('/api/leads', { data: buildLead() })).status()).toBe(403);
  await viewer.dispose();
});
