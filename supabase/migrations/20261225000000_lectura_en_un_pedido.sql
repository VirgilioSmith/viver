-- Entrar más rápido: la app lee todo en un solo pedido. Solo lectura; respeta RLS (security invoker).
create or replace function public.finance_read_all()
returns json
language sql
stable
security invoker
set search_path = ''
as $$
  select json_build_object(
    'revision', (select r.revision from public.finance_revision r where r.user_id = (select auth.uid())),
    'items', coalesce((select json_agg(json_build_array(i.collection, i.record_id, i.position) order by i.collection, i.record_id)
                       from public.finance_items i where i.user_id = (select auth.uid())), '[]'::json),
    'values', coalesce((select json_agg(json_build_array(v.collection, v.record_id, v.path, v.kind, v.text_value, v.number_value, v.boolean_value)
                                        order by v.collection, v.record_id, v.path)
                        from public.finance_values v where v.user_id = (select auth.uid())), '[]'::json))
$$;
revoke all on function public.finance_read_all() from public, anon;
grant execute on function public.finance_read_all() to authenticated;
