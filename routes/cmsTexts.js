var express = require('express');
var router = express.Router();
var cmsTextController = require('../controller/cmsTextController');

router.get('/', cmsTextController.getAllTexts);
router.put('/', cmsTextController.updateTexts);

module.exports = router;
