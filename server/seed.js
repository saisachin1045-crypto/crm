// Demo data. Everything here is invented. The app only listens on your own computer.
const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

module.exports = function seed() {
  const users = [
    { id: 'usr-1', name: 'Asha Menon', username: 'admin', password: 'admin-demo', role: 'admin' },
    { id: 'usr-2', name: 'Rohan Das', username: 'rep', password: 'rep-demo', role: 'rep' },
    { id: 'usr-3', name: 'Vera Pinto', username: 'viewer', password: 'viewer-demo', role: 'viewer' },
  ];
  const companies = ['Bluefern Foods', 'Copperline Motors', 'Dawnridge Health', 'Eastquay Finance', 'Fable Retail', 'Granite Loop', 'Hollowbrook Labs', 'Indigo Freight'];
  const industries = ['Retail', 'Manufacturing', 'Healthcare', 'Finance', 'Retail', 'Technology', 'Technology', 'Manufacturing'];
  const first = ['Meera', 'Arjun', 'Nisha', 'Kabir', 'Leela', 'Dev', 'Tara', 'Imran'];
  const last = ['Kulkarni', 'Bose', 'Fernandes', 'Shetty', 'Varma', 'Khanna', 'Naidu', 'Qureshi'];
  const slug = (s) => s.toLowerCase().replace(/[^a-z]+/g, '');
  const owner = (i) => (i % 2 ? 'usr-1' : 'usr-2');

  const accounts = companies.map((name, i) => ({
    id: `acc-${i + 1}`, name, industry: industries[i], website: `https://${slug(name)}.example`,
    phone: `+91 80000 10${i}00`, employees: 40 * (i + 1), ownerId: owner(i),
  }));
  const contacts = accounts.map((a, i) => ({
    id: `con-${i + 1}`, firstName: first[i], lastName: last[i], accountId: a.id,
    title: ['Buyer', 'IT Manager', 'Director', 'Operations Lead'][i % 4],
    email: `${slug(first[i])}@${slug(a.name)}.example`, phone: `+91 80000 20${i}00`,
  }));
  const leads = Array.from({ length: 24 }, (_, i) => {
    const f = first[(i * 3) % 8]; const l = last[(i + Math.floor(i / 8)) % 8];
    return {
      id: `lea-${i + 1}`, firstName: f, lastName: l, company: `${['Juniper', 'Kestrel', 'Lantern', 'Marigold', 'Northway', 'Orchard'][i % 6]} ${['Works', 'Systems', 'Trading', 'Studio'][Math.floor(i / 6)]}`,
      email: `${slug(f)}.${slug(l)}${i + 1}@mail.example`, phone: `+91 80000 3${String(i).padStart(2, '0')}00`,
      status: ['New', 'Contacted', 'Qualified', 'Unqualified'][i % 4],
      source: ['Website', 'Referral', 'Event', 'Cold call'][(i + 1) % 4], rating: ['Hot', 'Warm', 'Cold'][i % 3], ownerId: owner(i),
    };
  });
  const stages = ['Prospecting', 'Qualification', 'Proposal', 'Negotiation', 'Closed Won', 'Closed Lost', 'Prospecting', 'Proposal', 'Closed Won', 'Qualification'];
  const opportunities = stages.map((stage, i) => ({
    id: `opp-${i + 1}`, name: `${companies[i % 8]} ${i < 8 ? 'rollout' : 'renewal'}`, accountId: `acc-${(i % 8) + 1}`,
    stage, amount: 150000 + i * 85000, closeDate: day(10 + i * 9),
    lossReason: stage === 'Closed Lost' ? 'Budget cut' : '', ownerId: owner(i),
  }));
  const tasks = ['Send proposal', 'Call about renewal', 'Prepare demo', 'Collect feedback', 'Update contract', 'Book site visit'].map((name, i) => ({
    id: `tas-${i + 1}`, name, dueDate: day(i * 3 - 4), priority: ['High', 'Normal', 'Low'][i % 3],
    status: ['Open', 'In progress', 'Done'][i % 3], contactId: `con-${i + 1}`, ownerId: owner(i),
  }));
  return { users, accounts, contacts, leads, opportunities, tasks };
};
