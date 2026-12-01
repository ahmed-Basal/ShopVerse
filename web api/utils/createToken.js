const jwt = require("jsonwebtoken");

const createToken = (payload) =>
  jwt.sign({ userId: payload }, process.env.JWT_SECRET_KEY || process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRE_TIME || "90d",
  });

module.exports = createToken;
