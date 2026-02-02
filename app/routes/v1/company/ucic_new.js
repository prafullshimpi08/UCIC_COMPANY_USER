const router = require('express').Router();
const ucicNewController = require('../../../controllers/ucic_new');

router.get('/listUcics', ucicNewController.listUcics);
router.post('/create', ucicNewController.createUcic);
router.get('/review', ucicNewController.getReviews);
router.post('/review/:id/:action', ucicNewController.reviewAction);
router.post('/merge', ucicNewController.mergeUcic);

module.exports = router;