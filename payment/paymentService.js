const { preferenceClient, paymentClient } = require('../config/mercadopago');

/**
 * Crea una preferencia en Mercado Pago Checkout Pro (SDK v2)
 */
const createPreference = async (preferenceData) => {
  try {
    const response = await preferenceClient.create({ body: preferenceData });
    return response;
  } catch (error) {
    console.error('[MP_SERVICE_ERROR] createPreference:', error);
    throw error;
  }
};

/**
 * Obtiene el detalle de un pago directamente de Mercado Pago (SDK v2)
 */
const getPaymentById = async (id) => {
  try {
    const response = await paymentClient.get({ id });
    return response;
  } catch (error) {
    console.error('[MP_SERVICE_ERROR] getPaymentById:', error);
    return null;
  }
};

module.exports = {
  createPreference,
  getPaymentById
};