-- Cierra el acceso a los archivos de soma sin borrar ninguno. Supabase no deja borrar el espacio por SQL:
-- para retirarlo, vaciar y eliminar `soma-archivos` desde Storage en el panel.
drop policy if exists soma_archivos_ver on storage.objects;
drop policy if exists soma_archivos_crear on storage.objects;
drop policy if exists soma_archivos_borrar on storage.objects;
