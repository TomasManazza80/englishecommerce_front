const { cmsText } = require('../models/index');

// Obtener todos los textos
exports.getAllTexts = async (req, res) => {
    try {
        const texts = await cmsText.findAll({
            where: { activo: true },
            attributes: ['key', 'value', 'section']
        });
        
        // Convert to key-value object for easier frontend parsing
        const textsObj = {};
        texts.forEach(t => {
            textsObj[t.key] = t.value;
        });

        res.status(200).json(textsObj);
    } catch (error) {
        console.error("Error getting CMS texts:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

// Actualizar un texto o varios
exports.updateTexts = async (req, res) => {
    try {
        const updates = req.body.updates || [req.body];
        const updatedTexts = [];

        for (const item of updates) {
            if (!item.key || !item.value) continue;

            let textRecord = await cmsText.findOne({ where: { key: item.key } });

            if (textRecord) {
                textRecord.value = item.value;
                if (item.section) textRecord.section = item.section;
                await textRecord.save();
                updatedTexts.push(textRecord);
            } else {
                textRecord = await cmsText.create({
                    key: item.key,
                    value: item.value,
                    section: item.section || 'GENERAL'
                });
                updatedTexts.push(textRecord);
            }
        }

        res.status(200).json({ message: "Texts updated successfully", data: updatedTexts });
    } catch (error) {
        console.error("Error updating CMS texts:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};
