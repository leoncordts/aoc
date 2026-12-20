export const NETWORK_PROTOCOL_VERSION = 2;
const MAX_MESSAGE_BYTES = 256_000;
const TYPE_PATTERN = /^[A-Z][A-Z0-9_]{1,63}$/;
const ACTION_TYPES = new Set(['erholen', 'block', 'konter', 'std', 'allin']);
const STAT_TYPES = new Set(['tech', 'capital', 'influence', 'intrigue', 'sabotage', 'force']);
const CLIENT_TO_HOST_TYPES = new Set([
  'ACTION', 'ACTION_CANCEL', 'BARRIER_READY', 'CHAT_MESSAGE', 'CLASH_CONFIRM',
  'CLIENT_SQUAD_READY', 'DECK_SYNC', 'EP_SPENT',
  'HAND_SYNC', 'LOBBY_READY', 'MAP_VOTE', 'NODE_READY', 'SAFEHOUSE_FUNDING',
  'RECOVERY', 'TRADE_ACCEPT', 'TRADE_CANCEL', 'TRADE_OFFER',
]);

export function stampNetworkMessage(message, sender = 'unknown') {
  if (!message || typeof message !== 'object' || Array.isArray(message)) return null;
  return {
    ...message,
    _protocol: NETWORK_PROTOCOL_VERSION,
    _sentAt: Date.now(),
    _sender: String(sender || 'unknown').slice(0, 64),
  };
}

export function validateNetworkMessage(message, { allowLegacy = true } = {}) {
  if (!message || typeof message !== 'object' || Array.isArray(message)) return null;
  if (!TYPE_PATTERN.test(String(message.type || ''))) return null;
  if (!allowLegacy && message._protocol !== NETWORK_PROTOCOL_VERSION) return null;
  if (message._protocol !== undefined && message._protocol !== NETWORK_PROTOCOL_VERSION) return null;

  try {
    if (JSON.stringify(message).length > MAX_MESSAGE_BYTES) return null;
  } catch {
    return null;
  }

  if (message.type === 'CHAT_MESSAGE') {
    const payload = message.payload;
    if (!payload || typeof payload !== 'object') return null;
    return {
      ...message,
      payload: {
        ...payload,
        sender: String(payload.sender || 'AGENT').slice(0, 32),
        text: [...String(payload.text || '')]
          .filter(character => character.charCodeAt(0) >= 32 && character.charCodeAt(0) !== 127)
          .join('')
          .slice(0, 500),
      },
    };
  }

  if (message.type === 'ACTION') {
    if (!ACTION_TYPES.has(message.action)) return null;
    if (!STAT_TYPES.has(message.category)) return null;
    if (!['string', 'number'].includes(typeof message.cardId)) return null;
    if (message.tacticId !== undefined && message.tacticId !== null && !['string', 'number'].includes(typeof message.tacticId)) return null;
    if (message.card !== undefined || message.effObj !== undefined) return null;
    if (message.localAI) {
      if (!ACTION_TYPES.has(message.localAI.action)) return null;
      if (!['string', 'number'].includes(typeof message.localAI.cardId)) return null;
      if (message.localAI.card !== undefined || message.localAI.effObj !== undefined) return null;
    }
  }

  if (message.type === 'RECOVERY') {
    const energy = Number(message.energy);
    const nextEpoch = Number(message.nextEpoch);
    if (!Number.isFinite(energy) || energy < 0 || energy > 10) return null;
    if (!Number.isSafeInteger(nextEpoch) || nextEpoch < 1) return null;
    return { ...message, energy, nextEpoch };
  }

  if (['EP_SPENT', 'EP_GAIN', 'HP_LOST', 'COOP_CLASH_DAMAGE', 'COOP_AI_DAMAGE'].includes(message.type)) {
    const amount = Number(message.amount);
    if (!Number.isFinite(amount) || amount < 0 || amount > 1_000) return null;
    return { ...message, amount };
  }

  if (message.epoch !== undefined) {
    const epoch = Number(message.epoch);
    if (!Number.isSafeInteger(epoch) || epoch < 0) return null;
    return { ...message, epoch };
  }

  return message;
}

export function sendNetworkMessage(connection, message, sender) {
  if (!connection?.open) return false;
  const stamped = stampNetworkMessage(message, sender);
  if (!stamped) return false;
  connection.send(stamped);
  return true;
}

export function isClientMessageAllowed(message) {
  return Boolean(message && CLIENT_TO_HOST_TYPES.has(message.type));
}
