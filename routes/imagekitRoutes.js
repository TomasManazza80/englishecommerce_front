import express from 'express';
import ImageKit from 'imagekit';
import multer from 'multer';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import models from '../models/index.js';

const __dirnameIk = path.dirname(fileURLToPath(import.meta.url));
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 100 * 1024 * 1024 } });

const router = express.Router();

const inferInlineContentType = (urlStr = '', headerType = '') => {
    const cleanHeader = String(headerType || '').split(';')[0].trim().toLowerCase();
    if (cleanHeader && cleanHeader !== 'application/octet-stream') return cleanHeader;
    const lower = String(urlStr || '').toLowerCase();
    if (/\.pdf(\?|$|#)/.test(lower)) return 'application/pdf';
    if (/\.png(\?|$|#)/.test(lower)) return 'image/png';
    if (/\.jpe?g(\?|$|#)/.test(lower)) return 'image/jpeg';
    if (/\.webp(\?|$|#)/.test(lower)) return 'image/webp';
    if (/\.gif(\?|$|#)/.test(lower)) return 'image/gif';
    if (/\.svg(\?|$|#)/.test(lower)) return 'image/svg+xml';
    if (/\.docx(\?|$|#)/.test(lower)) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    if (/\.doc(\?|$|#)/.test(lower)) return 'application/msword';
    if (/\.rtf(\?|$|#)/.test(lower)) return 'application/rtf';
    if (/\.pptx(\?|$|#)/.test(lower)) return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
    if (/\.ppt(\?|$|#)/.test(lower)) return 'application/vnd.ms-powerpoint';
    if (/\.xlsx(\?|$|#)/.test(lower)) return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    if (/\.xls(\?|$|#)/.test(lower)) return 'application/vnd.ms-excel';
    if (/\.mp4(\?|$|#)/.test(lower)) return 'video/mp4';
    if (/\.webm(\?|$|#)/.test(lower)) return 'video/webm';
    if (/\.mp3(\?|$|#)/.test(lower)) return 'audio/mpeg';
    if (/\.wav(\?|$|#)/.test(lower)) return 'audio/wav';
    if (/\.ogg(\?|$|#)/.test(lower)) return 'audio/ogg';
    if (/\.m4a(\?|$|#)/.test(lower)) return 'audio/mp4';
    return 'application/octet-stream';
};

const isAllowedPrintUrl = async (parsedUrl, rawUrl) => {
    const endpoint = process.env.IMAGEKIT_URL_ENDPOINT;
    if (endpoint && rawUrl.startsWith(endpoint)) return true;
    if (parsedUrl.hostname === 'ik.imagekit.io' || parsedUrl.hostname.endsWith('.imagekit.io')) return true;

    try {
        const Product = models?.product;
        if (!Product) return false;
        const products = await Product.findAll({
            where: { esInfoproducto: true },
            attributes: ['archivosInfoproducto']
        });
        return products.some((prod) => {
            const files = Array.isArray(prod.archivosInfoproducto) ? prod.archivosInfoproducto : [];
            return files.some((f) => f && f.url === rawUrl);
        });
    } catch {
        return false;
    }
};

let imagekit;

try {
    imagekit = new ImageKit({
        publicKey: process.env.IMAGEKIT_PUBLIC_KEY,
        privateKey: process.env.IMAGEKIT_PRIVATE_KEY,
        urlEndpoint: process.env.IMAGEKIT_URL_ENDPOINT
    });
} catch (error) {
    console.warn("SISTEMA: Error al inicializar ImageKit. Comprueba tus variables de entorno.", error.message);
}

// Endpoint para proveer los parámetros de autenticación al frontend
router.get('/', (req, res) => {
    try {
        if (!imagekit) {
            return res.status(500).json({ error: "ImageKit no está configurado correctamente en el servidor." });
        }
        const authenticationParameters = imagekit.getAuthenticationParameters();
        res.json({
            ...authenticationParameters,
            publicKey: process.env.IMAGEKIT_PUBLIC_KEY || ""
        });
    } catch (err) {
        console.error("Error obteniendo parámetros de ImageKit:", err);
        res.status(500).json({ error: err.message });
    }
});

// Subida server-side de archivos (PPT/PDF/Word): ImageKit y, si falla, disco local
router.post('/upload', upload.single('file'), async (req, res) => {
    const file = req.file;
    if (!file) return res.status(400).json({ error: 'No se recibió ningún archivo.' });
    const folder = req.body?.folder || '/products/materials';
    try {
        if (imagekit) {
            const result = await imagekit.upload({ file: file.buffer, fileName: file.originalname, folder });
            if (result?.url) return res.json({ url: result.url, provider: 'imagekit' });
        }
    } catch (err) {
        console.warn('ImageKit server upload falló, usando disco local:', err.message);
    }
    try {
        const dir = path.join(__dirnameIk, '..', 'public', 'uploads', 'materials');
        fs.mkdirSync(dir, { recursive: true });
        const safe = `${Date.now()}-${file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
        fs.writeFileSync(path.join(dir, safe), file.buffer);
        res.json({ url: `${req.protocol}://${req.get('host')}/uploads/materials/${safe}`, provider: 'local' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Proxy seguro inline para impresión controlada de mapas (sin descarga)
router.get('/print-proxy', async (req, res) => {
    const rawUrl = String(req.query?.url || '').trim();
    if (!rawUrl) return res.status(400).json({ error: 'URL requerida.' });

    let parsedUrl;
    try {
        parsedUrl = new URL(rawUrl);
    } catch {
        return res.status(400).json({ error: 'URL inválida.' });
    }

    if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
        return res.status(400).json({ error: 'Protocolo no permitido.' });
    }

    try {
        const requestHost = req.get('host');
        if (parsedUrl.host === requestHost && parsedUrl.pathname.startsWith('/uploads/materials/')) {
            const safeName = path.basename(decodeURIComponent(parsedUrl.pathname));
            const localPath = path.join(__dirnameIk, '..', 'public', 'uploads', 'materials', safeName);
            if (!fs.existsSync(localPath)) {
                return res.status(404).json({ error: 'Archivo no encontrado.' });
            }
            const buffer = fs.readFileSync(localPath);
            res.setHeader('Content-Type', inferInlineContentType(safeName));
            res.setHeader('Content-Disposition', 'inline');
            res.setHeader('Cache-Control', 'no-store');
            res.setHeader('X-Content-Type-Options', 'nosniff');
            return res.send(buffer);
        }

        const allowed = await isAllowedPrintUrl(parsedUrl, rawUrl);
        if (!allowed) {
            return res.status(403).json({ error: 'Origen no autorizado para impresión.' });
        }

        const upstream = await fetch(rawUrl);
        if (!upstream.ok) {
            return res.status(upstream.status).json({ error: 'No se pudo obtener el archivo.' });
        }

        const arrayBuffer = await upstream.arrayBuffer();
        res.setHeader('Content-Type', inferInlineContentType(rawUrl, upstream.headers.get('content-type')));
        res.setHeader('Content-Disposition', 'inline');
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        return res.send(Buffer.from(arrayBuffer));
    } catch (err) {
        console.error('Error en print-proxy:', err.message);
        return res.status(500).json({ error: 'Error preparando archivo para impresión.' });
    }
});

export default router;
