-- Fotos y PDF de soma: espacio privado. Cada archivo va en la carpeta de su cuenta y solo ella lo ve, lo sube o lo borra. No se puede reemplazar uno existente.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('soma-archivos', 'soma-archivos', false, 16000000, array['image/jpeg', 'application/pdf']);
create policy soma_archivos_ver on storage.objects for select to authenticated
  using (bucket_id = 'soma-archivos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy soma_archivos_crear on storage.objects for insert to authenticated
  with check (bucket_id = 'soma-archivos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy soma_archivos_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'soma-archivos' and (storage.foldername(name))[1] = (select auth.uid())::text);
