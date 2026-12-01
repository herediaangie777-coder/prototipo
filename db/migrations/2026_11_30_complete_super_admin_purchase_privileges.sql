BEGIN;

INSERT INTO public.privilegios (nombre_privilegio)
VALUES
  ('Consultar'),
  ('Filtrar'),
  ('Registrar'),
  ('Ver detalle'),
  ('Editar'),
  ('Anular'),
  ('Eliminar'),
  ('Asociar lote')
ON CONFLICT (nombre_privilegio) DO NOTHING;

INSERT INTO public.permisos_privilegios (id_permiso, id_privilegio)
SELECT p.id_permiso, v.id_privilegio
FROM public.permisos p
CROSS JOIN public.privilegios v
WHERE p.nombre_permiso = 'Compras'
  AND v.nombre_privilegio IN (
    'Consultar', 'Filtrar', 'Registrar', 'Ver detalle',
    'Editar', 'Anular', 'Eliminar', 'Asociar lote'
  )
ON CONFLICT (id_permiso, id_privilegio) DO NOTHING;

DELETE FROM public.roles_x_permisos rxp
USING public.permisos p, public.privilegios v
WHERE rxp.id_permiso = p.id_permiso
  AND rxp.id_privilegio = v.id_privilegio
  AND p.nombre_permiso = 'Compras'
  AND v.nombre_privilegio = 'Exportar';

DELETE FROM public.permisos_privilegios pp
USING public.permisos p, public.privilegios v
WHERE pp.id_permiso = p.id_permiso
  AND pp.id_privilegio = v.id_privilegio
  AND p.nombre_permiso = 'Compras'
  AND v.nombre_privilegio = 'Exportar';

INSERT INTO public.permisos_privilegios (id_permiso, id_privilegio)
SELECT p.id_permiso, v.id_privilegio
FROM public.permisos p
CROSS JOIN public.privilegios v
WHERE p.nombre_permiso IN (
    'Roles y permisos', 'Usuarios', 'Categorías', 'Productos',
    'Proveedores', 'Compras', 'Producción', 'Clientes', 'Ventas'
  )
  AND v.nombre_privilegio IN ('Editar', 'Actualizar')
ON CONFLICT (id_permiso, id_privilegio) DO NOTHING;

INSERT INTO public.roles_x_permisos (id_rol, id_permiso, id_privilegio)
SELECT r.id_rol, pp.id_permiso, pp.id_privilegio
FROM public.roles r
CROSS JOIN public.permisos_privilegios pp
WHERE lower(btrim(r.nombre_rol)) = 'super administrador'
ON CONFLICT (id_rol, id_permiso, id_privilegio) DO NOTHING;

COMMIT;
