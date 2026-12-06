-- =====================================================================
-- TrustedAccounts: new marketplace platforms (Reddit, Hotmail/Outlook, Discord)
-- Run once in Supabase → SQL Editor. Safe to re-run.
-- WhatsApp stays allowed so existing WhatsApp listings remain valid,
-- but the app no longer offers it for new listings.
-- =====================================================================

alter table public.accounts drop constraint if exists accounts_platform_check;
alter table public.accounts
  add constraint accounts_platform_check
  check (platform in (
    'facebook', 'instagram', 'youtube', 'tiktok', 'twitter', 'linkedin',
    'reddit', 'hotmail', 'discord',
    'whatsapp'
  )) not valid;

notify pgrst, 'reload schema';
