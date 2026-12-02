import { Router } from 'express';
import recaudacionFinalController from '../controller/recaudacionFinalController.js';

const router = Router();

// --- Recaudacion Final Routes ---

// POST /recaudacionFinal
router.post('/', recaudacionFinalController.createRecaudacion);

// POST /recaudacionFinal/cierre-diario
router.post('/cierre-diario', recaudacionFinalController.ejecutarCierreDiario);

// GET /recaudacionFinal
router.get('/', recaudacionFinalController.getAllRecaudaciones);

// GET /api/recaudacion/:id
router.get('/:id', recaudacionFinalController.getRecaudacionById);

// PUT /api/recaudacion/:id (Edit)
router.put('/:id', recaudacionFinalController.updateRecaudacion);

// DELETE /api/recaudacion/:id (Delete/Soft Delete)
router.delete('/:id', recaudacionFinalController.deleteRecaudacion);

export default router;