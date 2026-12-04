<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## AFRICAPOS architecture
- Roles live in public.user_roles (app_role: super_admin, merchant), checked with has_role(); why: avoid privilege escalation.
- Signup trigger handle_new_user creates profile, shop (trial 14 days, XOF, Africa/Abidjan, CI) and merchant role; why: every account gets a usable shop without client writes.
- Billing fields on shops (subscription_status, trial_ends_at, owner_id) are blocked for owners by trigger protect_shop_billing; why: merchants must not extend their own trial.
- Protected pages live under src/routes/_authenticated/ (app/ = merchant, admin/ = super admin gated in beforeLoad); why: single client-side gate, SSR off for session pages.
- Account context (roles, profile, shop) is one query, accountQueryOptions in src/lib/account.ts, key ["account"]; why: layouts and guards share one cache entry.
- UI copy is French; schema changes are shown to the user as SQL migrations; why: user requirement.
