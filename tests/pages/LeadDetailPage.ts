import type { Locator, Page } from '@playwright/test';

export class LeadDetailPage {
  readonly convertButton: Locator;

  constructor(private readonly page: Page) {
    this.convertButton = page.getByRole('button', { name: 'Convert' });
  }

  async goto(id: string) {
    await this.page.goto(`/#/leads/${id}`);
  }

  heading(name: string): Locator {
    return this.page.getByRole('heading', { name, level: 1 });
  }

  async convert(deal: { amount: string; closeDate: string }) {
    await this.convertButton.click();
    const dialog = this.page.getByRole('dialog', { name: 'Convert lead' });
    await dialog.getByLabel('Amount').fill(deal.amount);
    await dialog.getByLabel('Close date').fill(deal.closeDate);
    await dialog.getByRole('button', { name: 'Convert' }).click();
  }
}
