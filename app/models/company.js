module.exports = (sequelize, DataTypes) => {
  const Company = sequelize.define(
    "company",
    {
      id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
      },

      legal_company_name: {
        type: DataTypes.STRING,
        allowNull: true
      },

      trade_name: {
        type: DataTypes.STRING,
        allowNull: true
      },

      cin: {
        type: DataTypes.STRING,
        allowNull: true,
        // unique: true
      },

      pan: {
        type: DataTypes.STRING,
        allowNull: true,
        // unique: true
      },

      address: {
        type: DataTypes.TEXT,
        allowNull: true
      },

      country: {
        type: DataTypes.STRING,
        allowNull: true
      },

      industry_type: {
        type: DataTypes.STRING,
        allowNull: true
      },

      contact_person_name: {
        type: DataTypes.STRING,
        allowNull: true
      },

      email: {
        type: DataTypes.STRING,
        allowNull: true
        // validate: {
        //   isEmail: true
        // }
      },

      phone_no: {
        type: DataTypes.STRING, 
        allowNull: true
      },

      is_blocked: {
        type: DataTypes.BOOLEAN,
        allowNull: true
      },

      is_company_profile_completed: {
        type: DataTypes.BOOLEAN,
        defaultValue: false
      },

      company_status: {
        type: DataTypes.STRING,
        defaultValue: "Pending"
      }
    },
    {
      tableName: "company",
      timestamps: true,
      underscored: true,
      paranoid: true
    }
  );

//   Company.associate = (models) => {
//     Company.hasMany(models.company_image, {
//       foreignKey: "company_id",
//       as: "images"
//     });
//   };

  return Company;
};
