require('dotenv').config();
const { MercadoPagoConfig, Preference, Payment } = require('mercadopago');

const ENV_TOKEN_KEYS = [
  'MP_ACCESS_TOKEN',
  'MERCADOPAGO_ACCESS_TOKEN',
  'MERCADO_PAGO_ACCESS_TOKEN',
  'MP_TOKEN',
  'MERCADOPAGO_TOKEN',
  'ACCESS_TOKEN'
];

const resolveAccessToken = () => {
  for (const key of ENV_TOKEN_KEYS) {
    const value = String(process.env[key] || '')
      .replace(/^["']|["']$/g, '')
      .trim();
    if (value) {
      return { token: value, sourceKey: key };
    }
  }
  return { token: '', sourceKey: null };
};

const { token: cleanAccessToken, sourceKey: tokenSourceKey } = resolveAccessToken();

// Validar presencia del Access Token
if (!cleanAccessToken) {
  console.warn(
    `⚠️ [MERCADO_PAGO_CONFIG]: Ninguna variable de token definida (${ENV_TOKEN_KEYS.join(', ')}).`
  );
}

// Inicialización del cliente SDK v2
const mpClient = new MercadoPagoConfig({
  accessToken: cleanAccessToken,
  options: {
    timeout: 20000,
  }
});

// Instancias de servicios reutilizables
const preferenceClient = new Preference(mpClient);
const paymentClient = new Payment(mpClient);

module.exports = {
  mpClient,
  preferenceClient,
  paymentClient,
  cleanAccessToken,
  tokenSourceKey,
  resolveAccessToken,
  isTestAccessToken: cleanAccessToken.startsWith('TEST-')
};
