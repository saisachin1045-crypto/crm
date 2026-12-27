import { test, expect } from '../fixtures/test';
import { buildLead } from '../fixtures/data';

test('a new lead can be found by search', async ({ leadsPage, leadDetailPage }) => {
  const lead = buildLead();
  await leadsPage.goto();
  await leadsPage.create(lead);
  await expect(leadDetailPage.heading(`${lead.firstName} ${lead.lastName}`)).toBeVisible();

  await leadsPage.goto();
  await leadsPage.search(lead.email);
  await expect(leadsPage.count).toHaveText('1 lead');
  await expect(leadsPage.row(lead.email)).toContainText(lead.company);
});

test('required fields are checked', async ({ leadsPage }) => {
  await leadsPage.goto();
  await leadsPage.create(buildLead({ lastName: '' }));
  await expect(leadsPage.dialog.getByText('Last name is required')).toBeVisible();
});

test('a qualified lead converts to an account and a deal', async ({ request, leadDetailPage, page }) => {
  const lead = buildLead({ status: 'Qualified' });
  // The API creates the starting data, so the browser only does the part under test.
  const { id } = await (await request.post('/api/leads', { data: lead })).json();

  await leadDetailPage.goto(id);
  await leadDetailPage.convert({ amount: '50000', closeDate: '2030-01-31' });

  await expect(page.getByRole('heading', { name: lead.company, level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: `${lead.company} deal` })).toBeVisible();
});
