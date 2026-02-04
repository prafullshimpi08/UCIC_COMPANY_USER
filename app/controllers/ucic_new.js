const db = require('../models');
const { Op } = require('sequelize');
const response = require('../response');

// Generate UCIC code
async function generateUCIC() {
  const count = await db.UCICMaster.count();
  return 'UCIC' + (count + 1).toString().padStart(6, '0');
}

const listUcics = async (req, res) => {
  try {
    const ucics = await db.UCICMaster.findAll({
      include: [
        { model: db.IndividualMaster, as: 'individuals', include: [{ model: db.IndividualKYC, as: 'kycs' }] },
        { model: db.NonIndividualMaster, as: 'nonIndividuals', include: [{ model: db.NonIndividualKYC, as: 'kycs' }] },
        { model: db.UcicRoles, as: 'roles' },
        { model: db.LoanMaster, as: 'loans' }
      ]
    });

    // counts by customer type
    const individualCount = await db.UCICMaster.count({ where: { customer_type: 'INDIVIDUAL' } });
    const nonIndividualCount = await db.UCICMaster.count({ where: { customer_type: 'NON_INDIVIDUAL' } });
    const totalUcicCount = await db.UCICMaster.count();

    // enrich loans with role and kyc_flag (matched by application_id)
    const ucicsData = ucics.map(ucic => {
      const u = typeof ucic.toJSON === 'function' ? ucic.toJSON() : ucic;
      const roles = u.roles || [];
      u.loans = (u.loans || []).map(loan => {
        const matchedRole = roles.find(r => r.application_id === loan.application_id);
        return {
          ...loan,
          role: matchedRole ? matchedRole.role : null,
          kyc_flag: matchedRole ? matchedRole.kyc_flag : null
        };
      });
      return u;
    });

    return response.success(req, res, { msgCode: 'UCIC_LIST_FETCHED', data: { ucics: ucicsData, counts: { individualCount, nonIndividualCount, totalUcicCount } } }, 200);
  } catch (err) {
    console.error('LIST UCIC ERROR >>>', err);
    return response.error(req, res, { msgCode: 'UCIC_LIST_FETCH_FAILED', data: err.message }, 500);
  }
};

const createUcic = async (req, res) => {
  const transaction = await db.sequelize.transaction();
  try {
    const {
      customerType, fullName, dob, gender, mobile, email,
      orgName, contactPerson, pan, aadhaar, gst,
      applicationId, role, loanAmount, loanType
    } = req.body;

    let ucic;
    let kycFlag = 'NONE';

    if (!customerType) throw { msgCode: 'CUSTOMER_TYPE_REQUIRED', status: 400 };

    if (customerType === 'INDIVIDUAL') {
      const existingKyc = await db.IndividualKYC.findOne({
        where: { [Op.or]: [{ pan }, { aadhaar }] },
        include: [{ model: db.IndividualMaster }]
      });

      if (existingKyc && existingKyc.IndividualMaster) {
        ucic = await db.UCICMaster.findByPk(existingKyc.IndividualMaster.ucic_id);
        if (existingKyc.pan !== pan || existingKyc.aadhaar !== aadhaar) kycFlag = 'REVIEW';
        else kycFlag = 'APPROVED';
      } else {
        ucic = await db.UCICMaster.create({ ucic_code: await generateUCIC(), customer_type: customerType }, { transaction });
        const ind = await db.IndividualMaster.create({ ucic_id: ucic.ucic_id, full_name: fullName, dob, gender, mobile, email }, { transaction });
        await db.IndividualKYC.create({ individual_id: ind.individual_id, pan, aadhaar }, { transaction });
      }

    } else if (customerType === 'NON_INDIVIDUAL') {
      const existingKyc = await db.NonIndividualKYC.findOne({ where: { pan }, include: [{ model: db.NonIndividualMaster }] });

      if (existingKyc && existingKyc.NonIndividualMaster) {
        ucic = await db.UCICMaster.findByPk(existingKyc.NonIndividualMaster.ucic_id);
        kycFlag = 'APPROVED';
      } else {
        ucic = await db.UCICMaster.create({ ucic_code: await generateUCIC(), customer_type: customerType }, { transaction });
        const org = await db.NonIndividualMaster.create({ ucic_id: ucic.ucic_id, org_name: orgName, contact_person: contactPerson, mobile, email }, { transaction });
        await db.NonIndividualKYC.create({ non_individual_id: org.non_individual_id, pan, gst, document_type: 'PAN/GST' }, { transaction });
      }

    } else {
      throw { msgCode: 'INVALID_CUSTOMER_TYPE', status: 400 };
    }

    // create role
    await db.UcicRoles.create({ application_id: applicationId, ucic_id: ucic.ucic_id, role, kyc_flag: kycFlag }, { transaction });

    // create loan
    await db.LoanMaster.create({ ucic_id: ucic.ucic_id, application_id: applicationId, loan_amount: loanAmount, loan_type: loanType }, { transaction });

    await transaction.commit();

    const ucicData = await db.UCICMaster.findByPk(ucic.ucic_id, {
      include: [
        { model: db.IndividualMaster, as: 'individuals', include: [{ model: db.IndividualKYC, as: 'kycs' }] },
        { model: db.NonIndividualMaster, as: 'nonIndividuals', include: [{ model: db.NonIndividualKYC, as: 'kycs' }] },
        { model: db.UcicRoles, as: 'roles' },
        { model: db.LoanMaster, as: 'loans' }
      ]
    });

    return response.success(req, res, { msgCode: 'UCIC_CREATED', data: ucicData }, 201);

  } catch (err) {
    await transaction.rollback();
    console.error('CREATE UCIC ERROR >>>', err);
    return response.error(req, res, { msgCode: err.msgCode || 'UCIC_CREATE_FAILED', data: err.data || err.message }, err.status || 500);
  }
};

const getReviews = async (req, res) => {
  try {
    const reviews = await db.UcicRoles.findAll({
      where: { kyc_flag: 'REVIEW' },
      include: [
        { model: db.UCICMaster, include: [
          { model: db.IndividualMaster, as: 'individuals', include: [{ model: db.IndividualKYC, as: 'kycs' }] },
          { model: db.NonIndividualMaster, as: 'nonIndividuals', include: [{ model: db.NonIndividualKYC, as: 'kycs' }] }
        ]}
      ]
    });

    return response.success(req, res, { msgCode: 'REVIEWS_FETCHED', data: reviews }, 200);
  } catch (err) {
    console.error('GET REVIEWS ERROR >>>', err);
    return response.error(req, res, { msgCode: 'REVIEWS_FETCH_FAILED', data: err.message }, 500);
  }
};

const reviewAction = async (req, res) => {
  try {
    const role = await db.UcicRoles.findByPk(req.params.id);
    if (role) {
      role.kyc_flag = req.params.action === 'approve' ? 'APPROVED' : 'REJECTED';
      await role.save();
      return response.success(req, res, { msgCode: 'REVIEW_UPDATED', data: role }, 200);
    }
    throw { msgCode: 'ROLE_NOT_FOUND', status: 404 };
  } catch (err) {
    console.error('REVIEW ACTION ERROR >>>', err);
    return response.error(req, res, { msgCode: err.msgCode || 'REVIEW_ACTION_FAILED', data: err.message }, err.status || 500);
  }
};

const mergeUcic = async (req, res) => {
  try {
    const { oldUcicId, newUcicId } = req.body;
    const oldUcic = await db.UCICMaster.findByPk(oldUcicId);
    const newUcic = await db.UCICMaster.findByPk(newUcicId);

    if (oldUcic && newUcic) {
      await db.LoanMaster.update({ ucic_id: newUcicId }, { where: { ucic_id: oldUcicId } });
      await db.UcicRoles.update({ ucic_id: newUcicId }, { where: { ucic_id: oldUcicId } });
      await db.IndividualMaster.update({ ucic_id: newUcicId }, { where: { ucic_id: oldUcicId } });
      await db.NonIndividualMaster.update({ ucic_id: newUcicId }, { where: { ucic_id: oldUcicId } });
      oldUcic.status = 'INACTIVE';
      await oldUcic.save();
      return response.success(req, res, { msgCode: 'UCIC_MERGED', data: null }, 200);
    }

    throw { msgCode: 'UCIC_NOT_FOUND', status: 404 };
  } catch (err) {
    console.error('MERGE UCIC ERROR >>>', err);
    return response.error(req, res, { msgCode: err.msgCode || 'UCIC_MERGE_FAILED', data: err.message }, err.status || 500);
  }
};

module.exports = {
  listUcics,
  createUcic,
  getReviews,
  reviewAction,
  mergeUcic
};
