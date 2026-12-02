const { DataTypes } = require("sequelize");
const Sequelize = require("../../dbconnection/db");

const SiteVisit = Sequelize.define(
  "SiteVisit",
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    visitorKey: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    entryPath: {
      type: DataTypes.STRING,
      allowNull: true,
      defaultValue: "/",
    },
  },
  {
    timestamps: true,
    updatedAt: false,
    tableName: "site_visits",
  }
);

module.exports = SiteVisit;
