BEGIN;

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

COMMIT;
