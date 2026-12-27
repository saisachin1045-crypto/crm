import { test as base } from '@playwright/test';
import { LoginPage } from '../pages/LoginPage';
import { LeadsPage } from '../pages/LeadsPage';
import { LeadDetailPage } from '../pages/LeadDetailPage';

type Pages = { loginPage: LoginPage; leadsPage: LeadsPage; leadDetailPage: LeadDetailPage };

// Import `test` from this file, and each test can ask for the page objects it needs.
export const test = base.extend<Pages>({
  loginPage: async ({ page }, use) => { await use(new LoginPage(page)); },
  leadsPage: async ({ page }, use) => { await use(new LeadsPage(page)); },
  leadDetailPage: async ({ page }, use) => { await use(new LeadDetailPage(page)); },
});
export { expect } from '@playwright/test';
