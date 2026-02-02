const router = require('express').Router();
const userAuthController = require('../../../controllers/userAuth');

router.post('/signup', userAuthController.signUp);
router.post('/login', userAuthController.login);