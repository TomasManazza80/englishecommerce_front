const { DataTypes } = require("sequelize");
const Sequelize = require("../../dbconnection/db");

const DiagnosticQuestion = Sequelize.define(
  "DiagnosticQuestion",
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    seedKey: {
      type: DataTypes.STRING,
      allowNull: false,
      unique: true,
    },
    level: {
      type: DataTypes.ENUM("A1", "A2", "B1", "B2", "C1"),
      allowNull: false,
    },
    difficultyScore: {
      type: DataTypes.FLOAT,
      allowNull: false,
      validate: {
        min: 1.0,
        max: 5.0,
      },
    },
    skill: {
      type: DataTypes.ENUM("grammar", "vocabulary", "reading", "listening"),
      allowNull: false,
    },
    contextText: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    prompt: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    options: {
      type: DataTypes.JSON,
      allowNull: false,
      defaultValue: [],
      get() {
        const raw = this.getDataValue("options");
        if (typeof raw === "string") {
          try {
            return JSON.parse(raw);
          } catch {
            return [];
          }
        }
        return Array.isArray(raw) ? raw : [];
      },
    },
    correctOptionId: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    didacticExplanation: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    isActive: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
    },
  },
  {
    timestamps: true,
    tableName: "diagnostic_questions",
  }
);

module.exports = DiagnosticQuestion;
