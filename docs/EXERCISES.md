# Exercises

Write these yourself, in this order. Each one adds a skill that interviewers ask about.

1. **Edit a lead.** Add an `edit` method to `LeadDetailPage` and check the new value.
2. **Sort, filter and page the leads table.** Practise `aria-sort`, table rows and web-first assertions.
3. **Write `AccountsPage`.** Then notice what it shares with `LeadsPage`, and decide whether a base class or a shared component is cleaner.
4. **Pick an account in the contact form.** The lookup loads its options as you type. Don't use `waitForTimeout`.
5. **Test the roles.** Save a session for the rep and the viewer in `auth.setup.ts`, then run the same check for all three roles from a data table.
6. **Drag a deal on the pipeline.** Include the Closed Lost case, which opens a form.
7. **Download the CSV.** Use `page.waitForEvent('download')` and check the file's contents.
8. **Mock a failure.** Use `page.route` to make the leads API return 500 and check the message the user sees.
9. **Add an API-seeded fixture.** Create a lead before the test and delete it afterwards.
10. **Add Firefox and WebKit projects,** then split the CI run into shards.

For each one, be ready to say why you chose that locator, what the test waits for, and how its data stays separate from other tests.
