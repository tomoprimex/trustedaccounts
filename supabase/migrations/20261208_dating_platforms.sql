-- =====================================================================
-- TrustedAccounts: add dating-app platforms
-- Run once in Supabase → SQL Editor. Safe to re-run.
-- =====================================================================

alter table public.accounts drop constraint if exists accounts_platform_check;
alter table public.accounts
  add constraint accounts_platform_check
  check (platform in (
    'facebook', 'instagram', 'youtube', 'tiktok', 'twitter', 'linkedin',
    'reddit', 'hotmail', 'discord',
    'plentyoffish', 'grindr', 'tinder', 'bumble', 'badoo', 'meetme', 'taimi',
    'whatsapp'
  )) not valid;

notify pgrst, 'reload schema';
