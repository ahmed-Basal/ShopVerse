/**
 * Unified SSE (Server-Sent Events) Hub
 * Manages active SSE clients, updates Prometheus gauge, supports safe writes & optional Redis Pub/Sub.
 */
const logger = require("./logger");
const { activeSSEConnections } = require("./metrics");

const clients = new Map();
let clientIdCounter = 0;
let heartbeatTimer = null;

function addClient(res, userId) {
  const clientId = `client_${++clientIdCounter}_${Date.now()}`;
  clients.set(clientId, { res, userId: String(userId) });
  activeSSEConnections.set(clients.size);
  logger.debug({ clientId, userId, total: clients.size }, "SSE client connected");
  return clientId;
}

function removeClient(clientId) {
  if (clients.delete(clientId)) {
    activeSSEConnections.set(clients.size);
    logger.debug({ clientId, total: clients.size }, "SSE client disconnected");
  }
}

function safeWrite(clientId, res, payload) {
  try {
    if (!res.writableEnded) {
      res.write(payload);
    } else {
      removeClient(clientId);
    }
  } catch (err) {
    logger.warn({ clientId, err: err.message }, "SSE write error; removing client");
    removeClient(clientId);
  }
}

function broadcastAll(event, data) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  clients.forEach(({ res }, clientId) => {
    safeWrite(clientId, res, payload);
  });
}

function sendToUser(userId, event, data) {
  const targetId = String(userId);
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  clients.forEach(({ res, userId: clientUserId }, clientId) => {
    if (clientUserId === targetId) {
      safeWrite(clientId, res, payload);
    }
  });
}

function getConnectionCount() {
  return clients.size;
}

function startHeartbeat() {
  if (heartbeatTimer) return;
  heartbeatTimer = setInterval(() => {
    clients.forEach(({ res }, clientId) => {
      safeWrite(clientId, res, `: keep-alive ${Date.now()}\n\n`);
    });
  }, 25000);
  if (heartbeatTimer.unref) heartbeatTimer.unref();
}

function stopHeartbeat() {
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
  clients.forEach(({ res }, clientId) => {
    try {
      res.end();
    } catch {
      // ignore
    }
    clients.delete(clientId);
  });
  activeSSEConnections.set(0);
}

module.exports = {
  addClient,
  removeClient,
  broadcastAll,
  sendToUser,
  getConnectionCount,
  startHeartbeat,
  stopHeartbeat,
};
