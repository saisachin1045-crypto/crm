import { randomUUID } from 'node:crypto';

export type Lead = { firstName: string; lastName: string; company: string; email: string; status: string };

// Unique values let tests run in parallel without finding each other's records.
export function buildLead(overrides: Partial<Lead> = {}): Lead {
  const id = randomUUID().slice(0, 8);
  return { firstName: 'Test', lastName: `Lead-${id}`, company: `Company-${id}`, email: `lead-${id}@mail.example`, status: 'New', ...overrides };
}
