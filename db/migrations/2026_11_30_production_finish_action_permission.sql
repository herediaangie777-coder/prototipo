BEGIN;

INSERT INTO public.privilegios (nombre_privilegio)
VALUES ('Congelar')
ON CONFLICT (nombre_privilegio) DO NOTHING;

INSERT INTO public.permisos_privilegios (id_permiso, id_privilegio)
SELECT p.id_permiso, v.id_privilegio
FROM public.permisos p
JOIN public.privilegios v ON v.nombre_privilegio = 'Congelar'
WHERE p.nombre_permiso = 'Producción'
ON CONFLICT (id_permiso, id_privilegio) DO NOTHING;

INSERT INTO public.roles_x_permisos (id_rol, id_permiso, id_privilegio)
SELECT r.id_rol, p.id_permiso, v.id_privilegio
FROM public.roles r
JOIN public.permisos p ON p.nombre_permiso = 'Producción'
JOIN public.privilegios v ON v.nombre_privilegio = 'Congelar'
WHERE r.nombre_rol IN ('Administrador', 'Super Administrador', 'Operario')
ON CONFLICT (id_rol, id_permiso, id_privilegio) DO NOTHING;

COMMIT;
