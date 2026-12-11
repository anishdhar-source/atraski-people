-- Tech Admin never sees salaries (applied 11 Dec 2026).
-- private.can_read / can_write now refuse a 'tech' login for: pay, payruns, paycheck, cand (offers),
-- life (letters), exit (F&F), archive, drivelog — then fall through to the previous rules (renamed *_base).
create or replace function private.is_tech() returns boolean language sql stable security definer set search_path to ''
as $$ select exists (select 1 from public.members where user_id = auth.uid() and role = 'tech') $$;
-- (previous can_read / can_write copied to private.can_read_base / private.can_write_base)
create or replace function private.can_read(p text) returns boolean language plpgsql stable security definer set search_path to ''
as $$
begin
  if private.is_tech() and split_part(p,'/',1) in ('pay','payruns','paycheck','cand','life','exit','archive','drivelog') then return false; end if;
  return private.can_read_base(p);
end $$;
create or replace function private.can_write(p text) returns boolean language plpgsql stable security definer set search_path to ''
as $$
begin
  if private.is_tech() and split_part(p,'/',1) in ('pay','payruns','paycheck','cand','life','exit','archive','drivelog') then return false; end if;
  return private.can_write_base(p);
end $$;
