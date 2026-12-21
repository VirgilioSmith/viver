-- Retirada definitiva de la integración externa. No altera las tablas financieras.
-- El SQL histórico para una reversión excepcional se conserva en Git (f41f641c6bfb9029a34956b925911d1f94b510ef).
drop function if exists public.viver_widget_read(text);
drop function if exists public.viver_widget_revoke();
drop function if exists public.viver_widget_status();
drop function if exists public.viver_widget_publish(jsonb,bigint);
drop function if exists public.viver_widget_pair(text,jsonb,bigint);
drop table if exists viver_widgets.connections;
drop schema if exists viver_widgets;
