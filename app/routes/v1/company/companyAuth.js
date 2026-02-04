const router = require('express').Router();
const companyAuthController = require('../../../controllers/companyAuth');

router.post('/create', companyAuthController.createCompany);
router.post('/login', companyAuthController.companyLogin);
router.post('/verifyOtp', companyAuthController.verifyOtp);

module.exports = router;
