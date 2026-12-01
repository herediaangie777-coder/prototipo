BEGIN;

INSERT INTO public.permisos_privilegios (id_permiso, id_privilegio)
SELECT p.id_permiso, v.id_privilegio
FROM public.permisos p
JOIN public.privilegios v ON v.nombre_privilegio = 'Editar'
WHERE p.nombre_permiso = 'Ventas'
ON CONFLICT (id_permiso, id_privilegio) DO NOTHING;

INSERT INTO public.roles_x_permisos (id_rol, id_permiso, id_privilegio)
SELECT r.id_rol, p.id_permiso, v.id_privilegio
FROM public.roles r
JOIN public.permisos p ON p.nombre_permiso = 'Ventas'
JOIN public.privilegios v ON v.nombre_privilegio = 'Editar'
WHERE r.nombre_rol IN ('Administrador', 'Super Administrador', 'Vendedor')
ON CONFLICT (id_rol, id_permiso, id_privilegio) DO NOTHING;

COMMIT;
