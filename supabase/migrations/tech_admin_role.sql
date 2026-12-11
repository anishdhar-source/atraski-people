-- Tech Admin login (applied 11 Dec 2026): a separate shared login for the tech person to test and support the portal.
-- Same rights as HR Admin: lvl() = 3 and is_hr() = true. Only the CEO can create it, reset it or take it away.
alter table public.members drop constraint members_role_check;
alter table public.members add constraint members_role_check check (role = any (array['pending','member','finance','finance_team','admin','hr','hr_team','tech','owner']));
-- private.lvl(): 'tech' -> 3;  private.is_hr(): role in ('hr','tech','owner');
-- private.members_guard(): 'tech' added to the CEO-only roles.
