import { pool } from '../config/db.js'

function isPositiveInteger(value) {
  const number = Number(value)
  return Number.isSafeInteger(number) && number > 0
}

function respondError(response, status, error) {
  response.status(status).json({ error })
}

export async function cancelPurchase(request, response, next) {
  const purchaseId = Number(request.params.id)
  if (!isPositiveInteger(purchaseId)) {
    return respondError(response, 400, 'El identificador de compra no es válido.')
  }

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const roleId = Number(request.user?.id_rol)
    if (!isPositiveInteger(roleId)) {
      await client.query('ROLLBACK')
      return respondError(response, 403, 'No tiene permiso para anular compras.')
    }

    const permissionResult = await client.query(
      `SELECT 1
       FROM public.roles_x_permisos rxp
       JOIN public.permisos p ON p.id_permiso = rxp.id_permiso
       JOIN public.privilegios v ON v.id_privilegio = rxp.id_privilegio
       WHERE rxp.id_rol = $1
         AND p.nombre_permiso = 'Compras'
         AND v.nombre_privilegio = 'Anular'`,
      [roleId]
    )
    if (permissionResult.rowCount === 0) {
      await client.query('ROLLBACK')
      return respondError(response, 403, 'No tiene permiso para anular compras.')
    }

    const purchaseResult = await client.query(
      'SELECT id_compra, estado FROM public.compras WHERE id_compra = $1 FOR UPDATE',
      [purchaseId]
    )
    if (purchaseResult.rowCount === 0) {
      await client.query('ROLLBACK')
      return respondError(response, 404, 'No se encontró la compra seleccionada.')
    }
    if (!purchaseResult.rows[0].estado) {
      await client.query('ROLLBACK')
      return respondError(response, 409, 'La compra seleccionada ya se encuentra anulada.')
    }

    await client.query(
      `SELECT l.id_lote
       FROM public.lotes l
       JOIN public.detalle_compra dc ON dc.id_detalle_compra = l.id_detalle_compra
       WHERE dc.id_compra = $1
       ORDER BY l.id_lote
       FOR UPDATE OF l`,
      [purchaseId]
    )

    const movementsResult = await client.query(
      `SELECT
         EXISTS (
           SELECT 1
           FROM public.detalle_venta dv
           JOIN public.lotes l ON l.id_lote = dv.id_lote
           JOIN public.detalle_compra dc ON dc.id_detalle_compra = l.id_detalle_compra
           WHERE dc.id_compra = $1
         )
         OR EXISTS (
           SELECT 1
           FROM public.produccion pr
           JOIN public.lotes l ON l.id_lote = pr.id_lote_origen
           JOIN public.detalle_compra dc ON dc.id_detalle_compra = l.id_detalle_compra
           WHERE dc.id_compra = $1
         ) AS has_movements`,
      [purchaseId]
    )
    if (movementsResult.rows[0]?.has_movements) {
      await client.query('ROLLBACK')
      return respondError(
        response,
        409,
        'No es posible anular la compra porque parte del inventario ingresado ya fue consumido o vendido.'
      )
    }

    const lotsResult = await client.query(
      `UPDATE public.lotes l
       SET estado = FALSE, cantidad_disponible = 0
       FROM public.detalle_compra dc
       WHERE dc.id_detalle_compra = l.id_detalle_compra
         AND dc.id_compra = $1
       RETURNING l.id_lote`,
      [purchaseId]
    )
    const cancelledPurchase = await client.query(
      `UPDATE public.compras
       SET estado = FALSE
       WHERE id_compra = $1 AND estado = TRUE
       RETURNING id_compra, estado`,
      [purchaseId]
    )
    if (cancelledPurchase.rowCount === 0) {
      await client.query('ROLLBACK')
      return respondError(response, 409, 'La compra ya no está activa y no se puede anular.')
    }

    await client.query('COMMIT')
    response.status(200).json({
      data: {
        compra: cancelledPurchase.rows[0],
        lotes_anulados: lotsResult.rowCount,
      },
    })
  } catch (error) {
    await client.query('ROLLBACK')
    next(error)
  } finally {
    client.release()
  }
}
