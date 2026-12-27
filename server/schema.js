// One description of every object, used by the server (validation) and the browser (forms and tables).
const STAGES = {
  Prospecting: 10, Qualification: 25, Proposal: 50, Negotiation: 75, 'Closed Won': 100, 'Closed Lost': 0,
};

const schema = {
  leads: {
    label: 'Lead', plural: 'Leads', filterBy: 'status',
    columns: ['name', 'company', 'email', 'status', 'rating', 'ownerId'],
    search: ['name', 'company', 'email'],
    fields: {
      firstName: { label: 'First name', type: 'text' },
      lastName: { label: 'Last name', type: 'text', required: true },
      company: { label: 'Company', type: 'text', required: true },
      email: { label: 'Email', type: 'email' },
      phone: { label: 'Phone', type: 'tel' },
      status: { label: 'Status', type: 'select', required: true, options: ['New', 'Contacted', 'Qualified', 'Unqualified'], default: 'New' },
      source: { label: 'Source', type: 'select', options: ['Website', 'Referral', 'Event', 'Cold call'] },
      rating: { label: 'Rating', type: 'select', options: ['Hot', 'Warm', 'Cold'] },
      ownerId: { label: 'Owner', type: 'lookup', ref: 'users' },
    },
  },
  accounts: {
    label: 'Account', plural: 'Accounts', filterBy: 'industry',
    columns: ['name', 'industry', 'phone', 'employees', 'ownerId'],
    search: ['name', 'website'],
    fields: {
      name: { label: 'Account name', type: 'text', required: true },
      industry: { label: 'Industry', type: 'select', options: ['Technology', 'Finance', 'Healthcare', 'Manufacturing', 'Retail'] },
      website: { label: 'Website', type: 'text' },
      phone: { label: 'Phone', type: 'tel' },
      employees: { label: 'Employees', type: 'number', min: 0 },
      ownerId: { label: 'Owner', type: 'lookup', ref: 'users' },
    },
  },
  contacts: {
    label: 'Contact', plural: 'Contacts',
    columns: ['name', 'accountId', 'title', 'email', 'phone'],
    search: ['name', 'email', 'title'],
    fields: {
      firstName: { label: 'First name', type: 'text' },
      lastName: { label: 'Last name', type: 'text', required: true },
      accountId: { label: 'Account', type: 'lookup', ref: 'accounts', required: true },
      title: { label: 'Job title', type: 'text' },
      email: { label: 'Email', type: 'email' },
      phone: { label: 'Phone', type: 'tel' },
    },
  },
  opportunities: {
    label: 'Opportunity', plural: 'Opportunities', filterBy: 'stage',
    columns: ['name', 'accountId', 'stage', 'amount', 'closeDate', 'ownerId'],
    search: ['name'],
    fields: {
      name: { label: 'Opportunity name', type: 'text', required: true },
      accountId: { label: 'Account', type: 'lookup', ref: 'accounts', required: true },
      stage: { label: 'Stage', type: 'select', required: true, options: Object.keys(STAGES), default: 'Prospecting' },
      amount: { label: 'Amount', type: 'number', min: 0, currency: true },
      closeDate: { label: 'Close date', type: 'date', required: true },
      lossReason: { label: 'Loss reason', type: 'text' },
      ownerId: { label: 'Owner', type: 'lookup', ref: 'users' },
    },
  },
  tasks: {
    label: 'Task', plural: 'Tasks', filterBy: 'status',
    columns: ['name', 'dueDate', 'priority', 'status', 'ownerId'],
    search: ['name'],
    fields: {
      name: { label: 'Subject', type: 'text', required: true },
      dueDate: { label: 'Due date', type: 'date' },
      priority: { label: 'Priority', type: 'select', required: true, options: ['High', 'Normal', 'Low'], default: 'Normal' },
      status: { label: 'Status', type: 'select', required: true, options: ['Open', 'In progress', 'Done'], default: 'Open' },
      contactId: { label: 'Contact', type: 'lookup', ref: 'contacts' },
      ownerId: { label: 'Owner', type: 'lookup', ref: 'users' },
    },
  },
};

module.exports = { schema, STAGES };
