const express = require("express");
const authService = require("../services/authService");
const { getAuditLogs } = require("../services/auditLogService");

const router = express.Router();

router.use(authService.protectOrApiKey, authService.allowedTo("admin"));
router.get("/", getAuditLogs);

module.exports = router;
