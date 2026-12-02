const { DataTypes } = require("sequelize");
const Sequelize = require("../../dbconnection/db");

const cmsText = Sequelize.define(
    "cmsText",
    {
        CmsTextId: {
            type: DataTypes.INTEGER,
            autoIncrement: true,
            primaryKey: true,
        },
        key: {
            type: DataTypes.STRING,
            allowNull: false,
            unique: true, // Example: 'home_hero_title'
        },
        value: {
            type: DataTypes.TEXT,
            allowNull: false,
        },
        section: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        activo: {
            type: DataTypes.BOOLEAN,
            defaultValue: true,
        }
    },
    {
        timestamps: true,
    }
);

module.exports = cmsText;
