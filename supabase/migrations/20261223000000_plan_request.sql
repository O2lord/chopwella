-- Meal plans confirmed from Claude carry a request ID, so a double tap makes one plan.
alter table public.meal_plans add column request_id uuid unique;

-- Wraps create_meal_plan() without changing it. Raising an error undoes the whole plan.
create function public.create_meal_plan_once(
  p_request uuid, p_expected_total int, p_name text, p_user uuid, p_meals jsonb,
  p_lat double precision, p_lng double precision, p_landmark text)
returns bigint
language plpgsql security definer set search_path = ''
as $$
declare v_id bigint; v_total int;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_request::text, 0));
  select id into v_id from public.meal_plans where request_id = p_request and user_id = p_user;
  if found then return v_id; end if;
  v_id := public.create_meal_plan(p_user, p_meals, p_lat, p_lng, p_landmark);
  update public.meal_plans set request_id = p_request, name = p_name where id = v_id returning total into v_total;
  if v_total <> p_expected_total then
    raise exception 'The price has changed. Ask for a new preview.';
  end if;
  return v_id;
end;
$$;
revoke execute on function public.create_meal_plan_once(uuid, int, text, uuid, jsonb, double precision, double precision, text) from public, anon, authenticated;
grant execute on function public.create_meal_plan_once(uuid, int, text, uuid, jsonb, double precision, double precision, text) to service_role;
