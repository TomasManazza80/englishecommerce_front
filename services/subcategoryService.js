import { Subcategory, Category } from "../models/index.js";

const subcategoryService = {
    async getAllSubcategories(categoryId) {
        try {
            const whereClause = categoryId ? { categoryId } : {};
            return await Subcategory.findAll({
                where: whereClause,
                order: [['subcategoryName', 'ASC']],
                include: [{ model: Category, attributes: ['categoryName'] }]
            });
        } catch (error) {
            console.error('Error al obtener las subcategorías:', error);
            throw error;
        }
    },

    async createSubcategory(data) {
        try {
            const { nombre, categoryId } = data;
            if (!nombre || nombre.trim() === '') {
                throw new Error('El nombre de la subcategoría es requerido.');
            }
            if (!categoryId) {
                throw new Error('El ID de la categoría padre es requerido.');
            }
            const [subcategory, created] = await Subcategory.findOrCreate({
                where: { subcategoryName: nombre.trim().toUpperCase(), categoryId },
                defaults: { subcategoryName: nombre.trim().toUpperCase(), categoryId }
            });
            return { subcategory, created };
        } catch (error) {
            console.error('Error al crear la subcategoría:', error);
            throw error;
        }
    },

    async deleteSubcategory(id) {
        try {
            const subcategory = await Subcategory.findByPk(id);
            if (!subcategory) {
                throw new Error('La subcategoría no existe o ya fue eliminada.');
            }
            await subcategory.destroy();
            return true;
        } catch (error) {
            console.error('Error al eliminar la subcategoría:', error);
            throw error;
        }
    },
};

export default subcategoryService;
