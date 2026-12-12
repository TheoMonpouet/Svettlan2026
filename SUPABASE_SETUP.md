# Supabase setup

1. Create a Supabase project.
2. Open **SQL Editor** and run `supabase.sql`.
3. In Supabase, open **Project Settings > API** and copy:
   - Project URL
   - anon/publishable key
4. Update `supabase-config.js`:

```js
window.SUPABASE_CONFIG = {
    url: "https://your-project.supabase.co",
    anonKey: "your-anon-or-publishable-key",
    table: "rows"
};
```

The table contains `id`, `Name`, `text`, `datetimeinsert`, `IsDone`, and
`datetimemarkedasdone`.
`datetimeinsert` is assigned automatically when a row is inserted.

The included page can retrieve, insert, and delete rows. The SQL grants those
operations to anonymous visitors. If the website should only allow signed-in
users, replace the public policies with authenticated-only policies.

The SQL also creates `ReceiptRows` with `id`, `name`, `amount`, and `Username`.
The receipt page inserts corrected receipt rows into this table and then
returns to the home page. New receipt rows are saved with `Username` set to
`null`.
The table also has `created_at`, which is used by the assignment page to hide
assigned rows older than the selected date while always showing unassigned rows.
`PaidBy` stores the person who paid the whole receipt for that row.
`is_paid` marks receipt rows as paid after a payer-payee settlement is completed.
`is_shared` marks an item as equally split between all six people and excludes it from assignment.

Never put the Supabase `service_role` key in `supabase-config.js` or any other
browser-side file.
