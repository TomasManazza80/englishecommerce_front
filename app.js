// BACK/app.js (versión ES Modules - Exporta 'app')
import 'dotenv/config';
import { fileURLToPath } from 'url';
import createError from 'http-errors';
import express from 'express';
import path from 'path';
import cookieParser from 'cookie-parser';
import logger from 'morgan';
import cors from 'cors';

// Rutas
import indexRouter from './routes/index.js';
import usersRouter from './routes/users.js';
import productRouter from './routes/product.js';
import reparacionesRouter from './routes/encargosRoutes.js';
import paymentRouter from './routes/paymentRoutes.js';
import productBought from './routes/productBoughtRoute.js';
import recaudationRouter from './routes/recaudationRoutes.js';
import pagoCaja from './routes/pagoCajaRoutes.js';
import recaudacionFinalRouter from './routes/recaudacionFinalRoutes.js';
import balanceMensualRouter from './routes/balance/balanceMensualRoutes.js';
import egresosRouter from './routes/balance/egresosRoutes.js';
import balancePersonalRouter from './routes/balance/balancePersonalRoutes.js';
import gastosMensualesRouter from './routes/balance/gastosMensualesRoutes.js';
import deudaPersonalRouter from './routes/balance/deudaPersonalRoutes.js';
import contenidoRouter from './routes/cargaDeContenidoRoutes/contenidoRoutes.js';
import cmsTextRouter from './routes/cmsTexts.js';
import devolucionProductosRouter from './routes/devolucionProductos/devolucionProductosRoutes.js';
import remitoRouter from './routes/remito/remitoRoutes.js';
import gastosRouter from './routes/gastosRoutes.js';
import qrRouter from './routes/QRroutes/qrRoutes.js';
import ventasEcommerceRouter from './routes/ventasEcommerce/ventasEcommerceRoutes.js';
import reportRouter from './routes/reportRoutes.js';
import clientRouter from './routes/clientRoutes.js';
import imagekitRouter from './routes/imagekitRoutes.js';
import categoryRouter from './routes/categoryRoutes.js';
import providerRouter from './routes/providerRoutes.js';
import successCasesRouter from './routes/successCase/successCaseRoutes.js';
import heroSliderRouter from './routes/heroSlider/heroSliderRoutes.js';
import pronunciationRouter from './routes/pronunciationRoutes.js';
import convertRouter from './routes/convertRoutes.js';
import subcategoryRouter from './routes/subcategoryRoutes.js';
import wholesaleConfigRouter from './routes/wholesaleConfigRoutes.js';
import studentAccessRouter from './routes/studentAccessRoutes.js';
import diagnosticRoutes from './routes/diagnosticRoutes.js';
import visitRoutes from './routes/visitRoutes.js';

// Para ES Modules, esta es la forma correcta de obtener __dirname
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);

// Settings
app.set('view engine', 'pug');
app.set('views', path.join(__dirname, 'views'));

// Middlewares
app.use(logger('dev'));
// Se reduce el límite global a un valor más seguro.
// Rutas específicas que necesiten más (ej. carga de archivos) deben manejarlo individualmente.
app.use(express.json({ limit: '25mb' }));
app.use(express.urlencoded({ extended: false, limit: '25mb' }));
app.use(cookieParser());
app.use(cors());
app.use(express.static(path.join(__dirname, 'public')));
app.use('/egresos', egresosRouter);
// Rutas
console.log("SERVER_INIT: Registering middleares and routes...");
app.use('/', indexRouter);
app.use('/', usersRouter);
app.use('/', productRouter);
app.use('/ecommerce', ventasEcommerceRouter);
app.use('/api', paymentRouter);
app.use('/payment', paymentRouter);
app.use('/boughtProduct', productBought);
app.use('/recaudation', recaudationRouter);
app.use('/encargos', reparacionesRouter);
app.use('/pagoCaja', pagoCaja);
app.use('/recaudacionFinal', recaudacionFinalRouter);
app.use('/balanceMensual', balanceMensualRouter);
app.use('/balancePersonal', balancePersonalRouter);
app.use('/gastosMensuales', gastosMensualesRouter);
app.use('/deudaPersonal', deudaPersonalRouter);
app.use('/contenido', contenidoRouter);
app.use('/api/cms/texts', cmsTextRouter);
app.use('/devolucionProductos', devolucionProductosRouter);
app.use('/remito', remitoRouter);
app.use('/gastos', gastosRouter);
app.use('/qr', qrRouter);
app.use('/reports', reportRouter);
app.use('/api/auth/imagekit', imagekitRouter);
app.use('/', clientRouter);
app.use('/api/categories', categoryRouter);
app.use('/', providerRouter);

app.use('/success-cases', successCasesRouter);
app.use('/api/hero-slider', heroSliderRouter);
app.use('/api/pronunciation', pronunciationRouter);
app.use('/api/convert', convertRouter);
app.use('/api/subcategories', subcategoryRouter);
app.use('/wholesale-config', wholesaleConfigRouter);
app.use('/api/admin/student-access', studentAccessRouter);
app.use('/api/diagnostic', diagnosticRoutes.diagnosticRouter);
app.use('/api/admin/diagnostic', diagnosticRoutes.diagnosticAdminRouter);
app.use('/api/visits', visitRoutes.visitPublicRouter);
app.use('/api/admin/visits', visitRoutes.visitAdminRouter);

import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";
app.post('/api/tts', async (req, res) => {
    try {
        const { text } = req.body;
        if (!text) return res.status(400).json({ error: "Text is required" });

        const tts = new MsEdgeTTS();
        await tts.setMetadata("en-US-JennyNeural", OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);

        const { audioStream } = tts.toStream(text);

        const chunks = [];
        audioStream.on('data', chunk => chunks.push(chunk));
        audioStream.on('end', () => {
            const buffer = Buffer.concat(chunks);
            res.setHeader('Content-Type', 'audio/mpeg');
            res.setHeader('Content-Length', buffer.length);
            res.send(buffer);
        });
        audioStream.on('error', (err) => {
            console.error("Audio stream error:", err);
            res.status(500).json({ error: "Stream error" });
        });
    } catch (error) {
        console.error("[TTS API Error]:", error);
        res.status(500).json({ error: "Failed to generate TTS" });
    }
});
// Catch 404
app.use((req, res, next) => {
    next(createError(404));
});

// Error handler
app.use((err, req, res, next) => {
    res.locals.message = err.message;
    res.locals.error = req.app.get('env') === 'development' ? err : {};

    res.status(err.status || 500);
    res.render('error');
});

// Exporta la aplicación para que el script 'www.js' pueda importarla y arrancar el servidor.
export default app;