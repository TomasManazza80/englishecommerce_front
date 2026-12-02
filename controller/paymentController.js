const dotenv = require('dotenv');
dotenv.config();
const { Order, PagoProducto, GlobalConfig, Client, user } = require('../models/index');
const productService = require('../services/productService');
const balanceMensualService = require('../services/balance/balanceMensualService');
const dispatchService = require('../services/ventasEcommerce/ventasEcommerceService');
const { preferenceClient, paymentClient, cleanAccessToken, isTestAccessToken, tokenSourceKey } = require('../config/mercadopago');

const sanitizeUrl = (raw) =>
  String(raw || '')
    .replace(/^["']|["']$/g, '')
    .trim()
    .replace(/\/+$/, '');

const isLocalUrl = (url) =>
  !url || url.includes('localhost') || url.includes('127.0.0.1');

const resolvePaymentUrls = (req) => {
  const reqOrigin = sanitizeUrl(req.headers?.origin || '');
  const envFront = sanitizeUrl(process.env.FRONT_URL) || sanitizeUrl(process.env.FONT_URL);
  const frontUrl =
    (envFront && (!isLocalUrl(envFront) || !reqOrigin || isLocalUrl(reqOrigin))
      ? envFront
      : reqOrigin) || 'http://localhost:5173';

  const reqHost = req.get?.('host') || '';
  const reqProto = req.headers?.['x-forwarded-proto']?.split(',')[0]?.trim() || req.protocol || 'https';
  const inferredBack = reqHost ? `${reqProto}://${reqHost}` : '';
  const envBack = sanitizeUrl(process.env.BACK_URL);
  const backUrl =
    (envBack && (!isLocalUrl(envBack) || isLocalUrl(inferredBack)) ? envBack : inferredBack) ||
    'http://localhost:3003';

  return {
    cleanFrontUrl: sanitizeUrl(frontUrl),
    cleanBackUrl: sanitizeUrl(backUrl),
  };
};

const PREDEFINED_COLORS = [
  { name: 'Negro', code: '#1C1C1E' },
  { name: 'Blanco', code: '#F5F5F7' },
  { name: 'Rojo', code: '#E11C2A' },
  { name: 'Azul', code: '#0071E3' },
  { name: 'Verde', code: '#505652' },
  { name: 'Gris', code: '#8E8E93' },
  { name: 'Dorado', code: '#F9E5C9' },
  { name: 'Plateado', code: '#E3E4E5' },
  { name: 'Violeta', code: '#E5DDEA' },
  { name: 'Grafito', code: '#424245' },
  { name: 'Sierra Azul', code: '#9BB5CE' },
  { name: 'Medianoche', code: '#192028' },
  { name: 'Estelar', code: '#FAF7F4' },
  { name: 'Titanio', code: '#BEBDB8' },
  { name: 'Deep Purple', code: '#594F63' }
];

const translateColor = (color) => {
  if (!color) return null;
  const found = PREDEFINED_COLORS.find(c => c.code.toLowerCase() === color.toLowerCase());
  return found ? found.name : color;
};

// Carga dinámica de WhatsApp Service
let whatsappService;
import('../services/QrService/QrService.js').then(module => {
  whatsappService = module;
}).catch(err => console.error("FALLO_CARGA_WHATSAPP:", err));

/**
 * 1. CREATE PAYMENT: GENERA LA PREFERENCIA DE MERCADO PAGO Y GUARDA LA ORDEN
 * Compatible con POST /api/checkout y POST /payment/create_payment
 */
const createPayment = async (req, res) => {
  const {
    items,
    shippingCost = 0,
    cellphone,
    name,
    address,
    city,
    province,
    postalCode,
    shippingOption,
    userEmail,
    password
  } = req.body;

  if (!items || items.length === 0) {
    return res.status(400).json({ error: 'DATOS_REQUERIDOS_FALTANTES: items es requerido' });
  }

  try {
    if (!cleanAccessToken) {
      return res.status(500).json({
        error: 'Pasarela no configurada en el servidor',
        details: 'Falta la variable de entorno MP_ACCESS_TOKEN en Render.'
      });
    }

    const { cleanFrontUrl, cleanBackUrl } = resolvePaymentUrls(req);

    // Validación obligatoria de usuario registrado (via JWT o email ya existente en BD)
    let targetUser = null;
    const authHeader = req.headers?.authorization || req.headers?.Authorization || '';
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

    if (bearerToken) {
      try {
        const { verifyToken } = require('../services/auth/auth');
        const decoded = await verifyToken(bearerToken);
        if (decoded?.userId && typeof user.findByPk === 'function') {
          targetUser = await user.findByPk(decoded.userId);
        }
        if (!targetUser && decoded?.email) {
          targetUser = await user.findOne({ where: { email: String(decoded.email).trim().toLowerCase() } });
        }
      } catch (tokenErr) {
        return res.status(401).json({
          error: 'Tu sesión expiró o no es válida. Inicia sesión nuevamente para pagar.',
          details: 'Inicia sesión con tu cuenta antes de continuar con Mercado Pago.',
          code: 'ACCOUNT_REQUIRED'
        });
      }
    }

    const requestedEmail = userEmail ? userEmail.trim().toLowerCase() : null;
    if (!targetUser && requestedEmail) {
      targetUser = await user.findOne({ where: { email: requestedEmail } });
    }

    if (!targetUser) {
      return res.status(401).json({
        error: 'Debes crear una cuenta e iniciar sesión antes de pagar.',
        details: 'Para asignar correctamente tus cursos a tu perfil, primero regístrate o inicia sesión.',
        code: 'ACCOUNT_REQUIRED'
      });
    }

    const cleanEmail = String(targetUser.email || requestedEmail || '').trim().toLowerCase();
    console.log(`[EXISTING_USER_ATTRIBUTED] Orden vinculada a usuario registrado ${cleanEmail} (ID: ${targetUser.id})`);
    if (name && name.trim() && (!targetUser.name || targetUser.name === 'Consumidor Final')) {
      targetUser.name = name.trim();
    }
    if (cellphone && cellphone !== 'N/A' && (!targetUser.number || targetUser.number === '00000000')) {
      targetUser.number = cellphone;
    }
    if (typeof targetUser.save === 'function') {
      await targetUser.save();
    }
    const userToken = null;
    const isNewUser = false;

    // Construcción de items para Mercado Pago SDK v2
    const mpItems = items.map((item, index) => {
      const rawPrice = Number(item.unit_price ?? item.effectivePrice ?? item.precio ?? 0);
      const unitPrice = Number.isFinite(rawPrice) ? Number(rawPrice.toFixed(2)) : 0;
      const qty = Math.max(1, parseInt(item.quantity || 1, 10) || 1);
      const rawTitle = String(item.title || item.nombre || 'Curso English Bloom').trim().slice(0, 250);
      const rawDesc = item.description ? String(item.description).trim().slice(0, 250) : rawTitle;
      return {
        id: String(item.id || item.productId || `item-${index}`).slice(0, 100),
        title: rawTitle || 'Curso English Bloom',
        unit_price: unitPrice,
        quantity: qty,
        currency_id: 'ARS',
        description: rawDesc
      };
    });

    // Costo de envío si aplica
    if (Number(shippingCost) > 0) {
      mpItems.push({
        id: 'shipping-fee',
        title: 'Costo de Envío',
        unit_price: Number(Number(shippingCost).toFixed(2)),
        quantity: 1,
        currency_id: 'ARS',
        description: 'Logística de envío'
      });
    }

    // Cálculo de comisión de Mercado Pago configurada (si existe configuración global)
    let totalFeeAmount = 0;
    try {
      const mpFeeConfig = await GlobalConfig.findOne({ where: { key: 'mp_fee' } });
      const feePercentage = mpFeeConfig ? parseFloat(mpFeeConfig.value) : 0;

      for (const item of items) {
        const productId = item.id ? item.id.toString().split('-')[0] : null;
        let itemRate = feePercentage;

        if (productId) {
          const product = await productService.getProductById(productId).catch(() => null);
          if (product && product.tasaEcommerce !== null && product.tasaEcommerce !== undefined) {
            itemRate = parseFloat(product.tasaEcommerce);
          }
        }
        totalFeeAmount += (Number(item.unit_price || item.effectivePrice || 0) * Number(item.quantity || 1)) * (itemRate / 100);
      }

      if (Number(shippingCost) > 0) {
        totalFeeAmount += Number(shippingCost) * (feePercentage / 100);
      }

      if (totalFeeAmount > 0) {
        mpItems.push({
          id: 'service-fee',
          title: 'Cargos del Servicio',
          unit_price: Number(totalFeeAmount.toFixed(2)),
          quantity: 1,
          currency_id: 'ARS',
          description: 'Costos operativos y de plataforma'
        });
      }
    } catch (feeError) {
      console.warn('[FEE_CALCULATION_WARNING]:', feeError.message);
    }

    const totalAmount = Number(
      mpItems.reduce((acc, item) => acc + (item.unit_price * item.quantity), 0).toFixed(2)
    );

    if (totalAmount <= 0 || mpItems.some((it) => it.unit_price <= 0)) {
      return res.status(400).json({
        error: 'El monto del pago debe ser mayor a $0.',
        details: 'No se puede generar una preferencia de Mercado Pago con ítems de valor $0.'
      });
    }

    // 1. Guardar la orden en PostgreSQL con estado 'pending' y código de verificación único
    const verificationCode = `BLOOM-${Math.floor(100000 + Math.random() * 900000)}`;
    const tempIdentifier = `ORD-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const newOrder = await Order.create({
      identifier: tempIdentifier,
      verificationCode: verificationCode,
      accessGranted: false,
      items: items,
      cellphone: cellphone || (targetUser ? targetUser.number : 'N/A'),
      name: (name && name.trim()) || (targetUser ? targetUser.name : 'Consumidor Final'),
      address: address || null,
      city: city || null,
      province: province || null,
      postalCode: postalCode || null,
      shippingOption: shippingOption || 'digital',
      shippingCost: shippingCost || 0,
      total: totalAmount,
      status: 'pending',
      userEmail: cleanEmail || null
    });

    console.log(`[ORDER_CREATED] Orden preliminar #${newOrder.id} registrada con código ${verificationCode}.`);

    // 2. Construcción del payload de la Preferencia según SDK v2
    const successBackUrl =
      sanitizeUrl(process.env.MP_SUCCESS_URL) || 'https://englishbloom.academy/cart';
    const isPublicSuccessUrl =
      /^https?:\/\/[^/\s]+/i.test(successBackUrl) && !isLocalUrl(successBackUrl);
    const isPublicHttpBack = /^https?:\/\/[^/\s]+/i.test(cleanBackUrl) && !isLocalUrl(cleanBackUrl);

    const preferencePayload = {
      body: {
        items: mpItems,
        back_urls: {
          success: successBackUrl,
          failure: `${cleanFrontUrl}/pago-fallido`,
          pending: `${cleanFrontUrl}/pago-pendiente`
        },
        ...(isPublicSuccessUrl ? { auto_return: 'approved' } : {}),
        external_reference: String(newOrder.id), // ID de la orden para conciliación segura
        ...(isPublicHttpBack ? { notification_url: `${cleanBackUrl}/api/webhooks/mercadopago` } : {}),
        metadata: {
          order_id: newOrder.id,
          user_email: cleanEmail || null,
          verification_code: verificationCode
        }
      }
    };

    // 3. Crear la preferencia en Mercado Pago usando el SDK v2
    let response;
    try {
      response = await preferenceClient.create(preferencePayload);
    } catch (mpErr) {
      // Reintento defensivo sin auto_return/notification_url si MP rechaza el formato de URL de entorno
      if (preferencePayload.body.auto_return || preferencePayload.body.notification_url) {
        console.warn('[MP_PREFERENCE_RETRY] Reintentando sin auto_return/notification_url:', mpErr?.message || mpErr);
        const fallbackPayload = {
          body: {
            ...preferencePayload.body
          }
        };
        delete fallbackPayload.body.auto_return;
        delete fallbackPayload.body.notification_url;
        response = await preferenceClient.create(fallbackPayload);
      } else {
        throw mpErr;
      }
    }

    // Actualizar el identifier con el ID de la preferencia de Mercado Pago
    await newOrder.update({ identifier: response.id });

    const redirectUrl = isTestAccessToken
      ? (response.sandbox_init_point || response.init_point)
      : (response.init_point || response.sandbox_init_point);

    return res.status(200).json({
      id: response.id,
      preferenceId: response.id,
      verificationCode: verificationCode,
      init_point: response.init_point,
      sandbox_init_point: response.sandbox_init_point,
      payment_url: redirectUrl, // Retrocompatibilidad para Cart y CartWholesale
      orderId: newOrder.id,
      userToken: userToken,
      userEmail: cleanEmail,
      isNewUser: isNewUser
    });
  } catch (error) {
    const mpCause = Array.isArray(error?.cause)
      ? error.cause.map((c) => c.description || c.message || JSON.stringify(c)).join('; ')
      : error?.cause?.message || '';
    const detailMessage = mpCause || error?.message || 'Error desconocido en Mercado Pago';
    console.error('ERROR_EN_CREATE_PAYMENT:', detailMessage, error);
    return res.status(500).json({
      error: 'No se pudo generar el pago con Mercado Pago',
      details: detailMessage
    });
  }
};

/**
 * 2. HANDLE WEBHOOK: PROCESA NOTIFICACIONES DE PAGO DE MERCADO PAGO
 * Compatible con POST /api/webhooks/mercadopago y POST /payment/webhook
 */
const handleWebhook = async (req, res) => {
  // CRÍTICO: Responder HTTP 200 de inmediato a Mercado Pago para evitar timeouts y reintentos automáticos
  res.status(200).send('OK');

  try {
    const paymentId =
      req.query?.['data.id'] ||
      req.query?.id ||
      req.body?.data?.id ||
      (req.body?.type === 'payment' ? req.body?.id : null);

    const topic = req.query?.type || req.query?.topic || req.body?.type;

    // Solo procesar notificaciones vinculadas a 'payment'
    if (!paymentId || (topic && topic !== 'payment')) {
      return;
    }

    console.log(`[MP_WEBHOOK] Consultando estado del pago #${paymentId} vía SDK v2...`);

    // Consultar el estado real del pago a la API oficial de Mercado Pago
    const payment = await paymentClient.get({ id: paymentId });

    if (!payment || payment.status !== 'approved') {
      console.log(`[MP_WEBHOOK] Pago #${paymentId} se encuentra en estado: '${payment?.status}'. No requiere acción de liquidación.`);
      return;
    }

    // Identificar la orden a través del external_reference o del preference_id
    const orderId = payment.external_reference;
    let order = null;

    if (orderId) {
      order = await Order.findByPk(orderId);
    }

    if (!order && payment.preference_id) {
      order = await Order.findOne({ where: { identifier: payment.preference_id } });
    }

    if (!order) {
      console.warn(`[MP_WEBHOOK_WARNING] No se encontró ninguna orden para el pago #${paymentId} (external_reference: ${orderId})`);
      return;
    }

    // Control de Idempotencia: si la orden ya está pagada, no repetir acciones
    if (order.status === 'paid' || order.status === 'approved') {
      console.log(`[MP_WEBHOOK] La orden #${order.id} ya se encuentra liquidada.`);
      return;
    }

    console.log(`[LuPetruccelli.com] LIQUIDANDO ORDEN: #${order.id} (${order.identifier})`);

    // 1. DESCUENTO DE STOCK
    const itemsToProcess = Array.isArray(order.items) ? order.items : JSON.parse(order.items || "[]");
    for (const item of itemsToProcess) {
      const rawId = item.id || item.productId;
      if (rawId) {
        try {
          const productId = rawId.toString().split('-')[0];
          await productService.updateQuantityProduct(productId, {
            quantityToDiscount: Number(item.quantity || 1),
            color: item.color,
            almacenamiento: item.almacenamiento || item.storage
          });
        } catch (err) {
          console.error(`[STOCK_ERROR] ID:${rawId}:`, err.message);
        }
      }
    }

    // 2. REGISTROS CONTABLES (BALANCE Y CAJA)
    const enrichedItems = await realizarRegistrosContables(order);

    // 3. INTEGRACIÓN LOGÍSTICA AUTOMÁTICA
    try {
      const orderData = {
        ...order.toJSON(),
        items: enrichedItems,
        total: order.total,
        identifier: order.identifier
      };

      await dispatchService.createSingleDispatch(orderData);
      console.log(`[LOGISTICA_SYNC] Despacho generado automáticamente para orden: ${order.identifier}`);

      // REGISTRO DE CLIENTE (SI NO EXISTE)
      if (order.cellphone && order.cellphone !== 'N/A') {
        const existingClient = await Client.findOne({ where: { telefono: order.cellphone } });
        if (!existingClient) {
          const fullAddress = [order.address, order.city, order.province, order.postalCode].filter(Boolean).join(', ');
          await Client.create({
            nombre: order.name || 'CLIENTE_ECOMMERCE',
            telefono: order.cellphone,
            direccion: fullAddress || null
          });
          console.log(`[WEBHOOK] Nuevo cliente registrado desde pago confirmado: ${order.cellphone}`);
        }
      }
    } catch (logisticsError) {
      console.error('[LOGISTICA_ERROR] Fallo al crear despacho:', logisticsError.message);
    }

    // 4. NOTIFICACIÓN WHATSAPP AL CLIENTE
    try {
      if (whatsappService?.sendMessage && order.cellphone && order.cellphone !== 'N/A') {
        const itemsString = itemsToProcess.map(item => `- ${item.title || item.nombre} (${item.quantity} uds.)`).join('\n');
        const mensaje = `*¡PAGO REGISTRADO EN ENGLISH BLOOM!* 🇬🇧✨\n\n` +
          `¡Hola ${order.name || 'Estudiante'}!\n\n` +
          `Recibimos tu pago de *$${parseFloat(order.total).toLocaleString()}* a través de Mercado Pago.\n\n` +
          `*Código de Verificación:* ${order.verificationCode}\n\n` +
          `*Cursos adquiridos:*\n${itemsString}\n\n` +
          `Tu acceso se encuentra en proceso de validación. Podrás ingresar a tu panel en https://englishbloom.academy/mis-cursos una vez habilitado por la administración.\n\n` +
          `¡Gracias por confiar en English Bloom!`;

        await whatsappService.sendMessage(order.cellphone, mensaje);
      }
    } catch (wsError) {
      console.error('[WHATSAPP_ERROR] Fallo al enviar mensaje:', wsError.message);
    }

    // 5. REGISTRAR ESTADO 'paid' - EL ACCESO AL CURSO QUEDA PENDIENTE HASTA APROBACIÓN DEL ADMIN
    order.status = 'paid';
    await order.save();
    console.log(`[ORDER_PAID] Orden #${order.id} (Código: ${order.verificationCode}) pagada con éxito. En espera de autorización del Administrador.`);

  } catch (error) {
    console.error('WEBHOOK_ERROR:', error);
  }
};

/**
 * LÓGICA INTERNA DE BALANCE Y REGISTRO DE VENTAS
 */
async function realizarRegistrosContables(order) {
  const fechaHoy = new Date().toISOString().split('T')[0];
  const historialVenta = [];
  const itemsToProcess = Array.isArray(order.items) ? order.items : JSON.parse(order.items || "[]");

  for (const item of itemsToProcess) {
    const rawId = item.id || item.productId;
    const productId = rawId ? rawId.toString().split('-')[0] : null;
    const detail = productId ? await productService.getProductById(productId).catch(() => null) : null;

    let precioCompra = 0;
    if (detail && detail.variantes) {
      let variantes = detail.variantes;
      if (typeof variantes === 'string') try { variantes = JSON.parse(variantes); } catch (e) { }
      const variantIndex = productService.findVariantIndex(Array.isArray(variantes) ? variantes : [], item.color, item.almacenamiento || item.storage);
      if (variantIndex !== -1) {
        precioCompra = Number(variantes[variantIndex].costoDeCompra) || 0;
      }
    }

    let nombreFinal = item.title || item.nombre || 'Producto';
    if (item.color || item.storage || item.almacenamiento) {
      const colorName = translateColor(item.color);
      const variantInfo = [colorName, item.almacenamiento || item.storage].filter(Boolean).join(' ');
      nombreFinal += ` (${variantInfo})`;
    }

    const unitPrice = Number(item.unit_price || item.effectivePrice || 0);
    const quantity = Number(item.quantity || 1);

    await balanceMensualService.createSingleEntry({
      producto: nombreFinal,
      monto: unitPrice * quantity,
      cantidad: quantity,
      metodo_pago: 'mercadopago',
      cliente: `Ecommerce: ${order.name || order.cellphone}`,
      id_transaccion: order.identifier,
      fecha: fechaHoy,
      precioCompra: precioCompra,
      origenDeVenta: item.origenDeVenta || 'ecommerce',
      marca: detail?.marca || 'N/A',
      categoria: detail?.categoria || 'N/A',
      proveedor: detail?.proveedor || 'N/A'
    });

    historialVenta.push({
      ...item,
      title: nombreFinal,
      nombre: nombreFinal,
      cantidad: quantity,
      monto: unitPrice,
      marca: detail?.marca || 'N/A',
      categoria: detail?.categoria || 'N/A',
      proveedor: detail?.proveedor || 'N/A',
      precioCompra: precioCompra,
      cliente: `Ecommerce: ${order.name || order.cellphone}`,
      metodo_pago: 'mercadopago',
      origenDeVenta: item.origenDeVenta || 'ecommerce',
      fecha: fechaHoy
    });
  }

  if (Number(order.shippingCost) > 0) {
    await balanceMensualService.createSingleEntry({
      producto: `Envío Ecommerce: ${order.shippingOption || 'Estándar'}`,
      monto: Number(order.shippingCost),
      cantidad: 1,
      metodo_pago: 'mercadopago',
      cliente: `Ecommerce: ${order.name || order.cellphone}`,
      id_transaccion: order.identifier,
      fecha: fechaHoy,
      precioCompra: 0,
      origenDeVenta: 'ecommerce',
      marca: 'N/A',
      categoria: 'ENVIO',
      proveedor: 'LOGISTICA'
    });
  }

  await PagoProducto.create({
    productos: historialVenta,
    montoTotal: order.total,
    medioPago: 'mercadopago',
    origenDeVenta: 'ecommerce',
    opcion1: `Cliente: ${order.name || 'N/A'} - Cel: ${order.cellphone}`,
    opcion2: `ID: ${order.identifier}`
  });

  return historialVenta;
}

const checkConfig = (req, res) => {
  const { cleanFrontUrl, cleanBackUrl } = resolvePaymentUrls(req);
  const successBackUrl =
    sanitizeUrl(process.env.MP_SUCCESS_URL) || 'https://englishbloom.academy/cart';
  return res.status(200).json({
    hasAccessToken: Boolean(cleanAccessToken),
    tokenMode: !cleanAccessToken ? 'MISSING' : isTestAccessToken ? 'TEST' : 'PRODUCTION',
    tokenSourceKey: tokenSourceKey || null,
    resolvedFrontUrl: cleanFrontUrl,
    resolvedSuccessUrl: successBackUrl,
    resolvedBackUrl: cleanBackUrl,
    nodeEnv: process.env.NODE_ENV || 'development'
  });
};

module.exports = {
  createPayment,
  handleWebhook,
  checkConfig
};