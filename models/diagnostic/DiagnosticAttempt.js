const { DataTypes } = require("sequelize");
const Sequelize = require("../../dbconnection/db");

const DiagnosticAttempt = Sequelize.define(
  "DiagnosticAttempt",
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    userId: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    leadName: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    leadEmail: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    leadWhatsapp: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    selfAssessedLevel: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    status: {
      type: DataTypes.ENUM("in_progress", "completed"),
      allowNull: false,
      defaultValue: "in_progress",
    },
    listeningDisabled: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    currentEstimatedScore: {
      type: DataTypes.FLOAT,
      allowNull: false,
      defaultValue: 2.0,
    },
    finalCefrLevel: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    skillScores: {
      type: DataTypes.JSON,
      allowNull: false,
      defaultValue: {},
      get() {
        const raw = this.getDataValue("skillScores");
        if (typeof raw === "string") {
          try {
            return JSON.parse(raw);
          } catch {
            return {};
          }
        }
        return raw && typeof raw === "object" ? raw : {};
      },
    },
    answers: {
      type: DataTypes.JSON,
      allowNull: false,
      defaultValue: [],
      get() {
        const raw = this.getDataValue("answers");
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
    askedQuestionIds: {
      type: DataTypes.JSON,
      allowNull: false,
      defaultValue: [],
      get() {
        const raw = this.getDataValue("askedQuestionIds");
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
    currentQuestionId: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    recommendedCourseId: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    completedAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    timestamps: true,
    tableName: "diagnostic_attempts",
  }
);

module.exports = DiagnosticAttempt;
