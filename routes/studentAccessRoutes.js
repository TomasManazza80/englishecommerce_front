const express = require('express');
const studentAccessController = require('../controller/studentAccessController.js');
const { requireAdmin } = require('../controller/diagnosticController.js');

const router = express.Router();

// Listado de estudiantes para el admin
router.get('/', studentAccessController.getStudentsList);

// Dar permiso / revocar acceso al curso
router.post('/:id/toggle', studentAccessController.toggleAccess);

// Eliminar una petición de acceso / orden
router.delete('/:id', requireAdmin, studentAccessController.deleteOrder);

// Consultar estado de acceso del alumno por email
router.get('/status/:email', studentAccessController.checkStudentStatus);

module.exports = router;

