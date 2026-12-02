import express from 'express';
import subcategoryController from '../controller/subcategoryController.js';

const router = express.Router();

router.post('/', subcategoryController.create);
router.get('/', subcategoryController.getAll);
router.delete('/:id', subcategoryController.delete);

export default router;
