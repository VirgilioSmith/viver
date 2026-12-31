-- Deshace la tabla de soma. OJO: elimina la copia en la nube de los registros de salud (los del dispositivo quedan).
drop table if exists public.soma_registros;
drop function if exists public.soma_marcar_cambio();
