const db = require('../models');
const response = require('../response');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { Op } = require('sequelize');

const Company = db.company;
const JWT_SECRET = process.env.JWT_SECRET || 'secret_key';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '1d';
const SALT_ROUNDS = 10;

// Create Company with Password
const createCompany = async (req, res) => {
  const transaction = await db.sequelize.transaction();
  try {
    const {
      legal_company_name, trade_name, cin, pan, address,
      country, industry_type, contact_person_name, email, phone_no,
      password
    } = req.body;

    // Basic validation - email required; password optional (default will be applied)
    if (!email) {
      throw { msgCode: 'MISSING_CREDENTIALS', status: 400, message: 'Email is required' };
    }

    // Check if company exists (optional, based on email or PAN)
    const existingCompany = await Company.findOne({ where: { email } });
    if (existingCompany) {
      throw { msgCode: 'COMPANY_EXISTS', status: 400, message: 'Company with this email already exists' };
    }

    // Use provided password or a default password from env
    const DEFAULT_PASSWORD = process.env.DEFAULT_COMPANY_PASSWORD || 'Password@123';
    const passwordToUse = password && password.length ? password : DEFAULT_PASSWORD;

    // Hash password
    const hashedPassword = await bcrypt.hash(passwordToUse, SALT_ROUNDS);

    const newCompany = await Company.create({
      legal_company_name, trade_name, cin, pan, address,
      country, industry_type, contact_person_name, email, phone_no,
      password: hashedPassword,
      company_status: 'Pending'
    }, { transaction });

    await transaction.commit();

    // Do not return password in API response5
    const companyData = newCompany.toJSON();
    if (companyData.password) delete companyData.password;

    return response.success(req, res, { msgCode: 'COMPANY_CREATED', data: companyData }, 201);

  } catch (err) {
    await transaction.rollback();
    console.error('CREATE COMPANY ERROR >>>', err);
    return response.error(req, res, { msgCode: err.msgCode || 'COMPANY_CREATE_FAILED', data: err.message }, err.status || 500);
  }
};

// Company Login
const companyLogin = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return response.error(req, res, { msgCode: 'MISSING_CREDENTIALS', data: 'Email and password are required' }, 400);
    }

    const company = await Company.findOne({ where: { email } });

    if (!company) {
      return response.error(req, res, { msgCode: 'INVALID_CREDENTIALS', data: 'Company not found' }, 401);
    }

    // Check Password
    const isMatch = await bcrypt.compare(password, company.password);
    if (!isMatch) {
      return response.error(req, res, { msgCode: 'INVALID_CREDENTIALS', data: 'Invalid password' }, 401);
    }

    // Generate Token
    const token = jwt.sign(
      { id: company.id, email: company.email, role: 'company' },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );

    // Generate OTP (6 digits)
    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    // Save OTP to DB
    company.otp = otp;
    await company.save();

    return response.success(
      req,
      res,
      { msgCode: 'LOGIN_SUCCESS', data: { token, msg: 'OTP generated successfully', otp_sent: true, otp } },
      200
    );

  } catch (err) {
    console.error('COMPANY LOGIN ERROR >>>', err);
    return response.error(req, res, { msgCode: 'LOGIN_FAILED', data: err.message }, 500);
  }
};

// Verify OTP
const verifyOtp = async (req, res) => {
  try {
    const { email, otp } = req.body;

    const company = await Company.findOne({ where: { email } });

    if (!company || company.otp !== otp) {
      return response.error(req, res, { msgCode: 'INVALID_OTP', data: 'Invalid OTP or Email' }, 400);
    }

    // OTP Verified - You might want to clear the OTP here or mark as verified
    // company.otp = null;
    // await company.save();

    return response.success(req, res, { msgCode: 'OTP_VERIFIED', data: { verified: true } }, 200);

  } catch (err) {
    console.error('VERIFY OTP ERROR >>>', err);
    return response.error(req, res, { msgCode: 'OTP_VERIFICATION_FAILED', data: err.message }, 500);
  }
};

module.exports = {
  createCompany,
  companyLogin,
  verifyOtp
};
