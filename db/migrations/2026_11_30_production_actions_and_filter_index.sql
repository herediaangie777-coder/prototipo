BEGIN;

INSERT INTO public.roles_x_permisos (id_rol, id_permiso, id_privilegio)
SELECT r.id_rol, p.id_permiso, v.id_privilegio
FROM public.roles r
JOIN public.permisos p ON p.nombre_permiso = 'Producción'
JOIN public.privilegios v ON v.nombre_privilegio = 'Anular'
WHERE r.nombre_rol = 'Operario'
ON CONFLICT (id_rol, id_permiso, id_privilegio) DO NOTHING;

CREATE INDEX IF NOT EXISTS ix_produccion_usuario
  ON public.produccion (id_usuario);

COMMIT;
