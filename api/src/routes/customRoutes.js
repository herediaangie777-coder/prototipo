import { Router } from 'express'
import {
  getRolePermisos,
  putRolePermisos,
  deleteRole,
  login,
  getVStockProducto,
  getVLotes,
  getProductLots,
} from '../controllers/customController.js'
import {
  cancelProduction,
  createProduction,
  deleteProduction,
  freezeProduction,
  updateProduction,
} from '../controllers/productionController.js'
import { cancelSale, createSale, updateSale } from '../controllers/salesController.js'
import { cancelPurchase } from '../controllers/purchaseController.js'
import { requireAuth } from '../middleware/authMiddleware.js'

export const customRouter = Router()

customRouter.post('/auth/login', login)

customRouter.use(requireAuth)

customRouter.get('/roles/:id/permisos', getRolePermisos)
customRouter.put('/roles/:id/permisos', putRolePermisos)
customRouter.delete('/roles/:id', deleteRole)

customRouter.get('/productos/:id/lotes', getProductLots)
customRouter.post('/ventas', createSale)
customRouter.put('/ventas/:id', updateSale)
customRouter.post('/ventas/:id/anular', cancelSale)
customRouter.post('/compras/:id/anular', cancelPurchase)
customRouter.post('/produccion', createProduction)
customRouter.put('/produccion/:id', updateProduction)
customRouter.delete('/produccion/:id', deleteProduction)
customRouter.post('/produccion/:id/congelar', freezeProduction)
customRouter.post('/produccion/:id/anular', cancelProduction)

customRouter.get('/v_stock_producto', getVStockProducto)
customRouter.get('/v_lotes', getVLotes)