-- soma (app de salud) guarda sus registros en esta misma base, con la misma cuenta. No toca ninguna tabla financiera.
-- Una fila por registro. Nada se borra de verdad: borrar es marcar `borrado`, así los demás dispositivos se enteran.
create table public.soma_registros (
  user_id  uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tipo     text not null check (tipo in ('movements', 'events', 'goals', 'checkups', 'weights', 'give', 'ajustes')),
  id       text not null check (length(id) between 1 and 80),
  datos    jsonb not null check (jsonb_typeof(datos) = 'object' and octet_length(datos::text) <= 40000),
  borrado  boolean not null default false,
  cambiado timestamptz not null default now(),
  primary key (user_id, tipo, id)
);
alter table public.soma_registros enable row level security;

create function public.soma_marcar_cambio() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.cambiado := now();
  return new;
end $$;
revoke all on function public.soma_marcar_cambio() from public, anon, authenticated;
create trigger soma_marcar_cambio before insert or update on public.soma_registros
  for each row execute function public.soma_marcar_cambio();

create policy soma_ver_propio on public.soma_registros for select to authenticated
  using ((select auth.uid()) = user_id);
create policy soma_crear_propio on public.soma_registros for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy soma_cambiar_propio on public.soma_registros for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on table public.soma_registros from public, anon, authenticated;
grant select, insert, update on table public.soma_registros to authenticated;
