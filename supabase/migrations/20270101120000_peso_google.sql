-- soma: llave de solo lectura del peso en Google Health. Una fila por persona, cifrada; solo la usa la función google-peso.
-- Sin políticas a propósito: ni la app ni la propia cuenta pueden leerla.
create table public.soma_google (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  llave        text check (length(llave) <= 4000),
  estado       text check (length(estado) <= 80),
  estado_vence timestamptz
);
alter table public.soma_google enable row level security;
revoke all on table public.soma_google from public, anon, authenticated;
grant select, insert, update, delete on table public.soma_google to service_role;
