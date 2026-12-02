import express from 'express';
import multer from 'multer';
import CloudConvert from 'cloudconvert';
import fs from 'fs';
import path from 'path';
import axios from 'axios';

const router = express.Router();
const upload = multer({ dest: 'uploads/' }); // Archivos temporales

router.post('/pptx-to-pdf', upload.single('file'), async (req, res) => {
    try {
        if (!process.env.CLOUDCONVERT_API_KEY) {
            return res.status(500).json({ error: "Falta configurar CLOUDCONVERT_API_KEY en el backend." });
        }
        
        if (!req.file) {
            return res.status(400).json({ error: "No se proporcionó ningún archivo." });
        }

        const cloudConvert = new CloudConvert(process.env.CLOUDCONVERT_API_KEY);

        // 1. Crear el Job en CloudConvert
        let job = await cloudConvert.jobs.create({
            tasks: {
                'import-my-file': {
                    operation: 'import/upload'
                },
                'convert-my-file': {
                    operation: 'convert',
                    input: 'import-my-file',
                    output_format: 'pdf',
                    engine: 'office' // Usar el motor de Office para mejor compatibilidad con PPTX
                },
                'export-my-file': {
                    operation: 'export/url',
                    input: 'convert-my-file'
                }
            }
        });

        // 2. Subir el archivo
        const uploadTask = job.tasks.filter(task => task.name === 'import-my-file')[0];
        const inputFile = fs.createReadStream(req.file.path);
        
        await cloudConvert.tasks.upload(uploadTask, inputFile, req.file.originalname);

        // 3. Esperar a que termine la conversión
        const finishedJob = await cloudConvert.jobs.wait(job.id);
        
        // Limpiar el archivo temporal local
        fs.unlinkSync(req.file.path);

        // Verificar el estado del job
        if (finishedJob.status !== 'finished') {
            console.error('Job no finalizó correctamente:', finishedJob);
            return res.status(500).json({ error: "Error en la conversión del archivo." });
        }

        // 4. Obtener la URL de descarga
        const exportTask = finishedJob.tasks.filter(task => task.name === 'export-my-file')[0];
        const file = exportTask.result.files[0];
        const downloadUrl = file.url;

        // 5. Descargar el PDF y enviarlo como buffer al frontend (así el frontend lo sube a ImageKit)
        const pdfResponse = await axios.get(downloadUrl, { responseType: 'arraybuffer' });
        
        const originalNameBase = req.file.originalname.substring(0, req.file.originalname.lastIndexOf('.')) || req.file.originalname;
        const newFileName = `${originalNameBase}.pdf`;

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${newFileName}"`);
        res.send(Buffer.from(pdfResponse.data));

    } catch (error) {
        console.error("Error en conversión de PPTX a PDF:", error);
        // Intentar limpiar el archivo temporal si ocurrió un error
        if (req.file && fs.existsSync(req.file.path)) {
            fs.unlinkSync(req.file.path);
        }
        res.status(500).json({ error: "Ocurrió un error al intentar convertir el archivo. Verifica tu API Key de CloudConvert y que tengas créditos disponibles." });
    }
});

export default router;
