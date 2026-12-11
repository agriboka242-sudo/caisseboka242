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
- Signup trigger handle_new_user creates only profile and merchant role; the authenticated create_my_shop RPC creates a shop atomically during onboarding, with server-controlled defaults and a unique owner index; why: configuration precedes dashboard access and concurrent requests cannot create two shops.
- Billing fields on shops (subscription_status, trial_ends_at, owner_id) are blocked for owners by trigger protect_shop_billing; why: merchants must not extend their own trial.
- Protected pages live under src/routes/_authenticated/ (app/ = merchant, admin/ = super admin gated in beforeLoad); why: single client-side gate, SSR off for session pages.
- Account context (roles, profile, shop) is one query, accountQueryOptions in src/lib/account.ts, key ["account"]; why: layouts and guards share one cache entry.
- UI copy is French; schema changes are shown to the user as SQL migrations; why: user requirement.
- Merchant layout checks role and shop existence; onboarding lives outside that layout under the shared authentication gate; why: missing-shop users can configure without redirect loops.
- Root owns the sole auth event listener, including recovery-session marking; recovery page validates the user and never accepts an ordinary session as recovery; why: avoid competing listeners and accidental password changes.
- Authenticated shop creation uses a server-function wrapper with RLS-scoped context, calling the narrowly privileged RPC; why: the caller cannot supply owner, billing fields, or roles.
- Payment approval/rejection goes only through the SECURITY DEFINER RPC review_payment (super_admin check, row lock, shop activation, audit row in one transaction); merchants can only insert pending payments; why: no client can change subscription state.
- protect_shop_billing also blocks plan_id and current_period_end for the authenticated role; why: same billing protection as trial fields.
- Payment proofs live in private bucket payment-proofs under <shop_id>/ and are opened by short signed URLs; why: proofs are private.
- Expired status is derived client-side by effectiveStatus() in src/lib/admin.ts (ended trial or period); why: no scheduled job needed.
- Inventory uses the existing shop_id as store identity with owner-scoped RLS and private product photos; why: preserve the existing shop model and tenant isolation.
- Manual stock changes go through the transactional record_stock_movement RPC and sales through record_sale (one client-generated sale UUID; it writes sale, lines, one sale movement per product and quantities in one transaction); a future offline queue replays the same UUID and never decrements stock separately; why: unique operation IDs and product row locks prevent double-counting and lost updates.
- Products with stock or movement history are archived instead of deleted; why: retain an auditable stock ledger.
- Sale prices and totals are computed in record_sale from the product row, never taken from the client; why: the till cannot be made to undercharge.
- Merchants declare plan payments on /app/abonnement (mobile money methods only, one pending payment per shop by partial unique index) and read payment instructions only through the get_payment_info RPC; why: platform_settings stays admin-only and activation stays manual via review_payment.
- Payment receipt is confirmed by the role-checked confirm_payment_received RPC; payment update triggers write recipient-only notifications in the same transaction, uniquely keyed by payment and event, and approval implicitly confirms receipt; why: declarations are not proof of receipt and retries must not duplicate notifications.
- The merchant shell hosts one notification query, refreshed every 30 seconds while visible, with only read_at writable under recipient RLS; why: durable notifications remain private without adding realtime subscriptions or external email dependencies.
