const SENSITIVE_KEYS = new Set(["password", "token", "secret", "key", "stripeSecret"]);

function redactAuditMetadata(metadata) {
  if (!metadata || typeof metadata !== "object") return null;
  const clean = {};
  for (const [k, v] of Object.entries(metadata)) {
    if (SENSITIVE_KEYS.has(k.toLowerCase())) {
      clean[k] = "[REDACTED]";
    } else {
      clean[k] = v;
    }
  }
  return clean;
}

module.exports = { redactAuditMetadata };
