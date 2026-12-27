import type { Locator, Page } from '@playwright/test';
import type { Lead } from '../fixtures/data';

export class LeadsPage {
  readonly newButton: Locator;
  readonly dialog: Locator;
  readonly count: Locator;

  constructor(private readonly page: Page) {
    this.newButton = page.getByRole('button', { name: 'New lead' });
    this.dialog = page.getByRole('dialog', { name: 'New lead' });
    this.count = page.getByTestId('record-count');
  }

  async goto() {
    await this.page.goto('/#/leads');
  }

  async create(lead: Lead) {
    await this.newButton.click();
    await this.dialog.getByLabel('First name').fill(lead.firstName);
    await this.dialog.getByLabel('Last name').fill(lead.lastName);
    await this.dialog.getByLabel('Company').fill(lead.company);
    await this.dialog.getByLabel('Email').fill(lead.email);
    await this.dialog.getByLabel('Status').selectOption(lead.status);
    await this.dialog.getByRole('button', { name: 'Save' }).click();
  }

  async search(text: string) {
    await this.page.getByRole('searchbox', { name: 'Search leads' }).fill(text);
  }

  row(text: string): Locator {
    return this.page.getByRole('table', { name: 'Leads' }).getByRole('row').filter({ hasText: text });
  }
}
