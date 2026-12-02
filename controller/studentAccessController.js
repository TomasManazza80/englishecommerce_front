const { Order, user } = require('../models/index');
const productService = require('../services/productService');

const studentAccessController = {
  // 1. Obtener listado de estudiantes (intentos de pago y pagos confirmados)
  async getStudentsList(req, res) {
    try {
      const orders = await Order.findAll({
        order: [['createdAt', 'DESC']]
      });

      const formatted = orders.map(o => ({
        id: o.id,
        verificationCode: o.verificationCode || `BLOOM-${o.id}`,
        name: o.name || 'Sin nombre',
        userEmail: o.userEmail || 'Sin email',
        cellphone: o.cellphone || 'N/A',
        items: o.items || [],
        total: o.total,
        status: o.status, // 'pending' o 'paid'
        accessGranted: o.accessGranted || false,
        accessGrantedAt: o.accessGrantedAt,
        createdAt: o.createdAt
      }));

      return res.status(200).json(formatted);
    } catch (error) {
      console.error('ERROR_GET_STUDENTS_LIST:', error);
      return res.status(500).json({ error: 'Error al obtener listado de estudiantes', details: error.message });
    }
  },

  // 2. Dar permiso o revocar acceso al curso para un estudiante
  async toggleAccess(req, res) {
    const { id } = req.params;
    const { accessGranted } = req.body;

    try {
      const order = await Order.findByPk(id);
      if (!order) {
        return res.status(404).json({ error: 'Orden no encontrada' });
      }

      if (!order.verificationCode) {
        order.verificationCode = `BLOOM-${100000 + order.id}`;
      }

      const newAccess = typeof accessGranted === 'boolean' ? accessGranted : !order.accessGranted;
      order.accessGranted = newAccess;
      order.accessGrantedAt = newAccess ? new Date() : null;
      await order.save();

      // Sincronizar infoproductos en el modelo User si existe email
      if (order.userEmail) {
        const customerUser = await user.findOne({ where: { email: order.userEmail } });
        if (customerUser) {
          if (newAccess) {
            // Dar acceso a los infoproductos de la orden
            let purchased = customerUser.infoproductosComprados || [];
            if (typeof purchased === 'string') {
              try { purchased = JSON.parse(purchased); } catch (e) { purchased = []; }
            }

            const itemsToProcess = Array.isArray(order.items) ? order.items : [];
            let updated = false;

            for (const item of itemsToProcess) {
              const rawId = item.id || item.productId;
              if (rawId) {
                const productId = rawId.toString().split('-')[0];
                const productObj = await productService.getProductById(productId).catch(() => null);
                if (productObj && productObj.esInfoproducto) {
                  const already = purchased.find(p => p.id === productObj.id);
                  if (!already) {
                    purchased.push({
                      id: productObj.id,
                      nombre: productObj.nombre,
                      categoria: productObj.categoria,
                      subcategoria: productObj.subcategoria || '',
                      audience: productObj.audience || 'estudiantes',
                      descripcion: productObj.descripcion,
                      imagenes: productObj.imagenes,
                      archivos: productObj.archivosInfoproducto,
                      speakingActivities: productObj.speakingActivities || [],
                      fechaHabilitacion: new Date().toISOString(),
                      accesoHabilitado: true,
                      verificationCode: order.verificationCode
                    });
                    updated = true;
                  }
                }
              }
            }

            if (updated) {
              customerUser.setDataValue('infoproductosComprados', purchased);
              customerUser.changed('infoproductosComprados', true);
              await customerUser.save();
            }
          } else {
            // Revocar acceso
            customerUser.setDataValue('infoproductosComprados', []);
            customerUser.changed('infoproductosComprados', true);
            await customerUser.save();
          }
        }
      }

      console.log(`[STUDENT_ACCESS] Orden #${order.id} (${order.userEmail}) -> Acceso: ${newAccess ? 'HABILITADO' : 'REVOCADO'}`);

      return res.status(200).json({
        success: true,
        order: {
          id: order.id,
          verificationCode: order.verificationCode,
          accessGranted: order.accessGranted,
          accessGrantedAt: order.accessGrantedAt,
          status: order.status
        }
      });
    } catch (error) {
      console.error('ERROR_TOGGLE_ACCESS:', error);
      return res.status(500).json({ error: 'Error al cambiar permiso de acceso', details: error.message });
    }
  },

  // 3. Consultar estado de acceso del estudiante por email
  async checkStudentStatus(req, res) {
    const { email } = req.params;
    try {
      const orders = await Order.findAll({
        where: { userEmail: email },
        order: [['createdAt', 'DESC']]
      });

      const hasAccess = orders.some(o => o.accessGranted === true);
      const latestOrder = orders.length > 0 ? orders[0] : null;

      return res.status(200).json({
        hasAccess,
        ordersCount: orders.length,
        latestOrder: latestOrder ? {
          id: latestOrder.id,
          verificationCode: latestOrder.verificationCode || `BLOOM-${latestOrder.id}`,
          status: latestOrder.status,
          accessGranted: latestOrder.accessGranted || false,
          total: latestOrder.total,
          items: latestOrder.items,
          createdAt: latestOrder.createdAt
        } : null
      });
    } catch (error) {
      console.error('ERROR_CHECK_STUDENT_STATUS:', error);
      return res.status(500).json({ error: 'Error al verificar estado del alumno', details: error.message });
    }
  },

  // 4. Eliminar una petición / orden del listado de permisos
  async deleteOrder(req, res) {
    const { id } = req.params;
    try {
      const order = await Order.findByPk(id);
      if (!order) {
        return res.status(404).json({ error: 'Petición no encontrada' });
      }

      if (order.accessGranted && order.userEmail && order.verificationCode) {
        const customerUser = await user.findOne({ where: { email: order.userEmail } });
        if (customerUser) {
          let purchased = customerUser.infoproductosComprados || [];
          if (typeof purchased === 'string') {
            try { purchased = JSON.parse(purchased); } catch { purchased = []; }
          }
          if (Array.isArray(purchased)) {
            const filtered = purchased.filter(
              (p) => p.verificationCode !== order.verificationCode
            );
            if (filtered.length !== purchased.length) {
              customerUser.setDataValue('infoproductosComprados', filtered);
              customerUser.changed('infoproductosComprados', true);
              await customerUser.save();
            }
          }
        }
      }

      await order.destroy();
      console.log(`[STUDENT_ACCESS] Petición #${id} (${order.userEmail}) eliminada por admin.`);
      return res.status(200).json({ success: true, deletedId: Number(id) });
    } catch (error) {
      console.error('ERROR_DELETE_STUDENT_ORDER:', error);
      return res.status(500).json({ error: 'Error al eliminar la petición', details: error.message });
    }
  }
};

module.exports = studentAccessController;
