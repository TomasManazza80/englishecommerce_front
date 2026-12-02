const { DataTypes } = require("sequelize");
const Sequelize = require("../../dbconnection/db");

const Subcategory = Sequelize.define(
  "subcategory",
  {
    subcategoryId: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    subcategoryName: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    categoryId: {
      type: DataTypes.INTEGER,
      allowNull: false,
    }
  },
  {
    timestamps: true,
    paranoid: true,
  }
);

module.exports = Subcategory;
