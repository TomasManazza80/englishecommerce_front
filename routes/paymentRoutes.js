const express = require('express');
const paymentController = require('../controller/paymentController.js');

const router = express.Router();

// Endpoints canónicos de Mercado Pago Checkout Pro
router.get('/payment/health', paymentController.checkConfig);
router.post('/checkout', paymentController.createPayment);
router.post('/create-preference', paymentController.createPayment);
router.post('/webhooks/mercadopago', paymentController.handleWebhook);

// Endpoints retrocompatibles con la integración anterior
router.post('/create_payment', paymentController.createPayment);
router.post('/webhook', paymentController.handleWebhook);

module.exports = router;
