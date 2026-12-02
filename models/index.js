// 1. Importamos la conexión a la base de datos
const Sequelize = require("../dbconnection/db");

// 2. Importación de Modelos que se auto-definen (importan Sequelize internamente)
const user = require("./users/user");
const cart = require("./carts/cart");
const category = require("./categories/categ");
const product = require("./products/product");
const ProductBought = require("./productBougth/productBougth");
const Recaudation = require("./recaudation/recaudation");
const Subcategory = require("./categories/subcategory");
const PagoProducto = require("../models/pagosDeProductos/pagosDeProductos");
const balanceMensual = require("../models/balance/balanceMensualModel");
const egresos = require("../models/balance/egresosModel");
const balancePersonal = require("../models/balance/balancePersonalModel");
const monthlyExpense = require("../models/balance/gastosMensuales");
const debtControl = require("../models/balance/deudasPersonales");
const GlobalConfig = require("./gastos/GlobalConfig");
const RecaudacionFinal = require("./recaudacionFinal/recaudacionFinal.js");
const cmsVisual = require("../models/cargaDeContenido/contenidoModel");
const cmsText = require("../models/cargaDeContenido/cmsTextModel");
const devolucion = require("../models/devolucionProductos/devolucioProductosModel.js");
const Remito = require("../models/remito/remiroModel.js");
const RemitoItem = require("../models/remito/remiroModel.js");
const Order = require("./orders/order");
const Category = require("./categories/categ");
const Responsable = require("../models/balance/responsablesModel");
const SuccessCase = require("../models/successCase/SuccessCase.js");
const HeroSlider = require("../models/heroSlider/HeroSlider.js");
const PronunciationActivity = require("./pronunciationTasks/PronunciationActivity.js");
const PronunciationTask = require("./pronunciationTasks/PronunciationTask.js");
const StudentAttempt = require("./studentAttempts/StudentAttempt.js");
const ChatSession = require("./chatSessions/ChatSession.js");
const DiagnosticQuestion = require("./diagnostic/DiagnosticQuestion.js");
const DiagnosticAttempt = require("./diagnostic/DiagnosticAttempt.js");
const SiteVisit = require("./analytics/SiteVisit.js");

const Dispatch = require("../models/ventasEcommerce/ventasEcommerce");

// 3. Importación e Inicialización de Modelos tipo "Factory" (como tu reparacion)
// Al ser una función (db) => db.define(...), debemos ejecutarla pasándole 'Sequelize'
const encargoFactory = require("../models/reparaciones/reparaciones");
const encargo = encargoFactory(Sequelize);
const Client = require("../models/clients/client");
// ---------------------------------------------------------------------
// Definición de Relaciones (Estructura LuPetruccelli.com)
// ---------------------------------------------------------------------

// Relación Usuario - Carrito
user.hasMany(cart, { onDelete: "CASCADE" });
cart.belongsTo(user, { onDelete: "CASCADE" });

// Relación Categoría - Producto
category.hasMany(product, { onDelete: "CASCADE" });
product.belongsTo(category, { onDelete: "CASCADE" });

// Relación Categoría - Subcategoría
category.hasMany(Subcategory, { foreignKey: 'categoryId', onDelete: "CASCADE" });
Subcategory.belongsTo(category, { foreignKey: 'categoryId', onDelete: "CASCADE" });

// Relación Subcategoría - Producto
Subcategory.hasMany(product, { foreignKey: 'subcategoryId', onDelete: "SET NULL" });
product.belongsTo(Subcategory, { foreignKey: 'subcategoryId', onDelete: "SET NULL" });


// Relación Muchos a Muchos: Productos - Carritos (Product_cart)
product.belongsToMany(cart, {
  onDelete: "CASCADE",
  through: "Product_cart",
  foreignKey: "ProductID"
});
cart.belongsToMany(product, {
  onDelete: "CASCADE",
  through: "Product_cart",
  foreignKey: "CartID"
});


// Relación Producto - Compras Realizadas
product.hasMany(ProductBought, { onDelete: "CASCADE" });
ProductBought.belongsTo(product, { onDelete: "CASCADE" });

// Relación PronunciationActivity - PronunciationTask
PronunciationActivity.hasMany(PronunciationTask, { foreignKey: 'activity_id', onDelete: 'CASCADE' });
PronunciationTask.belongsTo(PronunciationActivity, { foreignKey: 'activity_id', onDelete: 'CASCADE' });

// Relación PronunciationTask - StudentAttempt
PronunciationTask.hasMany(StudentAttempt, { foreignKey: 'task_id', onDelete: 'CASCADE' });
StudentAttempt.belongsTo(PronunciationTask, { foreignKey: 'task_id', onDelete: 'CASCADE' });

// Relación Usuario - StudentAttempt
user.hasMany(StudentAttempt, { foreignKey: 'student_id', onDelete: 'CASCADE' });
StudentAttempt.belongsTo(user, { foreignKey: 'student_id', onDelete: 'CASCADE' });

// Relación Usuario - ChatSession
user.hasMany(ChatSession, { foreignKey: 'user_id', onDelete: 'CASCADE' });
ChatSession.belongsTo(user, { foreignKey: 'user_id', onDelete: 'CASCADE' });

// Relación Usuario / Producto - DiagnosticAttempt
user.hasMany(DiagnosticAttempt, { foreignKey: 'userId', onDelete: 'SET NULL' });
DiagnosticAttempt.belongsTo(user, { foreignKey: 'userId', onDelete: 'SET NULL' });

product.hasMany(DiagnosticAttempt, { foreignKey: 'recommendedCourseId', onDelete: 'SET NULL' });
DiagnosticAttempt.belongsTo(product, { foreignKey: 'recommendedCourseId', as: 'recommendedCourse', onDelete: 'SET NULL' });

// ---------------------------------------------------------------------
// Exportación Unificada del Sistema
// ---------------------------------------------------------------------

const model = Sequelize.models;

module.exports = {
  model,
  Sequelize,
  cmsVisual,
  cmsText,
  user,
  cart,
  category,
  devolucion,
  product,
  Remito,
  RemitoItem,
  ProductBought,
  Recaudation,
  encargo,      // <--- Ahora es la instancia del modelo, no la función
  PagoProducto,
  balanceMensual,
  egresos,
  balancePersonal,
  monthlyExpense,
  debtControl,
  Category,
  Dispatch,
  RecaudacionFinal,
  Order,
  GlobalConfig,
  Responsable,
  Client,
  SuccessCase,
  HeroSlider,
  PronunciationActivity,
  PronunciationTask,
  StudentAttempt,
  ChatSession,
  Subcategory,
  DiagnosticQuestion,
  DiagnosticAttempt,
  SiteVisit
};