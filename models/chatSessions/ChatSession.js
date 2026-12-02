const { DataTypes } = require("sequelize");
const Sequelize = require("../../dbconnection/db");

const ChatSession = Sequelize.define("chat_session", {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true,
  },
  courseName: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  history: {
    type: DataTypes.JSON,
    defaultValue: [],
  }
}, {
  timestamps: true,
  tableName: 'chat_sessions'
});

module.exports = ChatSession;
