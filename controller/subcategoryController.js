import subcategoryService from '../services/subcategoryService.js';

const subcategoryController = {
    async create(req, res) {
        try {
            const { subcategory, created } = await subcategoryService.createSubcategory(req.body);
            if (!created) {
                return res.status(409).json({ message: 'La subcategoría ya existe.', subcategory });
            }
            res.status(201).json(subcategory);
        } catch (error) {
            res.status(500).json({ message: 'Error al crear la subcategoría', error: error.message });
        }
    },

    async getAll(req, res) {
        try {
            const { categoryId } = req.query;
            const subcategories = await subcategoryService.getAllSubcategories(categoryId);
            res.status(200).json(subcategories);
        } catch (error) {
            res.status(500).json({ message: 'Error al obtener las subcategorías', error: error.message });
        }
    },

    async delete(req, res) {
        try {
            const { id } = req.params;
            await subcategoryService.deleteSubcategory(id);
            res.status(200).json({ message: 'Subcategoría eliminada con éxito.' });
        } catch (error) {
            res.status(500).json({ message: error.message || 'Error al eliminar la subcategoría' });
        }
    },
};

export default subcategoryController;
