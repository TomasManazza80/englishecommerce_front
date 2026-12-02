const Sequelize = require("sequelize");
const db = require("../../dbconnection/db");

const PronunciationActivity = db.define("PronunciationActivity", {
  id: {
    type: Sequelize.INTEGER,
    autoIncrement: true,
    primaryKey: true,
  },
  title: {
    type: Sequelize.STRING,
    allowNull: false,
  },
  description: {
    type: Sequelize.TEXT,
  },
  assigned_date: {
    type: Sequelize.DATEONLY,
    allowNull: true,
  },
  price: {
    type: Sequelize.DECIMAL(10, 2),
    allowNull: false,
    defaultValue: 0,
  },
  is_pack: {
    type: Sequelize.BOOLEAN,
    allowNull: false,
    defaultValue: true,
  },
  pack_category: {
    type: Sequelize.STRING,
    allowNull: true,
    defaultValue: 'SPEAKING PRACTICE',
  },
}, {
  timestamps: true,
});

module.exports = PronunciationActivity;
