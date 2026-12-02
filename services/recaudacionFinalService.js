import RecaudacionFinal from '../models/recaudacionFinal/recaudacionFinal.js'; 

const recaudacionFinalService = {

    /**
     * Crea un nuevo registro de RecaudacionFinal.
     * @param {Object} data - Datos para la nueva recaudación.
     */
    async createRecaudacion(data) {
        console.log("Creando nuevo registro de recaudación final...");
        try {
            const nuevaRecaudacion = await RecaudacionFinal.create(data);
            return nuevaRecaudacion;
        } catch (error) {
            console.error('Error al crear la recaudación:', error);
            throw error;
        }
    },

    /**
     * Obtiene una recaudación por su ID.
     * @param {number} id - ID del registro.
     */
    async getRecaudacionById(id) {
        try {
            const recaudacion = await RecaudacionFinal.findByPk(id);
            if (!recaudacion) {
                throw new Error('Registro de recaudación no encontrado');
            }
            return recaudacion;
        } catch (error) {
            console.error(`Error al obtener recaudación con ID ${id}:`, error);
            throw error;
        }
    },

    /**
     * Actualiza un registro existente de RecaudacionFinal.
     * @param {number} id - ID del registro a editar.
     * @param {Object} updates - Objeto con los campos a actualizar.
     */
    async updateRecaudacion(id, updates) {
        try {
            const recaudacion = await RecaudacionFinal.findByPk(id);
            
            if (!recaudacion) {
                throw new Error('Registro de recaudación no encontrado');
            }

            await recaudacion.update(updates);
            
            return recaudacion;

        } catch (error) {
            console.error(`Error al actualizar recaudación con ID ${id}:`, error);
            throw error;
        }
    },

    /**
     * Elimina (soft delete) un registro de RecaudacionFinal.
     * @param {number} id - ID del registro a eliminar.
     */
    async deleteRecaudacion(id) {
        try {
            const recaudacion = await RecaudacionFinal.findByPk(id);

            if (!recaudacion) {
                throw new Error('Registro de recaudación no encontrado');
            }

            await recaudacion.destroy();
            
            return { message: 'Registro eliminado exitosamente' };

        } catch (error) {
            console.error(`Error al eliminar recaudación con ID ${id}:`, error);
            throw error;
        }
    },
    
    /**
     * Obtiene todos los registros.
     */
    async getAllRecaudaciones() {
        try {
            const recaudaciones = await RecaudacionFinal.findAll({
                order: [['createdAt', 'DESC']]
            });
            return recaudaciones;
        } catch (error) {
            console.error('Error al obtener todas las recaudaciones:', error);
            throw error;
        }
    },

    /**
     * Ejecuta el cierre de caja manual o con payload enviado desde el frontend.
     * Guarda la recaudación en RecaudacionFinal y marca las órdenes en Dispatch como cerradas (cierreCaja: true).
     */
    async ejecutarCierreDiarioManual(data) {
        const { payload, orderIds = [], ventasLocalIds = [], egresosIds = [], doResetBalance = false } = data;
        
        console.log("📥 [ejecutarCierreDiarioManual] Guardando recaudación final y archivando...");
        
        // 1. Guardar RecaudacionFinal
        const nuevaRecaudacion = await RecaudacionFinal.create(payload);

        // 2. Archivar órdenes en Dispatch (cierreCaja: true)
        if (Array.isArray(orderIds) && orderIds.length > 0) {
            const { Dispatch } = await import('../models/index.js');
            for (const orderId of orderIds) {
                try {
                    const order = await Dispatch.findByPk(orderId);
                    if (order) {
                        let meta = order.metadata_ecommerce || {};
                        if (typeof meta === 'string') {
                            try { meta = JSON.parse(meta); } catch (e) { meta = {}; }
                        }
                        const newMeta = {
                            ...meta,
                            cierreCaja: true,
                            fechaCierre: new Date().toISOString()
                        };
                        await order.update({ metadata_ecommerce: newMeta });
                    }
                } catch (orderErr) {
                    console.warn(`[CIERRE_MANUAL] Error al archivar orden ${orderId}:`, orderErr.message);
                }
            }
        }

        // 3. Eliminar pagos locales cerrados si corresponde
        if (Array.isArray(ventasLocalIds) && ventasLocalIds.length > 0) {
            try {
                const { PagoProducto } = await import('../models/index.js');
                if (PagoProducto) {
                    await PagoProducto.destroy({ where: { id: ventasLocalIds } });
                }
            } catch (pagoErr) {
                console.warn("[CIERRE_MANUAL] Error al limpiar pagos locales:", pagoErr.message);
            }
        }

        // 4. Eliminar egresos cerrados si corresponde
        if (Array.isArray(egresosIds) && egresosIds.length > 0) {
            try {
                const { egresos } = await import('../models/index.js');
                if (egresos) {
                    await egresos.destroy({ where: { id: egresosIds } });
                }
            } catch (egressErr) {
                console.warn("[CIERRE_MANUAL] Error al limpiar egresos:", egressErr.message);
            }
        }

        // 5. Resetear balance mensual si fue solicitado
        if (doResetBalance) {
            try {
                const { balanceMensual } = await import('../models/index.js');
                if (balanceMensual) {
                    await balanceMensual.destroy({ where: {}, truncate: true });
                }
            } catch (balErr) {
                console.warn("[CIERRE_MANUAL] Error al resetear balance:", balErr.message);
            }
        }

        console.log(`✅ [ejecutarCierreDiarioManual] Cierre finalizado con éxito. Recaudacion ID: ${nuevaRecaudacion.id}`);
        return nuevaRecaudacion;
    },

    /**
     * Ejecuta el cierre de caja automático diario a las 23:00 hs (11 de la noche).
     * Recopila todas las operaciones no cerradas, crea la recaudación final y marca las órdenes en cero.
     */
    async ejecutarCierreDiarioAutomatico() {
        console.log("⏰ [ejecutarCierreDiarioAutomatico] Iniciando proceso de cierre a las 23:00 hs...");
        try {
            const { Dispatch, Op } = await import('../models/index.js');
            
            // Buscar todas las órdenes activas
            const ordenes = await Dispatch.findAll({
                where: {
                    dispatchStatus: { [Op.ne]: 'RECIBIDO' }
                },
                order: [['createdAt', 'DESC']]
            });

            // Filtrar las que no han sido cerradas
            const ordenesSinCerrar = ordenes.filter(order => {
                let meta = order.metadata_ecommerce;
                if (typeof meta === 'string') {
                    try { meta = JSON.parse(meta); } catch (e) { meta = {}; }
                }
                return !meta?.cierreCaja;
            });

            if (ordenesSinCerrar.length === 0) {
                console.log("ℹ️ [ejecutarCierreDiarioAutomatico] No hay órdenes pendientes de cierre a las 23:00 hs. Caja ya en cero.");
                return { message: "No hay movimientos pendientes. Caja en cero.", cerradas: 0, total: 0 };
            }

            const productosVendidos = [];
            let totalFinal = 0;

            for (const order of ordenesSinCerrar) {
                let items = order.items || [];
                if (typeof items === 'string') {
                    try { items = JSON.parse(items); } catch (e) { items = []; }
                }
                if (!Array.isArray(items)) items = [];

                items.forEach(item => {
                    const precio = parseFloat(item.unit_price || item.precio || 0);
                    const cantidad = parseInt(item.quantity || item.cantidad || 1);
                    const montoTotal = precio * cantidad;
                    totalFinal += montoTotal;

                    productosVendidos.push({
                        nombreProducto: item.title || item.nombre || 'Producto Ecommerce',
                        cantidadComprada: cantidad,
                        monto: Number(montoTotal.toFixed(2)),
                        idPago: order.id,
                        fecha: order.createdAt,
                        canal: 'ECOMMERCE',
                        cliente: order.name || 'Cliente Web',
                        medioPago: 'MercadoPago',
                        hora: new Date(order.createdAt).toLocaleTimeString('es-AR', {
                            hour: '2-digit',
                            minute: '2-digit',
                            timeZone: 'America/Argentina/Buenos_Aires'
                        }),
                        precioCompra: parseFloat(item.cost_price || item.precioCompra || 0),
                        marca: item.marca || 'GENERICO',
                        categoria: item.categoria || 'ECOMMERCE',
                        proveedor: item.proveedor || 'N/A'
                    });
                });
            }

            // Construir payload
            const now = new Date();
            const payload = {
                mes: now.toLocaleString('es-AR', { month: 'long', year: 'numeric', timeZone: 'America/Argentina/Buenos_Aires' }).toUpperCase(),
                op2: `Fecha: ${now.toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' })}`,
                productosVendidos,
                totalFinal: Number(totalFinal.toFixed(2)),
                montoFinalEcommerce: Number(totalFinal.toFixed(2)),
                montoFinalLocal: 0,
                detalles_billetes: { 20000: 0, 10000: 0, 5000: 0, 2000: 0, 1000: 0, 500: 0, 200: 0, 100: 0 },
                detalles_vuelto: { 20000: 0, 10000: 0, 5000: 0, 2000: 0, 1000: 0, 500: 0, 200: 0, 100: 0 },
                resumen_cierre: {
                    Balance_Neto_Rango: totalFinal,
                    Ventas_Registradas_Hoy: totalFinal,
                    Extracciones_en_Rango: 0,
                    Operaciones_en_Rango: ordenesSinCerrar.length,
                    metodosPago: {
                        mercadopago: totalFinal,
                        efectivo: 0,
                        debito: 0,
                        transferencia: 0,
                        credito_1: 0,
                        credito_2: 0,
                        credito_3: 0,
                        credito_4: 0,
                        credito_5: 0,
                        credito_6: 0,
                        mixto: 0
                    }
                },
                op1: 'Cierre automático programado (23:00 hs)'
            };

            // Crear registro en RecaudacionFinal
            const nuevaRecaudacion = await RecaudacionFinal.create(payload);

            // Marcar órdenes como cerradas
            for (const order of ordenesSinCerrar) {
                let meta = order.metadata_ecommerce || {};
                if (typeof meta === 'string') {
                    try { meta = JSON.parse(meta); } catch (e) { meta = {}; }
                }
                const newMeta = {
                    ...meta,
                    cierreCaja: true,
                    fechaCierre: now.toISOString()
                };
                await order.update({ metadata_ecommerce: newMeta });
            }

            console.log(`✅ [ejecutarCierreDiarioAutomatico] Cierre de 23:00 hs finalizado. ${ordenesSinCerrar.length} órdenes archivadas por un total de $${totalFinal}.`);
            return {
                success: true,
                cerradas: ordenesSinCerrar.length,
                total: totalFinal,
                recaudacionId: nuevaRecaudacion.id
            };

        } catch (error) {
            console.error("❌ [ejecutarCierreDiarioAutomatico] Error en cierre automático:", error);
            throw error;
        }
    }
};

export default recaudacionFinalService;