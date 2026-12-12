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

Never put the Supabase `service_role` key in `supabase-config.js` or any other
browser-side file.
