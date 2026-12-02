const express = require("express");
const request = require("supertest");

jest.mock("../config/mercadopago", () => ({
  cleanAccessToken: "APP_USR-test-token",
  isTestAccessToken: false,
  preferenceClient: { create: jest.fn() },
  paymentClient: { get: jest.fn() },
}));

jest.mock("../models/index", () => ({
  Order: { create: jest.fn(), findByPk: jest.fn(), findOne: jest.fn() },
  PagoProducto: { create: jest.fn() },
  GlobalConfig: { findOne: jest.fn() },
  Client: { findOne: jest.fn(), create: jest.fn() },
  user: { findOne: jest.fn(), findByPk: jest.fn(), create: jest.fn() },
}));

jest.mock("../services/productService", () => ({
  getProductById: jest.fn(),
  updateQuantityProduct: jest.fn(),
  findVariantIndex: jest.fn(),
}));

jest.mock("../services/balance/balanceMensualService", () => ({
  createSingleEntry: jest.fn(),
}));

jest.mock("../services/ventasEcommerce/ventasEcommerceService", () => ({
  createSingleDispatch: jest.fn(),
}));

const { preferenceClient } = require("../config/mercadopago");
const { Order, GlobalConfig, user } = require("../models/index");
const paymentRoutes = require("../routes/paymentRoutes");

const app = express();
app.set("trust proxy", 1);
app.use(express.json());
app.use("/api", paymentRoutes);

describe("Payment Controller (Render Production Hardening)", () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...origEnv };
  });

  afterAll(() => {
    process.env = origEnv;
  });

  test("GET /api/payment/health reports resolved HTTPS URLs ignoring legacy localhost FONT_URL when Origin is production", async () => {
    process.env.FONT_URL = '"http://localhost:5173"';
    delete process.env.FRONT_URL;
    delete process.env.BACK_URL;

    const res = await request(app)
      .get("/api/payment/health")
      .set("Origin", "https://englishbloom.academy")
      .set("Host", "englishecommerce-back.onrender.com")
      .set("X-Forwarded-Proto", "https");

    expect(res.status).toBe(200);
    expect(res.body.hasAccessToken).toBe(true);
    expect(res.body.resolvedFrontUrl).toBe("https://englishbloom.academy");
    expect(res.body.resolvedBackUrl).toBe("https://englishecommerce-back.onrender.com");
  });

  test("POST /api/create-preference retries without auto_return/notification_url if MP rejects env URL", async () => {
    process.env.FRONT_URL = "https://englishbloom.academy/";
    process.env.BACK_URL = "https://englishecommerce-back.onrender.com/";

    user.findOne.mockResolvedValue({ id: 7, name: "Ana", email: "ana@test.com", number: "3425466816", save: jest.fn() });
    GlobalConfig.findOne.mockResolvedValue(null);

    const mockOrder = {
      id: 99,
      update: jest.fn().mockResolvedValue(true),
    };
    Order.create.mockResolvedValue(mockOrder);

    preferenceClient.create
      .mockRejectedValueOnce(new Error("auto_return invalid"))
      .mockResolvedValueOnce({
        id: "pref-999",
        init_point: "https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=pref-999",
        sandbox_init_point: "https://sandbox.mercadopago.com.ar/checkout/v1/redirect?pref_id=pref-999",
      });

    const res = await request(app)
      .post("/api/create-preference")
      .send({
        items: [{ id: "12", title: "Inglés Conversacional", unit_price: 15000.556, quantity: 1 }],
        cellphone: "3425466816",
        name: "Ana",
        userEmail: "ana@test.com",
      });

    expect(res.status).toBe(200);
    expect(res.body.id).toBe("pref-999");
    expect(res.body.payment_url).toContain("pref-999");
    expect(preferenceClient.create).toHaveBeenCalledTimes(2);
    expect(preferenceClient.create.mock.calls[0][0].body.items[0].unit_price).toBe(15000.56);
    expect(preferenceClient.create.mock.calls[0][0].body.back_urls.success).toBe("https://englishbloom.academy/cart");
    expect(preferenceClient.create.mock.calls[0][0].body.auto_return).toBe("approved");
    expect(preferenceClient.create.mock.calls[1][0].body.auto_return).toBeUndefined();
  });

  test("POST /api/create-preference rejects $0 items cleanly with 400", async () => {
    user.findOne.mockResolvedValue({ id: 7, name: "Ana", email: "ana@test.com", number: "3425466816", save: jest.fn() });
    GlobalConfig.findOne.mockResolvedValue(null);

    const res = await request(app)
      .post("/api/create-preference")
      .send({
        items: [{ id: "10", title: "Curso Gratis", unit_price: 0, quantity: 1 }],
        cellphone: "3425466816",
        name: "Ana",
        userEmail: "ana@test.com",
      });

    expect(res.status).toBe(400);
    expect(Order.create).not.toHaveBeenCalled();
  });

  test("POST /api/create-preference requires an existing registered user before paying", async () => {
    user.findOne.mockResolvedValue(null);

    const res = await request(app)
      .post("/api/create-preference")
      .send({
        items: [{ id: "12", title: "Inglés Conversacional", unit_price: 15000, quantity: 1 }],
        cellphone: "3425466816",
        name: "Visitante",
        userEmail: "nuevo@test.com",
      });

    expect(res.status).toBe(401);
    expect(res.body.code).toBe("ACCOUNT_REQUIRED");
    expect(user.create).not.toHaveBeenCalled();
    expect(Order.create).not.toHaveBeenCalled();
    expect(preferenceClient.create).not.toHaveBeenCalled();
  });
});
