-- HR Admin access to the pay run and attendance corrections (applied 7 Dec 2026)
-- * private.can_read: pay/* readable by HR; payruns/* (except oldsheet) and paycheck/* readable by HR.
-- * private.can_write: payruns/<ym> and paycheck/<ym> writable by HR. pay/* (salaries) stays CEO-only.
-- * Trigger guard_pay_docs on public.docs: anyone below CEO cannot change a pay run's status, final,
--   lockedAt or finOk (so only the CEO locks/reopens), and only finance can set paycheck fin.s other than "pending".
-- * Attendance corrections are stored in decisions/<uid> as fix_<YYYY-MM-DD> = { st, note, by, at }
--   (decisions/* is already writable only by level 3+ — HR, managers, CEO — never by the employee).
create or replace function private.guard_pay_docs() returns trigger
 language plpgsql security definer set search_path to ''
as $function$
declare owner boolean := private.lvl() >= 4; od jsonb := case when tg_op = 'UPDATE' then old.data else '{}'::jsonb end;
begin
  if owner or auth.uid() is null then return new; end if;
  if new.path like 'payruns/%' then
    if coalesce(new.data->>'status','draft') is distinct from coalesce(od->>'status','draft')
       or (new.data->'final') is distinct from (od->'final')
       or (new.data->'lockedAt') is distinct from (od->'lockedAt')
       or (new.data->'finOk') is distinct from (od->'finOk') then
      raise exception 'Only the CEO can lock or reopen a pay run';
    end if;
  elsif new.path like 'paycheck/%' and not private.is_fin_head() then
    if (new.data->'fin') is distinct from (od->'fin') and coalesce(new.data#>>'{fin,s}','pending') <> 'pending' then
      raise exception 'Only finance can approve a pay run check';
    end if;
  end if;
  return new;
end $function$;
drop trigger if exists guard_pay_docs on public.docs;
create trigger guard_pay_docs before insert or update on public.docs
  for each row when (new.path like 'payruns/%' or new.path like 'paycheck/%')
  execute function private.guard_pay_docs();
