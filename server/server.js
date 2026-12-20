const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const Module = require('node:module');
const net = require('node:net');
const path = require('node:path');
const vm = require('node:vm');
let { Chess } = require('chess.js');
let LargeBoardChess = null;
const geoip = require('geoip-lite');
const { WebSocketServer, WebSocket } = require('ws');

const port = Number(process.env.OPENBOARD_PORT || process.env.PORT || 3001);
const rooms = new Map();
const playersBySocket = new WeakMap();
const roomLifetimeMs = 30 * 60 * 1000;
const rematchRequestLifetimeMs = 60 * 1000;
const maxChatHistory = 100;
const maxChatMessageLength = 300;
const chatRateWindowMs = 10_000;
const chatRateLimit = 5;
const supabaseUrl = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || '';
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const accountRequestAttempts = new Map();
const socialRequestAttempts = new Map();
const accountRequestWindowMs = 15 * 60 * 1000;
const accountRequestLimits = new Map([
  ['/auth/signup', 10],
  ['/auth/username', 30],
  ['/auth/recover', 10],
  ['/auth/verify-recovery', 20],
]);
const trustProxy = process.env.OPENBOARD_TRUST_PROXY === 'true';
const socialRequestLimit = 120;
const allowedOrigins = (process.env.OPENBOARD_ALLOWED_ORIGINS || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
const standardPieceMovements = {
  p: { w: ['p'], b: ['p'] },
  n: { w: ['n'], b: ['n'] },
  b: { w: ['b'], b: ['b'] },
  r: { w: ['r'], b: ['r'] },
  q: { w: ['q'], b: ['q'] },
};
const standardStartingFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const movementTypes = new Set(['p', 'n', 'b', 'r', 'q']);
const replacementTypes = new Set(['p', 'n', 'b', 'r', 'q']);
const customMoveModes = new Set(['both', 'move', 'capture', 'attack']);
const maxOnlineCustomPieces = 64;
const maxOnlineStartingPieceIds = 324;

function boardFileLetter(file) {
  let value = file + 1;
  let name = '';
  while (value > 0) {
    value -= 1;
    name = String.fromCharCode(97 + (value % 26)) + name;
    value = Math.floor(value / 26);
  }
  return name;
}

function boardFileIndex(value) {
  const letters = String(value).match(/^[a-z]+/)?.[0] ?? '';
  if (!letters) return -1;
  let file = 0;
  for (const character of letters) file = file * 26 + character.charCodeAt(0) - 96;
  return file - 1;
}

function boardSquareRank(square) {
  const match = String(square).match(/^[a-z]+(\d+)$/);
  return match ? Number(match[1]) : NaN;
}

function parseBoardSquare(square, size) {
  const match = /^([a-z]+)(\d+)$/.exec(String(square));
  if (!match) return null;
  const file = boardFileIndex(match[1]);
  const rank = Number(match[2]);
  if (!Number.isInteger(file) || !Number.isInteger(rank)
    || file < 0 || file >= size || rank < 1 || rank > size) return null;
  return { file, rank };
}

function isChaosPresetVariant(variant) {
  return variant?.boardSize === 18 && Array.isArray(variant.customPieces)
    && variant.customPieces.length > 0
    && variant.customPieces.every((piece) => typeof piece.id === 'string' && piece.id.startsWith('chaos-'));
}

function createRoomEngine(size, fen = null) {
  if (size === 8) return new Chess(fen ?? standardStartingFen);
  if (!LargeBoardChess) throw new Error('The large-board rules engine is not loaded.');
  const engine = new LargeBoardChess(size);
  if (fen !== null && !engine.load(fen)) return null;
  return engine;
}

function roomBoardSize(room) {
  return room.boardSize || room.chess?.board().length || 8;
}

const projectileTypes = new Set(['arrow', 'bolt', 'cannonball', 'stone', 'flame', 'magic', 'arcane', 'laser']);
const projectileDirectionModes = new Set(['all', 'straight', 'diagonal', 'move', 'vectors']);
const serverPieceImagePattern = /^data:image\/(png|jpeg|webp|svg\+xml);base64,[a-z0-9+/=]+$/i;
const serverPieceImageUrlPattern = /^https?:\/\/[^\s]+$/i;
const serverPresetImagePattern = /^\.?\/?pieces\/(?:presets|White|Black)\/[a-z0-9_-]+\.png(?:\?v=\d+)?$/i;

function isServerPieceImage(value) {
  if (typeof value !== 'string' || !value || value.length > 200000) return false;
  return serverPieceImagePattern.test(value) || serverPieceImageUrlPattern.test(value)
    || serverPresetImagePattern.test(value);
}

function normalizeProjectileConfig(value) {
  if (value === true) {
    return { enabled: true, type: 'bolt', range: 3, directions: 'move', vectors: [], blocked: true, targets: 'any' };
  }
  if (!value || typeof value !== 'object' || value.enabled !== true) return null;
  const vectors = Array.isArray(value.vectors)
    ? value.vectors
      .filter((vector) => vector && Number.isInteger(vector.dx) && Number.isInteger(vector.dy)
        && Math.abs(vector.dx) <= 8 && Math.abs(vector.dy) <= 8 && (vector.dx !== 0 || vector.dy !== 0))
      .slice(0, 16)
      .map((vector) => ({ dx: vector.dx, dy: vector.dy }))
    : [];
  return {
    enabled: true,
    type: projectileTypes.has(value.type) ? value.type : 'bolt',
    range: Number.isInteger(value.range) && value.range >= 0 && value.range <= 20 ? value.range : 3,
    directions: projectileDirectionModes.has(value.directions) ? value.directions : 'move',
    vectors,
    blocked: value.blocked !== false,
    targets: value.targets === 'any' || ['p', 'n', 'b', 'r', 'q'].includes(value.targets) ? value.targets : 'any',
  };
}

function normalizeStudioMovement(value) {
  if (!value || typeof value !== 'object' || value.royal === true) return null;
  const captureMode = value.captureMode ?? 'both';
  if (!customMoveModes.has(captureMode)) return null;
  const isCompound = value.movementType === 'compound';
  const normalizeVectors = (vectors) => {
    if (!Array.isArray(vectors) || vectors.length > 288) return null;
    if (!isCompound && vectors.length < 1) return null;
    const normalized = [];
    const seen = new Set();
    for (const vector of vectors) {
      if (!vector || !Number.isInteger(vector.dx) || !Number.isInteger(vector.dy)
        || Math.abs(vector.dx) > 8 || Math.abs(vector.dy) > 8
        || (vector.dx === 0 && vector.dy === 0)
        || !customMoveModes.has(vector.mode ?? captureMode)) return null;
      const key = `${vector.dx},${vector.dy}`;
      if (seen.has(key)) return null;
      seen.add(key);
      normalized.push({ dx: vector.dx, dy: vector.dy, mode: vector.mode ?? captureMode });
    }
    return normalized;
  };
  let parts = null;
  if (isCompound) {
    if (!Array.isArray(value.parts) || value.parts.length < 1 || value.parts.length > 4) return null;
    parts = value.parts.map((part) => {
      if (!part || !['step', 'slide', 'leap'].includes(part.movementType)) return null;
      if (!Number.isInteger(part.range) || part.range < 1 || part.range > 8) return null;
      const vectors = normalizeVectors(part.vectors);
      if (!vectors) return null;
      return {
        movementType: part.movementType,
        range: part.range,
        jump: part.jump === true,
        ...(part.multiCapture === true ? { multiCapture: true } : {}),
        vectors,
      };
    });
    if (parts.some((entry) => !entry)) return null;
  } else {
    if (!['step', 'slide', 'leap'].includes(value.movementType)) return null;
    if (!Number.isInteger(value.range) || value.range < 1 || value.range > 8) return null;
  }
  const vectors = normalizeVectors(isCompound ? [] : value.vectors);
  if (!vectors) return null;
  return {
    vectors,
    movementType: value.movementType,
    ...(isCompound ? { parts } : {}),
    captureMode,
    range: isCompound ? 1 : value.range,
    mirror: value.mirror === true,
    jump: value.jump === true,
    promotion: value.promotion === true,
    projectile: normalizeProjectileConfig(value.projectile) ?? false,
    infection: value.infection === true,
    infectionArea: ['plus', 'diagonal'].includes(value.infectionArea) ? value.infectionArea : 'square',
    crush: value.crush === true,
  };
}

function studioForEngine(definition) {
  if (!definition?.studio) return null;
  const studio = definition.studio;
  const vectors = studio.movementType === 'compound' && Array.isArray(studio.parts)
    ? studio.parts.flatMap((part) => part.vectors ?? [])
    : studio.vectors ?? [];
  const forwardStep = vectors.some((vector) => vector.dx === 0 && vector.dy === 1
    && (vector.mode ?? studio.captureMode ?? 'both') !== 'capture');
  const pawnStep = studio.promotion === true || (definition.replaces === 'p' && forwardStep);
  return pawnStep ? { ...studio, pawnStep: true } : studio;
}

function normalizeOnlineVariant(value) {
  if (value === undefined) {
    return {
      boardSize: 8,
      noDraws: false,
      pieceMovements: structuredClone(standardPieceMovements),
      customPieces: [],
    };
  }
  if (!value || typeof value !== 'object' || ![8, 18].includes(value.boardSize)
    || typeof value.noDraws !== 'boolean'
    || !value.pieceMovements || typeof value.pieceMovements !== 'object'
    || !Array.isArray(value.customPieces) || value.customPieces.length > maxOnlineCustomPieces) return null;
  const chaosRoster = value.boardSize === 18 && value.customPieces.length > 0
    && value.customPieces.every((piece) => typeof piece?.id === 'string' && piece.id.startsWith('chaos-'));
  if (value.boardSize === 18 && !chaosRoster) return null;
  const pieceMovements = {};
  for (const type of movementTypes) {
    const sides = value.pieceMovements[type];
    if (!sides || typeof sides !== 'object') return null;
    pieceMovements[type] = {};
    for (const color of ['w', 'b']) {
      const movements = sides[color];
      if (!Array.isArray(movements) || movements.length < 1 || movements.length > 5
        || movements.some((movement) => !movementTypes.has(movement))
        || new Set(movements).size !== movements.length) return null;
      pieceMovements[type][color] = [...movements];
    }
  }
  const customPieces = [];
  const replacementKeys = new Set();
  const ids = new Set();
  for (const piece of value.customPieces) {
    if (!piece || typeof piece.id !== 'string' || piece.id.length < 1 || piece.id.length > 80
      || ids.has(piece.id) || typeof piece.name !== 'string' || piece.name.length < 1 || piece.name.length > 18
      || typeof piece.symbol !== 'string' || [...piece.symbol].length < 1 || [...piece.symbol].length > 4
      || !replacementTypes.has(piece.replaces) || !['both', 'w', 'b'].includes(piece.color)) return null;
    if (piece.directOnly !== undefined && typeof piece.directOnly !== 'boolean') return null;
    ids.add(piece.id);
    if (!piece.directOnly && !chaosRoster) {
      const colors = piece.color === 'both' ? ['w', 'b'] : [piece.color];
      for (const color of colors) {
        const key = `${piece.replaces}:${color}`;
        if (replacementKeys.has(key)) return null;
        replacementKeys.add(key);
      }
    }
    if (piece.studio !== undefined) {
      const studio = normalizeStudioMovement(piece.studio);
      if (!studio) return null;
      customPieces.push({
        id: piece.id,
        name: piece.name,
        symbol: piece.symbol,
        replaces: piece.replaces,
        color: piece.color,
        movements: Array.isArray(piece.movements) ? piece.movements.filter((item) => movementTypes.has(item)) : [piece.replaces],
        ...(piece.directOnly ? { directOnly: true } : {}),
        ...(isServerPieceImage(piece.image) ? { image: piece.image } : {}),
        ...(piece.images && typeof piece.images === 'object'
          && isServerPieceImage(piece.images.w) && isServerPieceImage(piece.images.b)
          ? { images: { w: piece.images.w, b: piece.images.b } }
          : {}),
        studio,
      });
    } else {
      if (piece.directOnly) return null;
      if (!Array.isArray(piece.movements) || piece.movements.length < 1 || piece.movements.length > 5
        || piece.movements.some((movement) => !movementTypes.has(movement))
        || new Set(piece.movements).size !== piece.movements.length) return null;
      customPieces.push({
        id: piece.id,
        name: piece.name,
        symbol: piece.symbol,
        replaces: piece.replaces,
        color: piece.color,
        movements: [...piece.movements],
        ...(isServerPieceImage(piece.image) ? { image: piece.image } : {}),
        ...(piece.images && typeof piece.images === 'object'
          && isServerPieceImage(piece.images.w) && isServerPieceImage(piece.images.b)
          ? { images: { w: piece.images.w, b: piece.images.b } }
          : {}),
      });
    }
  }
  const chaosRules = {
    ...(value.projectiles?.enabled === true ? { projectiles: { enabled: true } } : {}),
  };
  return {
    boardSize: value.boardSize,
    noDraws: value.noDraws,
    ...chaosRules,
    pieceMovements,
    customPieces,
  };
}

function normalizeStartingFen(value, size = 8) {
  if (value === undefined) return standardStartingFen;
  if (typeof value !== 'string' || value.length > (size === 8 ? 256 : 4096)) return null;
  let chess;
  try {
    chess = createRoomEngine(size, value);
    if (!chess && size === 8) chess = new Chess(value);
  } catch {
    return null;
  }
  if (!chess) return null;
  const board = chess.board();
  if (board.length !== size) return null;
  const kings = { w: [], b: [] };
  for (let row = 0; row < size; row += 1) {
    for (let file = 0; file < size; file += 1) {
      const piece = board[row][file];
      if (!piece) continue;
      const rank = size - row;
      if (piece.type === 'k') kings[piece.color].push({ file, rank });
      if (piece.type === 'p' && (rank === 1 || rank === size)) return null;
    }
  }
  if (!kings.w.length || !kings.b.length) return null;
  for (const whiteKing of kings.w) {
    for (const blackKing of kings.b) {
      if (Math.max(
        Math.abs(whiteKing.file - blackKing.file),
        Math.abs(whiteKing.rank - blackKing.rank),
      ) <= 1) return null;
    }
  }
  const fen = chess.fen();
  const [, turn, castling, enPassant] = fen.split(' ');
  const coreOffset = (size - 8) / 2;
  const castlingRights = {
    K: { color: 'w', side: 'k' },
    Q: { color: 'w', side: 'q' },
    k: { color: 'b', side: 'k' },
    q: { color: 'b', side: 'q' },
  };
  for (const right of castling) {
    if (right === '-') continue;
    const rights = castlingRights[right];
    if (!rights) return null;
    const rank = rights.color === 'w' ? 1 : size;
    const kingSquare = roomSquareName(coreOffset + 4, rank, size);
    const rookSquare = roomSquareName(coreOffset + (rights.side === 'k' ? 7 : 0), rank, size);
    const king = chess.get(kingSquare);
    const rook = chess.get(rookSquare);
    if (king?.type !== 'k' || king.color !== rights.color
      || rook?.type !== 'r' || rook.color !== rights.color) return null;
  }
  if (enPassant !== '-') {
    const target = parseBoardSquare(enPassant, size);
    if (!target) return null;
    const expectedRank = turn === 'w' ? size - 2 : 3;
    const capturedRank = turn === 'w' ? size - 3 : 4;
    const capturedPawn = chess.get(`${boardFileLetter(target.file)}${capturedRank}`);
    if (target.rank !== expectedRank || chess.get(enPassant)
      || capturedPawn?.type !== 'p' || capturedPawn.color !== (turn === 'w' ? 'b' : 'w')) return null;
  }
  const previousSideKings = turn === 'w' ? kings.b : kings.w;
  if (previousSideKings.some((king) => chess.is_attacked(
    roomSquareName(king.file, king.rank, size),
    turn,
  ))) return null;
  return fen;
}

function normalizeStartingPieceIds(value, initialFen, variant) {
  if (value === undefined) return {};
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || Object.keys(value).length > maxOnlineStartingPieceIds) return null;
  const size = variant.boardSize || 8;
  let chess;
  try {
    chess = createRoomEngine(size, initialFen);
    if (!chess && size === 8) chess = new Chess(initialFen);
  } catch {
    return null;
  }
  if (!chess) return null;
  const normalized = {};
  for (const [square, id] of Object.entries(value)) {
    if (!parseBoardSquare(square, size) || typeof id !== 'string' || id.length > 80) return null;
    const piece = chess.get(square);
    const definition = variant.customPieces.find((candidate) => candidate.id === id);
    if (!piece || !definition || (!definition.studio && definition.replaces !== piece.type)
      || (definition.color !== 'both' && definition.color !== piece.color)) return null;
    normalized[square] = id;
  }
  return normalized;
}

function publicRoomVariantLabel(variant, initialFen = standardStartingFen) {
  if (isChaosPresetVariant(variant)) {
    return `Chess Wars · 18×18${variant.noDraws ? ' · no draws' : ''}${variant.projectiles?.enabled ? ' · projectiles' : ''}`;
  }
  const pieceNames = [...new Set(variant.customPieces.map((piece) => piece.name.trim()).filter(Boolean))];
  const changedMovements = Object.entries(standardPieceMovements).filter(([piece, standardSides]) => (
    ['w', 'b'].some((color) => (
      JSON.stringify(variant.pieceMovements[piece][color]) !== JSON.stringify(standardSides[color])
    ))
  )).length;
  const hasCustomRules = variant.noDraws || changedMovements > 0 || variant.customPieces.length > 0
    || variant.projectiles?.enabled === true;
  const details = [];
  if (pieceNames.length) {
    const visibleNames = pieceNames.slice(0, 3);
    if (pieceNames.length > visibleNames.length) visibleNames.push(`+${pieceNames.length - visibleNames.length} more`);
    details.push(`${visibleNames.join(', ')} variant`);
  } else {
    details.push(hasCustomRules ? 'Custom rules' : 'Standard chess');
  }
  if (pieceNames.length && hasCustomRules) details.push('custom rules');
  if (changedMovements) details.push(`${changedMovements} movement rule${changedMovements === 1 ? '' : 's'} changed`);
  if (variant.noDraws) details.push('no draws');
  if (variant.customPieces.some((piece) => piece.studio?.infection === true)) details.push('infections');
  if (variant.projectiles?.enabled) details.push('projectiles');
  if (initialFen !== standardStartingFen) details.push('custom starting position');
  return details.join(' · ');
}

function configureRoomChess(room) {
  const size = room.variant.boardSize || 8;
  room.boardSize = size;
  if (size === 8) {
    room.chess = new Chess(room.initialFen);
  } else {
    room.chess = new LargeBoardChess(size);
    if (!room.chess.load(room.initialFen)) {
      throw new Error('The room starting position could not be loaded.');
    }
  }
  room.drawOfferBy = null;
  room.infectedSquares = new Set();
  room.customMovementBySquare = new Map();
  room.customPieceBySquare = new Map();
  room.chess.clearCustomMovements();
  const chaosPreset = isChaosPresetVariant(room.variant);
  if (typeof room.chess.setPawnStartRows === 'function') {
    room.chess.setPawnStartRows(chaosPreset && size === 18
      ? { w: size - 6, b: 5 }
      : { w: size - 2, b: 1 });
  }
  for (let rank = 1; rank <= size; rank += 1) {
    for (let file = 0; file < size; file += 1) {
      const square = roomSquareName(file, rank, size);
      const piece = room.chess.get(square);
      if (!piece || piece.type === 'k') continue;
      const explicitDefinition = room.variant.customPieces.find((candidate) => (
        candidate.id === room.initialPieceIds?.[square]
        && (candidate.color === 'both' || candidate.color === piece.color)
        && (candidate.studio || candidate.replaces === piece.type)
      ));
      const customDefinition = explicitDefinition ?? (chaosPreset ? null : room.variant.customPieces.find((candidate) => (
        !candidate.directOnly && candidate.replaces === piece.type
        && (candidate.color === 'both' || candidate.color === piece.color)
      )));
      if (customDefinition?.studio) {
        room.customPieceBySquare.set(square, customDefinition.id);
        room.chess.setCustomMovement(square, studioForEngine(customDefinition));
        continue;
      }
      const movements = customDefinition?.movements ?? room.variant.pieceMovements[piece.type]?.[piece.color] ?? [piece.type];
      const customMovement = movements[0] ?? piece.type;
      if (customDefinition) room.customPieceBySquare.set(square, customDefinition.id);
      else if (movements.length !== 1 || customMovement !== piece.type) {
        room.customMovementBySquare.set(square, { original: piece.type, movements });
      }
      if (customMovement !== piece.type) {
        room.chess.remove(square);
        room.chess.put({ type: customMovement, color: piece.color }, square);
      }
    }
  }
}

function roomSquareName(file, rank, size = 8) {
  if (!Number.isInteger(file) || !Number.isInteger(rank)
    || file < 0 || rank < 1 || file >= size || rank > size) return '';
  return `${boardFileLetter(file)}${rank}`;
}

function roomAdjacentSquares(square, size = 8) {
  const file = boardFileIndex(square);
  const rank = boardSquareRank(square);
  const squares = [];
  for (const dx of [-1, 0, 1]) {
    for (const dy of [-1, 0, 1]) {
      if (dx === 0 && dy === 0) continue;
      const neighbor = roomSquareName(file + dx, rank + dy, size);
      if (neighbor) squares.push(neighbor);
    }
  }
  return squares;
}

function roomReapplyStudioMovements(room) {
  room.chess.clearCustomMovements();
  for (const [square, id] of room.customPieceBySquare) {
    const definition = room.variant.customPieces.find((candidate) => candidate.id === id);
    if (definition?.studio) room.chess.setCustomMovement(square, studioForEngine(definition));
  }
}

function roomPassTurn(room) {
  const parts = room.chess.fen().split(' ');
  parts[1] = parts[1] === 'w' ? 'b' : 'w';
  parts[3] = '-';
  room.chess.load(parts.join(' '));
  roomReapplyStudioMovements(room);
}

function roomApplyInfections(room, color, square, definition = null) {
  if (definition?.studio?.infection !== true) return;
  const size = roomBoardSize(room);
  const area = definition?.studio?.infectionArea;
  const neighbors = area === 'plus'
    ? roomOrthogonalSquares(square, size)
    : area === 'diagonal' ? roomDiagonalSquares(square, size) : roomAdjacentSquares(square, size);
  for (const neighbor of neighbors) {
    const target = room.chess.get(neighbor);
    if (!target || target.color === color || target.type === 'k') continue;
    room.chess.remove(neighbor);
    room.chess.put({ type: target.type, color }, neighbor);
    room.infectedSquares.add(neighbor);
  }
}

function roomOrthogonalSquares(square, size = 8) {
  const file = boardFileIndex(square);
  const rank = boardSquareRank(square);
  const squares = [];
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const neighbor = roomSquareName(file + dx, rank + dy, size);
    if (neighbor) squares.push(neighbor);
  }
  return squares;
}

function roomDiagonalSquares(square, size = 8) {
  const file = boardFileIndex(square);
  const rank = boardSquareRank(square);
  const squares = [];
  for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const neighbor = roomSquareName(file + dx, rank + dy, size);
    if (neighbor) squares.push(neighbor);
  }
  return squares;
}

// Anvil slam: a capture destroys enemy pieces directly next to the victim on
// the same rank or file. Kings are never crushed.
function roomApplyCrush(room, color, square, definition = null) {
  if (definition?.studio?.crush !== true) return;
  const size = roomBoardSize(room);
  for (const neighbor of roomOrthogonalSquares(square, size)) {
    const target = room.chess.get(neighbor);
    if (!target || target.color === color || target.type === 'k') continue;
    room.chess.remove(neighbor);
    room.customMovementBySquare.delete(neighbor);
    room.customPieceBySquare.delete(neighbor);
  }
}

function roomProjectileTargets(room, square) {
  const targets = new Set();
  const piece = room.chess.get(square);
  const definition = room.variant.customPieces.find((candidate) => candidate.id === room.customPieceBySquare.get(square));
  const studio = definition?.studio;
  const config = normalizeProjectileConfig(studio?.projectile);
  if (!piece || !studio || !config) return targets;
  const boardSize = room.chess.board().length;
  const range = config.range === 0 ? boardSize : Math.max(1, Math.min(config.range, boardSize));
  const file = boardFileIndex(square);
  const rank = boardSquareRank(square);
  const directions = [];
  const addDirection = (dx, dy) => {
    const stepRank = studio.mirror && piece.color === 'b' ? -dy : dy;
    if (!directions.some((entry) => entry.dx === dx && entry.dy === stepRank)) {
      directions.push({ dx, dy: stepRank });
    }
  };
  const straight = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const diagonal = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  if (config.directions === 'straight') straight.forEach(([dx, dy]) => addDirection(dx, dy));
  else if (config.directions === 'diagonal') diagonal.forEach(([dx, dy]) => addDirection(dx, dy));
  else if (config.directions === 'all') [...straight, ...diagonal].forEach(([dx, dy]) => addDirection(dx, dy));
  else if (config.directions === 'vectors') config.vectors.forEach((vector) => addDirection(vector.dx, vector.dy));
  else {
    const partsList = studio.movementType === 'compound' && Array.isArray(studio.parts)
      ? studio.parts.flatMap((part) => part.vectors.map((vector) => ({ ...vector, slide: part.movementType === 'slide' })))
      : studio.vectors.map((vector) => ({ ...vector, slide: studio.movementType === 'slide' }));
    for (const vector of partsList) {
      const mode = vector.mode ?? studio.captureMode ?? 'both';
      if (mode === 'move') continue;
      let dx = vector.dx;
      let dy = vector.dy;
      if (vector.slide) {
        let a = Math.abs(dx);
        let b = Math.abs(dy);
        while (b) [a, b] = [b, a % b];
        const divisor = a || 1;
        dx /= divisor;
        dy /= divisor;
      }
      addDirection(dx, dy);
    }
  }
  for (const direction of directions) {
    for (let distance = 1; distance <= range; distance += 1) {
      const target = roomSquareName(file + direction.dx * distance, rank + direction.dy * distance, boardSize);
      if (!target) break;
      const occupant = room.chess.get(target);
      if (!occupant) continue;
      if (occupant.color === piece.color) {
        if (config.blocked) break;
        continue;
      }
      if (occupant.type === 'k') break;
      if (config.targets !== 'any' && occupant.type !== config.targets) {
        if (config.blocked) break;
        continue;
      }
      targets.add(target);
      if (config.blocked) break;
    }
  }
  return targets;
}

function roomPatternAttacks(room, from, to, color, pattern) {
  const fileOf = (square) => boardFileIndex(square);
  const rankOf = (square) => boardSquareRank(square);
  const dx = fileOf(to) - fileOf(from);
  const dy = rankOf(to) - rankOf(from);
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (pattern === 'p') return absX === 1 && dy === (color === 'w' ? 1 : -1);
  if (pattern === 'n') return (absX === 1 && absY === 2) || (absX === 2 && absY === 1);
  if (pattern === 'k') return Math.max(absX, absY) === 1;
  const diagonal = absX === absY && absX > 0;
  const straight = (dx === 0) !== (dy === 0);
  if (pattern === 'b' && !diagonal) return false;
  if (pattern === 'r' && !straight) return false;
  if (pattern === 'q' && !diagonal && !straight) return false;
  if (!['q', 'r', 'b'].includes(pattern)) return false;
  const stepX = Math.sign(dx);
  const stepY = Math.sign(dy);
  let file = fileOf(from) + stepX;
  let rank = rankOf(from) + stepY;
  while (file !== fileOf(to) || rank !== rankOf(to)) {
    if (room.chess.get(`${boardFileLetter(file)}${rank}`)) return false;
    file += stepX;
    rank += stepY;
  }
  return true;
}

function roomSquareAttacked(room, square, attackerColor) {
  if (room.chess.is_attacked(square, attackerColor)) return true;
  const board = room.chess.board();
  const size = board.length;
  for (let rank = 0; rank < size; rank += 1) {
    for (let file = 0; file < size; file += 1) {
      const piece = board[rank][file];
      if (!piece || piece.color !== attackerColor) continue;
      const from = roomSquareName(file, size - rank, size);
      const id = room.customPieceBySquare.get(from);
      const definition = room.variant.customPieces.find((candidate) => candidate.id === id);
      if (definition?.studio) continue;
      const patterns = definition?.movements ?? room.customMovementBySquare.get(from)?.movements ?? [piece.type];
      if (patterns.some((pattern) => roomPatternAttacks(room, from, square, piece.color, pattern))) return true;
    }
  }
  return false;
}

function roomIsInCheck(room, color) {
  const board = room.chess.board();
  const size = board.length;
  const kingSquares = [];
  for (let rank = 0; rank < size; rank += 1) {
    for (let file = 0; file < size; file += 1) {
      if (board[rank][file]?.type === 'k' && board[rank][file].color === color) {
        kingSquares.push(roomSquareName(file, size - rank, size));
      }
    }
  }
  return kingSquares.length === 0 || kingSquares.some((square) => roomSquareAttacked(
    room,
    square,
    color === 'w' ? 'b' : 'w',
  ));
}

function roomEngineMove(room, from, to, promotion) {
  const size = roomBoardSize(room);
  if (size === 8) {
    return room.chess.move({ from, to, ...(promotion ? { promotion } : {}) });
  }
  const candidates = room.chess.moves({ square: from, verbose: true });
  const candidate = candidates.find((entry) => entry.to === to
    && (promotion ? (entry.promotion ?? 'q') === promotion : !entry.promotion || entry.promotion === 'q'));
  return candidate ? room.chess.move(candidate) : null;
}

function makeRoomMove(room, from, to, promotion, simulate = false, customPromotionId = null) {
  const size = roomBoardSize(room);
  const piece = room.chess.get(from);
  if (!piece || room.chess.get(to)?.type === 'k') return null;
  const movementSnapshot = new Map(room.customMovementBySquare);
  const pieceSnapshot = new Map(room.customPieceBySquare);
  const customId = room.customPieceBySquare.get(from);
  const customDefinition = room.variant.customPieces.find((candidate) => candidate.id === customId);
  const identity = room.customMovementBySquare.get(from);
  const pawnIdentity = piece.type === 'p' || identity?.original === 'p'
    || customDefinition?.replaces === 'p' || customDefinition?.studio?.promotion === true;
  const patterns = customDefinition?.studio
    ? [piece.type]
    : customDefinition?.movements ?? identity?.movements ?? [piece.type];
  const originalType = piece.type;
  let move = null;
  for (const pattern of patterns) {
    if (pattern !== originalType) {
      room.chess.remove(from);
      room.chess.put({ type: pattern, color: piece.color }, from);
    }
    try {
      move = roomEngineMove(room, from, to, promotion);
    } catch {
      move = null;
    }
    if (move) break;
    if (pattern !== originalType) {
      room.chess.remove(from);
      room.chess.put(piece, from);
    }
  }
  if (!move) return null;

  const capturedFile = move.to.match(/^[a-z]+/)[0];
  const capturedRank = move.from.slice(move.from.match(/[0-9]/).index);
  const capturedSquare = move.flags.includes('e') ? `${capturedFile}${capturedRank}` : move.to;
  room.customMovementBySquare.delete(capturedSquare);
  room.customPieceBySquare.delete(capturedSquare);
  for (const extraSquare of move.multiCaptures ?? []) {
    room.customMovementBySquare.delete(extraSquare);
    room.customPieceBySquare.delete(extraSquare);
  }
  const movingIdentity = room.customMovementBySquare.get(from);
  room.customMovementBySquare.delete(from);
  room.customMovementBySquare.delete(to);
  if (movingIdentity) room.customMovementBySquare.set(to, movingIdentity);
  const movingCustomId = room.customPieceBySquare.get(from);
  room.customPieceBySquare.delete(from);
  room.customPieceBySquare.delete(to);
  if (movingCustomId) room.customPieceBySquare.set(to, movingCustomId);

  const destinationRank = boardSquareRank(to);
  const reachesPromotionRank = destinationRank === (piece.color === 'w' ? size : 1);
  const customPromotionDefinition = pawnIdentity && reachesPromotionRank && isChaosPresetVariant(room.variant)
    ? room.variant.customPieces.find((candidate) => candidate.id === customPromotionId
      && candidate.studio && ['n', 'b', 'r', 'q'].includes(candidate.replaces)
      && (candidate.color === 'both' || candidate.color === piece.color))
    : null;
  if (pawnIdentity && reachesPromotionRank) {
    const promotedType = customPromotionDefinition
      ? customPromotionDefinition.replaces
      : (move.promotion || promotion || 'q');
    room.chess.remove(to);
    room.chess.put({ type: promotedType, color: piece.color }, to);
    room.customMovementBySquare.delete(to);
    room.customPieceBySquare.delete(to);
    if (customPromotionDefinition) {
      room.customPieceBySquare.set(to, customPromotionDefinition.id);
      if (customPromotionDefinition.studio) {
        room.chess.setCustomMovement(to, studioForEngine(customPromotionDefinition));
      }
      move.customPromotionId = customPromotionDefinition.id;
    }
    move.promotion = promotedType;
  }
  if (move.flags.includes('k') || move.flags.includes('q')) {
    const kingSide = move.flags.includes('k');
    const coreOffset = (size - 8) / 2;
    const rank = piece.color === 'w' ? 1 : size;
    const rookFrom = roomSquareName(coreOffset + (kingSide ? 7 : 0), rank, size);
    const rookTo = roomSquareName(coreOffset + (kingSide ? 5 : 3), rank, size);
    const rookMovement = room.customMovementBySquare.get(rookFrom);
    room.customMovementBySquare.delete(rookFrom);
    if (rookMovement) room.customMovementBySquare.set(rookTo, rookMovement);
    const rookId = room.customPieceBySquare.get(rookFrom);
    room.customPieceBySquare.delete(rookFrom);
    if (rookId) room.customPieceBySquare.set(rookTo, rookId);
  }
  if (roomIsInCheck(room, piece.color)) {
    room.chess.undo();
    room.customMovementBySquare = movementSnapshot;
    room.customPieceBySquare = pieceSnapshot;
    return null;
  }
  if (!simulate) {
    room.infectedSquares = new Set();
    if (move.captured) {
      roomApplyCrush(room, piece.color, move.to, customDefinition);
      roomApplyInfections(room, piece.color, move.to, customDefinition);
    }
  }
  return move;
}

function isRoomGameOver(room) {
  return roomIsCheckmate(room) || roomIsStalemate(room)
    || (!room.variant.noDraws && (
      Number(room.chess.fen().split(' ')[4]) >= 100
      || room.chess.in_threefold_repetition()
      || (!roomHasCustomMaterial(room) && room.chess.insufficient_material())
    ));
}

function roomHasCustomMaterial(room) {
  return room.customMovementBySquare.size > 0 || room.customPieceBySquare.size > 0;
}

function roomHasLegalMove(room) {
  const board = room.chess.board();
  const size = board.length;
  for (let rank = 0; rank < size; rank += 1) {
    for (let file = 0; file < size; file += 1) {
      const piece = board[rank][file];
      if (!piece || piece.color !== room.chess.turn()) continue;
      const from = roomSquareName(file, size - rank, size);
      const originalPiece = piece;
      const customId = room.customPieceBySquare.get(from);
      const definition = room.variant.customPieces.find((candidate) => candidate.id === customId);
      const patterns = definition?.studio
        ? [piece.type]
        : definition?.movements ?? room.customMovementBySquare.get(from)?.movements ?? [piece.type];
      for (const pattern of patterns) {
        if (pattern !== originalPiece.type) {
          room.chess.remove(from);
          room.chess.put({ type: pattern, color: originalPiece.color }, from);
        }
        const candidates = room.chess.moves({ square: from, verbose: true });
        if (pattern !== originalPiece.type) {
          room.chess.remove(from);
          room.chess.put(originalPiece, from);
        }
        for (const candidate of candidates) {
          if (room.chess.get(candidate.to)?.type === 'k') continue;
          const movementSnapshot = new Map(room.customMovementBySquare);
          const pieceSnapshot = new Map(room.customPieceBySquare);
          const played = makeRoomMove(room, candidate.from, candidate.to, candidate.promotion, true);
          if (!played) continue;
          room.chess.undo();
          room.customMovementBySquare = movementSnapshot;
          room.customPieceBySquare = pieceSnapshot;
          return true;
        }
      }
    }
  }
  return false;
}

function roomIsCheckmate(room) {
  return roomIsInCheck(room, room.chess.turn()) && !roomHasLegalMove(room);
}

function roomIsStalemate(room) {
  return !roomIsInCheck(room, room.chess.turn()) && !roomHasLegalMove(room);
}

function roomTermination(room) {
  if (roomIsCheckmate(room)) return 'checkmate';
  if (roomIsStalemate(room)) return 'stalemate';
  if (room.chess.in_threefold_repetition()) return 'threefold';
  if (Number(room.chess.fen().split(' ')[4]) >= 100) return 'fiftyMove';
  if (!roomHasCustomMaterial(room) && room.chess.insufficient_material()) return 'insufficient';
  return 'draw';
}

function pgnWithVariantMetadata(room) {
  const pgn = room.chess.pgn();
  const variant = room.variant;
  const isCustomVariant = variant.noDraws
    || variant.customPieces.length > 0
    || Object.entries(standardPieceMovements).some(([piece, standardSides]) => (
      ['w', 'b'].some((color) => (
        JSON.stringify(variant.pieceMovements[piece][color]) !== JSON.stringify(standardSides[color])
      ))
    ));
  const headers = [];
  if (isCustomVariant) {
    headers.push(`[OpenboardVariant "${encodeURIComponent(JSON.stringify(variant))}"]`);
  }
  if (Object.keys(room.initialPieceIds).length) {
    headers.push(`[OpenboardPieceIds "${encodeURIComponent(JSON.stringify(room.initialPieceIds))}"]`);
  }
  if (!headers.length) return pgn;
  const separator = pgn.search(/\r?\n\r?\n/);
  if (separator < 0) return `${headers.join('\n')}\n\n${pgn}`;
  const headerEnd = pgn.indexOf('\n', separator) < 0 ? pgn.length : separator;
  return `${pgn.slice(0, headerEnd)}\n${headers.join('\n')}${pgn.slice(headerEnd)}`;
}

function roomPosition(room) {
  return {
    gameId: room.gameId,
    initialFen: room.initialFen,
    initialPieceIds: room.initialPieceIds,
    fen: room.chess.fen(),
    infected: [...(room.infectedSquares ?? [])],
    pgn: room.chess.pgn(),
    moves: room.chess.history({ verbose: true }).map(({ from, to, promotion, customPromotionId }) => ({
      from,
      to,
      ...(promotion ? { promotion } : {}),
      ...(customPromotionId ? { customPromotionId } : {}),
    })),
    actions: Array.isArray(room.actionLog) ? structuredClone(room.actionLog) : [],
    variant: room.variant,
    gameOver: room.gameEnded,
    ...(room.gameEnded ? {
      termination: room.termination,
      whiteScore: room.resultWhiteScore,
    } : {}),
  };
}

function roomPieceCount(fen) {
  if (typeof fen !== 'string') return 0;
  return (fen.split(' ')[0].match(/[a-zA-Z]/g) || []).length;
}

function normalizeRoomMetadata(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const metadata = {};
  for (const key of ['chessType', 'modeId', 'modeName', 'chessTypeLabel']) {
    if (typeof value[key] === 'string' && value[key].trim()) metadata[key] = value[key].trim().slice(0, 80);
  }
  const timeControl = Number(value.timeControl);
  if (Number.isFinite(timeControl)) metadata.timeControl = Math.max(0, Math.min(3600, Math.round(timeControl)));
  return metadata;
}

function onlineGamePersistPayload(room) {
  const size = roomBoardSize(room);
  const position = roomPosition(room);
  const whiteId = room.players.w.accountId;
  const blackId = room.players.b.accountId || null;
  const score = room.gameEnded ? room.resultWhiteScore : null;
  const status = room.gameEnded ? 'completed' : 'active';
  const salt = room.metadata?.salt || null;
  return {
    id: room.gameId,
    roomCode: room.code,
    whiteId,
    blackId,
    status,
    variant: room.variant,
    initialFen: room.initialFen,
    initialPieceIds: room.initialPieceIds,
    currentFen: position.fen,
    moves: position.moves,
    turn: position.turn || room.chess.turn(),
    clocks: room.clocks || {},
    metadata: {
      ...(room.metadata || {}),
      chessType: room.metadata?.chessType
        || (isChaosPresetVariant(room.variant) || size !== 8 ? 'war-conquest' : 'normal-chess'),
      modeId: room.metadata?.modeId
        || (isChaosPresetVariant(room.variant) ? 'war-conquest' : size !== 8 ? 'custom' : 'normal-chess'),
      modeName: room.metadata?.modeName
        || (isChaosPresetVariant(room.variant) ? 'Chess Wars' : size !== 8 ? 'Custom' : 'Standard'),
      chessTypeLabel: room.metadata?.chessTypeLabel
        || (isChaosPresetVariant(room.variant) ? 'Chess Wars' : size !== 8 ? 'Custom Chess' : 'Normal Chess'),
      boardSize: size,
      pieceCount: roomPieceCount(room.initialFen),
      timeControl: Number(room.metadata?.timeControl ?? room.timeControl) || 0,
      rulesVersion: 'openboard-rules-v1',
      variantLabel: publicRoomVariantLabel(room.variant, room.initialFen),
      pgn: pgnWithVariantMetadata(room),
      whiteUsername: room.players.w.name,
      blackUsername: blackId ? room.players.b.name : null,
      whiteCountryCode: room.players.w.countryCode || null,
      blackCountryCode: blackId ? room.players.b.countryCode || null : null,
      infected: [...(room.infectedSquares || [])],
      actions: Array.isArray(room.actionLog) ? room.actionLog : [],
      ...(room.isPublic ? { isPublic: true } : {}),
      ...(room.lastMoveAt ? { lastMoveAt: new Date(room.lastMoveAt).toISOString() } : {}),
    },
    result: room.gameEnded ? (score === 1 ? '1-0' : score === 0 ? '0-1' : '1/2-1/2') : null,
    termination: room.gameEnded ? room.termination : null,
    winnerId: room.gameEnded ? (score === 1 ? whiteId : score === 0 ? blackId : null) : null,
    plyCount: Array.isArray(room.actionLog) && room.actionLog.length
      ? room.actionLog.length
      : room.chess.history().length,
    lastMoveAt: room.lastMoveAt ? new Date(room.lastMoveAt).toISOString() : null,
    ...(Number.isInteger(room.dbVersion) ? { expectedVersion: room.dbVersion } : {}),
  };
}

async function persistRoomSession(room) {
  if (!room?.players?.w?.accountId || !supabaseUrl || !supabaseServiceRoleKey) return null;
  const payload = onlineGamePersistPayload(room);
  try {
    const saved = await callSocialRpc('openboard_save_online_game', {
      p_user_id: room.players.w.accountId,
      p_game: payload,
    });
    if (saved?.id) {
      if (Number.isInteger(saved.version)) room.dbVersion = saved.version;
      return saved;
    }
  } catch (error) {
    console.error(`Could not persist online game ${room.gameId}:`, error.message);
  }
  return null;
}

async function loadSavedOnlineGame(accountId, { gameId = null, roomCode = null } = {}) {
  if (!accountId || !supabaseUrl || !supabaseServiceRoleKey) return null;
  try {
    const games = await callSocialRpc('openboard_load_online_games', { p_user_id: accountId });
    if (!Array.isArray(games)) return null;
    const normalizedCode = typeof roomCode === 'string' ? roomCode.trim().toUpperCase() : '';
    return games.find((game) => (
      game && game.status === 'active'
      && ((gameId && game.id === gameId) || (normalizedCode && String(game.roomCode || '').toUpperCase() === normalizedCode))
      && (game.whiteId === accountId || game.blackId === accountId)
    )) || null;
  } catch (error) {
    console.error('Could not load a saved online game:', error.message);
    return null;
  }
}

function savedGameVariant(value) {
  return normalizeOnlineVariant(value) || {
    boardSize: 8,
    noDraws: false,
    pieceMovements: structuredClone(standardPieceMovements),
    customPieces: [],
  };
}

function replaySavedAction(room, action) {
  if (!action || typeof action !== 'object') return false;
  if (action.type === 'shot') {
    if (typeof action.from !== 'string' || typeof action.to !== 'string') return false;
    const victim = room.chess.get(action.to);
    if (!victim || victim.type === 'k') return false;
    const shooterDefinition = room.variant.customPieces.find((candidate) => (
      candidate.id === room.customPieceBySquare.get(action.from)
    ));
    const shooterColor = room.chess.turn();
    room.chess.remove(action.to);
    room.customMovementBySquare.delete(action.to);
    room.customPieceBySquare.delete(action.to);
    roomApplyCrush(room, shooterColor, action.to, shooterDefinition);
    room.infectedSquares = new Set();
    roomPassTurn(room);
    return true;
  }
  if (typeof action.from !== 'string' || typeof action.to !== 'string') return false;
  const move = makeRoomMove(room, action.from, action.to, action.promotion, false, action.customPromotionId ?? null);
  if (!move) return false;
  if (isRoomGameOver(room)) {
    room.gameEnded = true;
    room.termination = roomTermination(room);
    room.resultWhiteScore = roomIsCheckmate(room) || (roomIsStalemate(room) && room.variant.noDraws)
      ? room.chess.turn() === 'w' ? 0 : 1
      : 0.5;
  }
  return true;
}

async function restoreRoomFromSavedGame(identity, { roomCode = '', gameId = null } = {}) {
  const saved = await loadSavedOnlineGame(identity.id, { gameId, roomCode });
  if (!saved) return null;
  const variant = savedGameVariant(saved.variant);
  const size = variant.boardSize || 8;
  const initialFen = normalizeStartingFen(saved.initialFen || standardStartingFen, size) || standardStartingFen;
  const initialPieceIds = normalizeStartingPieceIds(saved.initialPieceIds || {}, initialFen, variant) || {};
  const metadata = saved.metadata && typeof saved.metadata === 'object' ? saved.metadata : {};
  const otherColor = saved.whiteId === identity.id ? 'b' : 'w';
  const ownerColor = saved.whiteId === identity.id ? 'w' : 'b';
  const makePlayer = (color) => {
    const id = color === 'w' ? saved.whiteId : saved.blackId;
    const isOwner = color === ownerColor;
    return {
      socket: null,
      name: color === 'w'
        ? (saved.whiteUsername || metadata.whiteUsername || 'White')
        : (saved.blackUsername || metadata.blackUsername || 'Black'),
      countryCode: color === 'w' ? metadata.whiteCountryCode || null : metadata.blackCountryCode || null,
      accountId: id || null,
      onlineElo: null,
      onlineGames: null,
      onlineChaosElo: null,
      onlineChaosGames: null,
    };
  };
  const room = {
    code: String(saved.roomCode || roomCode || '').trim().toUpperCase(),
    lobbyName: metadata.lobbyName || 'Saved game',
    isPublic: false,
    passwordSalt: null,
    passwordHash: null,
    gameId: saved.id,
    variant,
    initialFen,
    initialPieceIds,
    chess: null,
    customMovementBySquare: new Map(),
    customPieceBySquare: new Map(),
    players: { w: makePlayer('w'), b: makePlayer('b') },
    spectators: new Set(),
    playerChat: [],
    spectatorChat: [],
    gameEnded: false,
    termination: null,
    resultWhiteScore: null,
    drawOfferBy: null,
    rematch: null,
    ratingSettlementStarted: false,
    metadata,
    actionLog: Array.isArray(metadata.actions) ? structuredClone(metadata.actions) : [],
    lastMoveAt: saved.lastMoveAt ? new Date(saved.lastMoveAt).getTime() : null,
    clocks: saved.clocks || {},
    dbVersion: Number.isInteger(saved.version) ? saved.version : undefined,
    expiresAt: Date.now() + roomLifetimeMs,
  };
  configureRoomChess(room);
  const actions = room.actionLog.length
    ? room.actionLog
    : (Array.isArray(saved.moves) ? saved.moves.map((move) => ({ type: 'move', ...move })) : []);
  for (const action of actions) replaySavedAction(room, action);
  if (saved.currentFen && room.chess.fen() !== saved.currentFen && !actions.length) {
    try {
      if (size === 8) room.chess = new Chess(saved.currentFen);
      else if (room.chess.load(saved.currentFen)) { /* loaded */ }
      roomReapplyStudioMovements(room);
    } catch {
      console.error(`Could not restore the saved position for game ${saved.id}.`);
    }
  }
  if (room.code) rooms.set(room.code, room);
  return room;
}

function roomPlayerProfiles(room) {
  const profiles = {};
  for (const color of ['w', 'b']) {
    const player = room.players[color];
    if (!player.accountId) continue;
    profiles[color] = {
      id: player.accountId,
      username: player.name,
      countryCode: player.countryCode || null,
      onlineElo: Number.isInteger(player.onlineGames) && player.onlineGames > 0
        && Number.isInteger(player.onlineElo)
        ? player.onlineElo
        : null,
      ...(Number.isInteger(player.onlineChaosGames) && player.onlineChaosGames > 0
        && Number.isInteger(player.onlineChaosElo)
        ? { onlineChaosElo: player.onlineChaosElo }
        : {}),
    };
  }
  return profiles;
}

function isAllowedOrigin(origin) {
  if (!origin || !allowedOrigins.length) return true;
  return allowedOrigins.some((allowedOrigin) => {
    if (!allowedOrigin.includes('*')) return origin === allowedOrigin;
    const [prefix, suffix] = allowedOrigin.split('*');
    return origin.startsWith(prefix)
      && origin.endsWith(suffix)
      && origin.length > prefix.length + suffix.length;
  });
}

function addAuthCorsHeaders(request, response) {
  const origin = request.headers.origin;
  if (origin && isAllowedOrigin(origin)) {
    response.setHeader('Access-Control-Allow-Origin', origin);
    response.setHeader('Access-Control-Expose-Headers', 'Retry-After');
    response.setHeader('Vary', 'Origin');
  }
}

function publicServiceError(error, fallback) {
  const message = typeof error?.message === 'string' ? error.message.trim() : '';
  const isNetworkFailure = error?.name === 'TimeoutError'
    || error?.name === 'AbortError'
    || /fetch failed|failed to fetch|networkerror|network request failed|load failed|ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ECONNRESET|ETIMEDOUT/i.test(message);
  return isNetworkFailure || !message ? fallback : message;
}

function readJsonBody(request, maxLength = 2048) {
  return new Promise((resolve, reject) => {
    let body = '';
    let tooLarge = false;
    request.setEncoding('utf8');
    request.on('data', (chunk) => {
      if (tooLarge) return;
      body += chunk;
      if (body.length > maxLength) {
        tooLarge = true;
        body = '';
      }
    });
    request.on('end', () => {
      if (tooLarge) {
        reject(new Error('Request body is too large.'));
        return;
      }
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new Error('Request body must be valid JSON.'));
      }
    });
    request.on('error', reject);
  });
}

function allowAccountRequest(request, response) {
  const now = Date.now();
  for (const [key, attempt] of accountRequestAttempts) {
    if (now - attempt.startedAt >= accountRequestWindowMs) accountRequestAttempts.delete(key);
  }
  const forwardedIp = trustProxy ? clientAddressFromForwardedHeader(request) : null;
  const ip = forwardedIp || request.socket.remoteAddress || 'unknown';
  const route = new URL(request.url, 'http://localhost').pathname;
  const key = `${ip}:${route}`;
  let attempt = accountRequestAttempts.get(key);
  if (!attempt || now - attempt.startedAt >= accountRequestWindowMs) {
    attempt = { startedAt: now, count: 0 };
    accountRequestAttempts.set(key, attempt);
  }
  attempt.count += 1;
  if (attempt.count <= (accountRequestLimits.get(route) || 10)) return true;
  response.writeHead(429, {
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json; charset=utf-8',
    'Retry-After': String(Math.ceil((accountRequestWindowMs - (now - attempt.startedAt)) / 1000)),
  }).end(JSON.stringify({ message: 'Too many account requests. Try again later.' }));
  return false;
}

function clientAddressFromForwardedHeader(request) {
  const forwardedFor = request.headers['x-forwarded-for'];
  if (typeof forwardedFor !== 'string') return null;
  const address = forwardedFor.split(',').map((entry) => entry.trim()).find((entry) => net.isIP(entry));
  return address || null;
}

function allowSocialRequest(request, response) {
  const now = Date.now();
  const ip = request.socket.remoteAddress || 'unknown';
  let attempt = socialRequestAttempts.get(ip);
  if (!attempt || now - attempt.startedAt >= accountRequestWindowMs) {
    attempt = { startedAt: now, count: 0 };
    socialRequestAttempts.set(ip, attempt);
  }
  attempt.count += 1;
  if (attempt.count <= socialRequestLimit) return true;
  sendSocialResponse(response, 429, { message: 'Too many social requests. Try again later.' });
  return false;
}

async function lookupUserByUsername(username) {
  if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceRoleKey) {
    throw new Error('Username lookup is not configured on this server.');
  }
  const headers = {
    apikey: supabaseServiceRoleKey,
    Authorization: makeAuthorizationHeader(supabaseServiceRoleKey),
  };
  const profileUrl = new URL(`${supabaseUrl}/rest/v1/profiles`);
  profileUrl.searchParams.set('username_key', `eq.${username.toLowerCase()}`);
  profileUrl.searchParams.set('select', 'id');
  const profileResponse = await fetch(profileUrl, {
    headers,
    signal: AbortSignal.timeout(5000),
  });
  if (!profileResponse.ok) throw new Error('Could not look up the account.');
  const [profile] = await profileResponse.json();
  if (!profile?.id) return null;

  const userResponse = await fetch(`${supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(profile.id)}`, {
    headers,
    signal: AbortSignal.timeout(5000),
  });
  if (!userResponse.ok) throw new Error('Could not look up the account.');
  const user = await userResponse.json();
  return user?.email ? user : null;
}

async function signInWithUsername(username, password) {
  const user = await lookupUserByUsername(username);
  if (!user?.email) return null;

  const tokenResponse = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: {
      apikey: supabaseAnonKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email: user.email, password }),
    signal: AbortSignal.timeout(5000),
  });
  if (tokenResponse.status === 400 || tokenResponse.status === 401) return null;
  if (!tokenResponse.ok) throw new Error('The account service could not complete sign-in.');
  const session = await tokenResponse.json();
  if (!session.user) return session;
  const sessionUser = { ...session.user };
  delete sessionUser.email;
  return { ...session, user: sessionUser };
}

async function sendPasswordRecovery(identity, redirectTo) {
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('Password recovery is not configured on this server.');
  }
  let email = identity.toLowerCase();
  if (!identity.includes('@')) {
    if (!/^[A-Za-z0-9_]{3,20}$/.test(identity)) {
      return;
    }
    const user = await lookupUserByUsername(identity);
    if (!user?.email) return;
    email = user.email;
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identity) || identity.length > 254) {
    return;
  }
  const recoverUrl = new URL(`${supabaseUrl}/auth/v1/recover`);
  recoverUrl.searchParams.set('redirect_to', redirectTo);
  const recoveryResponse = await fetch(recoverUrl, {
    method: 'POST',
    headers: {
      apikey: supabaseAnonKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email }),
    signal: AbortSignal.timeout(5000),
  });
  if (!recoveryResponse.ok && recoveryResponse.status !== 400 && recoveryResponse.status !== 429) {
    throw new Error('The account service could not send a password recovery email.');
  }
}

async function verifyPasswordRecovery(identity, token) {
  let email = identity.toLowerCase();
  if (!identity.includes('@')) {
    const user = await lookupUserByUsername(identity);
    if (!user?.email) {
      const error = new Error('The recovery code is invalid or expired.');
      error.statusCode = 400;
      throw error;
    }
    email = user.email;
  }
  const verificationResponse = await fetch(`${supabaseUrl}/auth/v1/verify`, {
    method: 'POST',
    headers: {
      apikey: supabaseAnonKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email, token, type: 'recovery' }),
    signal: AbortSignal.timeout(5000),
  });
  const result = await verificationResponse.json();
  if (!verificationResponse.ok || !result.access_token || !result.refresh_token) {
    const error = new Error('The recovery code is invalid or expired.');
    error.statusCode = verificationResponse.status >= 500 ? 503 : 400;
    throw error;
  }
  if (result.user) {
    result.user = { ...result.user };
    delete result.user.email;
  }
  return result;
}

function closeRematchChallenge(challengeId, userId) {
  if (!challengeId || !userId) return;
  void callSocialRpc('openboard_close_rematch_challenge', {
    p_user_id: userId,
    p_challenge_id: challengeId,
  }).catch((error) => {
    console.error('Could not close the rematch inbox notification:', error.message);
  });
}

function send(socket, payload) {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(payload));
}

function normalizeLobbyName(value) {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 40);
}

async function authenticateAccessToken(accessToken) {
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('Online accounts are not configured on this server yet.');
  }
  if (typeof accessToken !== 'string' || accessToken.length < 20 || accessToken.length > 4096) {
    throw new Error('Sign in to your Openboard account before using online play.');
  }

  const headers = {
    apikey: supabaseAnonKey,
    Authorization: makeAuthorizationHeader(accessToken),
  };
  const userResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers,
    signal: AbortSignal.timeout(5000),
  });
  if (!userResponse.ok) throw new Error('Your sign-in expired. Sign in again to continue.');
  const user = await userResponse.json();
  if (!user?.id) throw new Error('Your sign-in is invalid. Sign in again to continue.');

  const profileUrl = new URL(`${supabaseUrl}/rest/v1/profiles`);
  profileUrl.searchParams.set('id', `eq.${user.id}`);
  let profile = null;
  for (const fields of [
    'username,country_code,online_elo,online_games,online_chaos_elo,online_chaos_games',
    'username,country_code,online_elo,online_games',
    'username,country_code',
    'username',
  ]) {
    profileUrl.searchParams.set('select', fields);
    const result = await requestProfileRows(
      profileUrl,
      headers,
      'Could not load your reserved username.',
    );
    if (!result.missingColumns) {
      [profile] = result.rows;
      break;
    }
  }
  if (!profile?.username) throw new Error('Your account does not have a reserved username. Create a new account or contact the site owner.');
  return {
    id: user.id,
    username: profile.username,
    countryCode: profile.country_code || null,
    onlineElo: Number.isInteger(profile.online_elo) ? profile.online_elo : null,
    onlineGames: Number.isInteger(profile.online_games) ? profile.online_games : null,
    onlineChaosElo: Number.isInteger(profile.online_chaos_elo) ? profile.online_chaos_elo : null,
    onlineChaosGames: Number.isInteger(profile.online_chaos_games) ? profile.online_chaos_games : null,
  };
}

function countryCodeForRequest(request) {
  const forwardedFor = request.headers['x-forwarded-for'];
  const forwardedAddress = typeof forwardedFor === 'string'
    ? forwardedFor.split(',').map((address) => address.trim()).find(Boolean)
    : '';
  const address = (forwardedAddress || request.socket.remoteAddress || '')
    .replace(/^::ffff:/, '')
    .replace(/^\[|\]$/g, '')
    .split('%')[0];
  if (!net.isIP(address)) return null;
  const countryCode = geoip.lookup(address)?.country;
  return /^[A-Z]{2}$/.test(countryCode || '') ? countryCode : null;
}

function validateSignupRedirectUrl(value, requestOrigin) {
  let origin;
  let redirectUrl;
  try {
    origin = new URL(requestOrigin);
    redirectUrl = new URL(value);
  } catch {
    throw new Error('Enter a valid email confirmation destination.');
  }
  if (!['https:', 'http:'].includes(origin.protocol)
    || !['https:', 'http:'].includes(redirectUrl.protocol)
    || redirectUrl.origin !== origin.origin
    || !isAllowedOrigin(redirectUrl.origin)
    || redirectUrl.username
    || redirectUrl.password
    || redirectUrl.search
    || redirectUrl.hash
    || !redirectUrl.pathname.endsWith('/')
    || redirectUrl.pathname.length > 512) {
    throw new Error('Enter a valid email confirmation destination.');
  }
  return redirectUrl.toString();
}

async function createAccountWithCountry({ username, email, password, countryCode, redirectTo }) {
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('Online accounts are not configured on this server yet.');
  }
  const signupUrl = new URL(`${supabaseUrl}/auth/v1/signup`);
  signupUrl.searchParams.set('redirect_to', redirectTo);
  const response = await fetch(signupUrl, {
    method: 'POST',
    headers: {
      apikey: supabaseAnonKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email,
      password,
      data: { username, ...(countryCode ? { country_code: countryCode } : {}) },
    }),
    signal: AbortSignal.timeout(8000),
  });
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error('The account service returned an unreadable signup response.');
  }
  return { status: response.status, result };
}

const publicProfileBaseFields = 'id,username,country_code,bio,avatar_data,online_elo,online_games,online_wins,online_draws,online_losses';
const publicProfileFields = `${publicProfileBaseFields},online_chaos_elo,online_chaos_games,online_chaos_wins,online_chaos_draws,online_chaos_losses`;

function isMissingProfileColumnError(error) {
  return error?.code === '42703'
    || error?.code === 'PGRST204'
    || /column .* does not exist|could not find .*column.*schema cache/i.test(
      `${error?.message || ''} ${error?.details || ''}`,
    );
}

async function requestProfileRows(profileUrl, headers, failureMessage = 'Could not load this player profile.') {
  const response = await fetch(profileUrl, {
    headers,
    signal: AbortSignal.timeout(5000),
  });
  if (response.ok) return { rows: await response.json(), missingColumns: false };

  let error;
  try {
    error = await response.json();
  } catch {
    error = null;
  }
  if (response.status === 400 && isMissingProfileColumnError(error)) {
    return { rows: null, missingColumns: true };
  }
  throw new Error(failureMessage);
}

async function loadProfile(queryName, queryValue) {
  const profileUrl = new URL(`${supabaseUrl}/rest/v1/profiles`);
  profileUrl.searchParams.set(queryName, `eq.${queryValue}`);
  const headers = { apikey: supabaseAnonKey };
  let rows = null;
  for (const fields of [publicProfileFields, publicProfileBaseFields, 'username']) {
    profileUrl.searchParams.set('select', fields);
    const result = await requestProfileRows(profileUrl, headers);
    if (!result.missingColumns) {
      rows = result.rows;
      break;
    }
  }
  const [profile] = rows || [];
  if (!profile) return null;
  return {
    ...(profile.id ? { id: profile.id } : {}),
    username: profile.username,
    countryCode: profile.country_code || null,
    ...(profile.bio ? { bio: profile.bio } : {}),
    ...(profile.avatar_data ? { avatarData: profile.avatar_data } : {}),
    onlineElo: profile.online_elo ?? 1200,
    onlineGames: profile.online_games ?? 0,
    onlineWins: profile.online_wins ?? 0,
    onlineDraws: profile.online_draws ?? 0,
    onlineLosses: profile.online_losses ?? 0,
    onlineChaosElo: profile.online_chaos_elo ?? 1200,
    onlineChaosGames: profile.online_chaos_games ?? 0,
    onlineChaosWins: profile.online_chaos_wins ?? 0,
    onlineChaosDraws: profile.online_chaos_draws ?? 0,
    onlineChaosLosses: profile.online_chaos_losses ?? 0,
  };
}

async function loadPublicMembers({ search, countryCode, ratedOnly, sort }) {
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('The members directory is not configured on this server yet.');
  }
  const membersUrl = new URL(`${supabaseUrl}/rest/v1/profiles`);
  membersUrl.searchParams.set('select', 'id,username,country_code,avatar_data,online_elo,online_games');
  membersUrl.searchParams.set('order', sort === 'rating' ? 'online_elo.desc,username.asc' : 'username.asc');
  membersUrl.searchParams.set('limit', '50');
  if (search) membersUrl.searchParams.set('username', `ilike.*${search}*`);
  if (countryCode) membersUrl.searchParams.set('country_code', `eq.${countryCode}`);
  if (ratedOnly) membersUrl.searchParams.set('online_games', 'gt.0');

  const readRows = async () => {
    const response = await fetch(membersUrl, {
      headers: { apikey: supabaseAnonKey },
      signal: AbortSignal.timeout(5000),
    });
    let result;
    try {
      result = await response.json();
    } catch {
      throw new Error('The members directory returned an unreadable response.');
    }
    return { response, result };
  };

  let ratingsAvailable = true;
  let { response, result } = await readRows();
  if (!response.ok && response.status === 400 && isMissingProfileColumnError(result)) {
    ratingsAvailable = false;
    if (countryCode || ratedOnly || sort === 'rating') {
      return {
        members: [],
        ratingsAvailable,
        message: 'Country and rating filters are not available until the profile database is updated.',
      };
    }
    membersUrl.searchParams.set('select', 'id,username');
    membersUrl.searchParams.set('order', 'username.asc');
    ({ response, result } = await readRows());
  }
  if (!response.ok) throw new Error('Could not load the members directory.');
  return {
    members: result.map((profile) => ({
      id: profile.id,
      username: profile.username,
      countryCode: profile.country_code || null,
      ...(profile.avatar_data ? { avatarData: profile.avatar_data } : {}),
      onlineElo: profile.online_games > 0 ? profile.online_elo : null,
      onlineGames: profile.online_games || 0,
    })),
    ratingsAvailable,
  };
}

async function callSocialRpc(name, arguments_) {
  if (!supabaseUrl || !supabaseServiceRoleKey) {
    throw new Error('Social features are not configured on this server yet.');
  }
  const response = await fetch(`${supabaseUrl}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: {
      apikey: supabaseServiceRoleKey,
      Authorization: makeAuthorizationHeader(supabaseServiceRoleKey),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(arguments_),
    signal: AbortSignal.timeout(8000),
  });
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error('The social service returned an unreadable response.');
  }
  if (!response.ok) {
    const schemaMissing = response.status === 404
      || result.code === 'PGRST202'
      || result.code === '42883';
    const error = new Error(schemaMissing
      ? 'Social features need a database update. The site owner must run supabase/schema.sql in the Supabase SQL Editor.'
      : result.message || 'The social service could not complete that request.');
    error.statusCode = schemaMissing ? 503 : response.status < 500 ? response.status : 503;
    error.schemaMissing = schemaMissing;
    throw error;
  }
  return result;
}

function legacyChallengeExpiresAt(challenge) {
  if (!challenge || typeof challenge !== 'object') return null;
  const createdAt = new Date(challenge.createdAt || '').getTime();
  const scheduledAt = new Date(challenge.scheduledAt || '').getTime();
  let expires = NaN;
  if (challenge.challengeType === 'rematch' && Number.isFinite(createdAt)) {
    expires = createdAt + 30 * 60 * 1000;
  } else if (challenge.challengeType === 'now' && Number.isFinite(createdAt)) {
    expires = createdAt + 24 * 60 * 60 * 1000;
  } else if (challenge.challengeType === 'scheduled' && Number.isFinite(scheduledAt)) {
    expires = scheduledAt + 24 * 60 * 60 * 1000;
  }
  return Number.isFinite(expires) ? new Date(expires).toISOString() : null;
}

function enrichLegacySocialOverview(overview) {
  if (!overview || typeof overview !== 'object' || !Array.isArray(overview.challengeNotifications)) {
    return overview;
  }
  return {
    ...overview,
    challengeNotifications: overview.challengeNotifications.map((challenge) => {
      if (!challenge || typeof challenge !== 'object') return challenge;
      const expiresAt = challenge.expiresAt || legacyChallengeExpiresAt(challenge);
      return expiresAt ? { ...challenge, expiresAt } : challenge;
    }),
  };
}

async function loadSocialOverview(userId) {
  const overview = await callSocialRpc('openboard_social_overview', { p_user_id: userId });
  return enrichLegacySocialOverview(overview);
}

function legacyChallengeMessage(challenge) {
  const sender = challenge.senderUsername ? `@${challenge.senderUsername}` : 'A player';
  if (challenge.challengeType === 'scheduled') {
    const scheduled = new Date(challenge.scheduledAt || '');
    const when = Number.isNaN(scheduled.getTime())
      ? 'a scheduled time'
      : scheduled.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    return `${sender} scheduled a game with you for ${when}.`;
  }
  if (challenge.challengeType === 'rematch') return `${sender} challenged you to a rematch.`;
  return `${sender} challenged you to play now.`;
}

function deriveLegacyChallengeNotifications(overview) {
  const now = Date.now();
  return (overview?.challengeNotifications || [])
    .filter((challenge) => {
      if (!challenge || typeof challenge !== 'object') return false;
      if (challenge.status !== 'pending' || challenge.isIncoming !== true) return false;
      const expiresAt = challenge.expiresAt || legacyChallengeExpiresAt(challenge);
      return !expiresAt || new Date(expiresAt).getTime() > now;
    })
    .sort((left, right) => new Date(right.createdAt || 0).getTime() - new Date(left.createdAt || 0).getTime())
    .map((challenge) => {
      const key = `legacy:challenge:${challenge.id}:received`;
      return {
        id: key,
        fallbackKey: key,
        type: 'challenge_received',
        senderId: challenge.senderId || null,
        senderUsername: challenge.senderUsername || '',
        senderCountryCode: challenge.senderCountryCode || null,
        senderAvatarData: challenge.senderAvatarData || '',
        challengeId: challenge.id,
        gameId: challenge.gameId || null,
        message: legacyChallengeMessage(challenge),
        navTarget: '/my-games?tab=received',
        data: challenge.metadata && typeof challenge.metadata === 'object' ? challenge.metadata : {},
        read: false,
        hidden: false,
        resolved: false,
        createdAt: challenge.createdAt || new Date().toISOString(),
      };
    });
}

async function createSocialGameChallenge(arguments_, challengeType) {
  try {
    return await callSocialRpc('openboard_create_game_challenge', arguments_);
  } catch (error) {
    const legacySignature = error.schemaMissing === true;
    const legacyRematch = /challenge_type|violates check constraint/i.test(error.message || '');
    if (!legacySignature && !legacyRematch) throw error;
    return callSocialRpc('openboard_create_game_challenge', {
      p_sender_id: arguments_.p_sender_id,
      p_username_key: arguments_.p_username_key,
      p_challenge_type: challengeType === 'rematch' ? 'now' : challengeType,
      p_room_code: arguments_.p_room_code,
      p_scheduled_at: arguments_.p_scheduled_at ?? null,
    });
  }
}

async function cancelLegacyPendingChallenge(userId, challengeId) {
  if (!supabaseUrl || !supabaseServiceRoleKey) {
    throw new Error('Social features are not configured on this server yet.');
  }
  const query = new URLSearchParams({
    id: `eq.${challengeId}`,
    sender_id: `eq.${userId}`,
    status: 'eq.pending',
  });
  const response = await fetch(`${supabaseUrl}/rest/v1/game_challenges?${query}`, {
    method: 'DELETE',
    headers: {
      apikey: supabaseServiceRoleKey,
      Authorization: makeAuthorizationHeader(supabaseServiceRoleKey),
      Prefer: 'return=representation',
    },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error('The social service could not cancel that challenge.');
  const rows = await response.json().catch(() => []);
  if (!Array.isArray(rows) || !rows.length) {
    const error = new Error('Only a pending challenge sent by you can be cancelled.');
    error.statusCode = 400;
    throw error;
  }
  return { status: 'cancelled', id: challengeId };
}

function sendSocialResponse(response, statusCode, body) {
  response.writeHead(statusCode, {
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json; charset=utf-8',
  }).end(JSON.stringify(body));
}

function normalizeChallengeMetadata(value) {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const chessType = typeof source.chessType === 'string' && /^[a-z0-9-]{1,60}$/.test(source.chessType)
    ? source.chessType : 'normal-chess';
  const modeId = typeof source.modeId === 'string' && /^[a-z0-9-]{0,60}$/.test(source.modeId)
    ? source.modeId : '';
  const boardSize = [8, 10, 12, 14, 16, 18].includes(Number(source.boardSize)) ? Number(source.boardSize) : 8;
  const pieceCount = Number.isFinite(Number(source.pieceCount))
    ? Math.max(0, Math.min(400, Math.round(Number(source.pieceCount)))) : 32;
  const colorPreference = ['w', 'b', 'random'].includes(source.colorPreference) ? source.colorPreference : 'random';
  const timeControl = Number.isFinite(Number(source.timeControl))
    ? Math.max(0, Math.min(3600, Math.round(Number(source.timeControl)))) : 300;
  const variant = normalizeOnlineVariant(source.variant) || null;
  if (source.variant != null && source.variant !== '' && variant === null) return null;
  const cleanConfig = {};
  if (source.config && typeof source.config === 'object' && !Array.isArray(source.config)) {
    for (const key of ['initialFen', 'variantLabel', 'modeName', 'chessTypeLabel']) {
      if (typeof source.config[key] === 'string') cleanConfig[key] = source.config[key].slice(0, 4000);
    }
    if (source.config.initialPieceIds && typeof source.config.initialPieceIds === 'object'
      && !Array.isArray(source.config.initialPieceIds)) {
      cleanConfig.initialPieceIds = source.config.initialPieceIds;
    }
  }
  return {
    chessType,
    modeId,
    boardSize,
    pieceCount,
    colorPreference,
    timeControl,
    ...(typeof source.gameId === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(source.gameId)
      ? { gameId: source.gameId.toLowerCase() } : {}),
    variant: variant || { boardSize: 8 },
    config: cleanConfig,
  };
}

function makeAuthorizationHeader(accessToken) {
  const scheme = 'Bearer';
  return `${scheme} ${accessToken}`;
}

async function recordOnlineResult(room, whiteScore, termination) {
  if (room.ratingSettlementStarted) return;
  room.ratingSettlementStarted = true;
  const whiteId = room.players.w.accountId;
  const blackId = room.players.b.accountId;
  const historyTermination = ['checkmate', 'resignation'].includes(termination) ? termination : 'draw';
  try {
    if (!supabaseUrl || !supabaseServiceRoleKey) {
      throw new Error('Online rating storage is not configured. Apply the rating SQL schema and configure the service-role key.');
    }
    const response = await fetch(`${supabaseUrl}/rest/v1/rpc/settle_openboard_rated_game`, {
      method: 'POST',
      headers: {
        apikey: supabaseServiceRoleKey,
        Authorization: makeAuthorizationHeader(supabaseServiceRoleKey),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        p_white_id: whiteId,
        p_black_id: blackId,
        p_white_score: whiteScore,
        p_game_id: room.gameId,
        p_room_code: room.code,
        p_pgn: pgnWithVariantMetadata(room),
        p_termination: historyTermination,
        p_chaos: isChaosPresetVariant(room.variant),
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error('The account service could not save the online rating result.');
    const ratings = await response.json();
    for (const [id, result] of [[whiteId, ratings?.white], [blackId, ratings?.black]]) {
      const currentSlot = ['w', 'b'].find((color) => room.players[color].accountId === id);
      if (!currentSlot) continue;
      if (Number.isInteger(result?.online_elo)) room.players[currentSlot].onlineElo = result.online_elo;
      if (Number.isInteger(result?.online_games)) room.players[currentSlot].onlineGames = result.online_games;
      if (Number.isInteger(result?.online_chaos_elo)) room.players[currentSlot].onlineChaosElo = result.online_chaos_elo;
      if (Number.isInteger(result?.online_chaos_games)) room.players[currentSlot].onlineChaosGames = result.online_chaos_games;
    }
    broadcast(room, { type: 'rating-updated', playerProfiles: roomPlayerProfiles(room) });
  } catch (error) {
    console.error('Could not record online game ratings:', error.message);
    broadcast(room, { type: 'rating-update-failed' });
  }
}

function hashRoomPassword(password, salt) {
  return crypto.scryptSync(password, salt, 32);
}

function roomPasswordMatches(room, password) {
  if (!room.passwordHash) return true;
  if (typeof password !== 'string' || password.length > 128) return false;
  const candidate = hashRoomPassword(password, room.passwordSalt);
  return crypto.timingSafeEqual(candidate, room.passwordHash);
}

function generateRoomCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  do {
    code = Array.from(crypto.randomBytes(6), (byte) => alphabet[byte % alphabet.length]).join('');
  } while (rooms.has(code));
  return code;
}

function getPublicRooms(accountId) {
  const now = Date.now();
  return [...rooms.values()]
    .filter((room) => room.isPublic && room.expiresAt > now
      && room.players.w.accountId
      && [room.players.w, room.players.b].some(
        (slot) => slot.socket?.readyState === WebSocket.OPEN,
      ))
    .map((room) => {
      const hostOnline = room.players.w.socket?.readyState === WebSocket.OPEN;
      const opponentOnline = room.players.b.socket?.readyState === WebSocket.OPEN;
      const inProgress = Boolean(room.players.b.accountId);
      const ownColor = ['w', 'b'].find((color) => room.players[color].accountId === accountId);
      const ownSeatOnline = ownColor
        ? room.players[ownColor].socket?.readyState === WebSocket.OPEN
        : false;
      return {
        code: room.code,
        name: room.lobbyName,
        host: room.players.w.name,
        variantLabel: publicRoomVariantLabel(room.variant, room.initialFen),
        ...(room.players.w.countryCode ? { hostCountryCode: room.players.w.countryCode } : {}),
        hostOnline,
        locked: Boolean(room.passwordHash),
        inProgress,
        ...(inProgress ? {
          opponent: room.players.b.name,
          ...(room.players.b.countryCode ? { opponentCountryCode: room.players.b.countryCode } : {}),
          opponentOnline,
        } : {}),
        joinable: !hostOnline || !opponentOnline,
        isYourGame: Boolean(ownColor),
        canJoin: ownColor ? !ownSeatOnline : (!hostOnline || !opponentOnline),
        canWatch: !ownColor,
        spectators: room.spectators.size,
      };
    });
}

function broadcast(room, payload) {
  for (const player of Object.values(room.players)) send(player.socket, payload);
  for (const spectator of room.spectators) send(spectator.socket, payload);
}

function broadcastSpectators(room, payload) {
  for (const spectator of room.spectators) send(spectator.socket, payload);
}

function sendRoomChat(room, player, text) {
  const channel = player.role === 'spectator' ? 'spectators' : 'players';
  const message = {
    type: 'chat-message',
    channel,
    name: player.identity.username,
    ...(player.identity.countryCode ? { countryCode: player.identity.countryCode } : {}),
    text,
    timestamp: Date.now(),
  };
  const history = channel === 'spectators' ? room.spectatorChat : room.playerChat;
  history.push(message);
  if (history.length > maxChatHistory) history.shift();

  broadcast(room, message);
}

function leaveRoom(player, reason = 'disconnect') {
  if (!player?.room) return;
  const room = player.room;
  if (player.role === 'spectator') {
    room.spectators.delete(player);
    player.room = null;
    player.role = null;
    room.expiresAt = Date.now() + roomLifetimeMs;
    broadcast(room, { type: 'spectator-count', count: room.spectators.size });
    return;
  }
  const slot = room.players[player.color];
  const leavingColor = player.color;
  if (slot?.socket === player.socket) slot.socket = null;
  player.room = null;
  player.color = null;
  player.role = null;
  room.expiresAt = Date.now() + roomLifetimeMs;
  const hasConnectedPlayer = [room.players.w, room.players.b]
    .some((slot) => slot.socket?.readyState === WebSocket.OPEN);
  if (hasConnectedPlayer) {
    const opponentColor = leavingColor === 'w' ? 'b' : 'w';
    const opponentSocket = room.players[opponentColor].socket;
    if (room.rematch) {
      const requesterColor = room.rematch.by;
      const requesterSocket = room.players[requesterColor].socket;
      if (requesterColor === leavingColor) {
        closeRematchChallenge(room.rematch.challengeId, slot.accountId);
        send(opponentSocket, {
          type: reason === 'disconnect' ? 'rematch-opponent-disconnected' : 'rematch-cancelled',
          message: reason === 'disconnect' ? 'Your opponent disconnected before the rematch started.' : 'Your opponent cancelled the rematch request.',
        });
      } else {
        closeRematchChallenge(room.rematch.challengeId, room.players[requesterColor].accountId);
        send(requesterSocket, {
          type: reason === 'disconnect' ? 'rematch-opponent-disconnected' : 'rematch-opponent-left',
          message: reason === 'disconnect' ? 'Your opponent disconnected before responding to the rematch.' : 'Your opponent returned to the menu.',
        });
      }
      room.rematch = null;
    }
    if (room.gameEnded) {
      send(opponentSocket, {
        type: reason === 'disconnect' ? 'opponent-disconnected' : 'opponent-returned-to-menu',
      });
    } else {
      broadcast(room, { type: 'opponent-left' });
    }
  } else {
    for (const spectator of room.spectators) {
      send(spectator.socket, { type: 'room-ended' });
      spectator.room = null;
      spectator.role = null;
      spectator.socket.close(1000, 'Game ended.');
    }
    room.spectators.clear();
    const keepForResume = !room.gameEnded && room.chess.history().length > 0;
    if (keepForResume) {
      room.expiresAt = Date.now() + roomLifetimeMs;
    } else {
      rooms.delete(room.code);
    }
  }
}

async function handleMessage(socket, player, rawMessage) {
  if (typeof rawMessage !== 'string' || rawMessage.length > 262_144) {
    send(socket, { type: 'error', message: 'Message was too large.' });
    return;
  }

  let message;
  try {
    message = JSON.parse(rawMessage);
  } catch {
    send(socket, { type: 'error', message: 'Invalid message format.' });
    return;
  }
  if (!message || typeof message.type !== 'string') {
    send(socket, { type: 'error', message: 'Invalid message format.' });
    return;
  }

  if (message.type === 'authenticate') {
    if (player.identity || player.authenticating) {
      send(socket, { type: 'error', message: 'This connection is already authenticated.' });
      return;
    }
    player.authenticating = true;
    try {
      player.identity = await authenticateAccessToken(message.accessToken);
      send(socket, {
        type: 'authenticated',
        username: player.identity.username,
        ...(player.identity.countryCode ? { countryCode: player.identity.countryCode } : {}),
      });
    } catch (error) {
      send(socket, { type: 'error', message: publicServiceError(error, 'The account service is unavailable right now. Try again later.') });
    } finally {
      player.authenticating = false;
    }
    return;
  }

  if (!player.identity) {
    send(socket, {
      type: 'error',
      message: player.authenticating
        ? 'Account sign-in is still being checked.'
        : 'Sign in to your Openboard account before using online play.',
    });
    return;
  }

  if (message.type === 'list-public-rooms') {
    send(socket, { type: 'public-rooms', rooms: getPublicRooms(player.identity.id) });
    return;
  }

  if (message.type === 'leave-room') {
    leaveRoom(player, 'menu');
    send(socket, { type: 'left-room' });
    return;
  }

  if (message.type === 'update-room-position') {
    const room = player.room;
    if (!room || player.role !== 'player' || player.color !== 'w'
      || room.players.w.accountId !== player.identity.id) {
      send(socket, { type: 'error', message: 'Only the lobby host can update its starting position.' });
      return;
    }
    if (room.players.b.accountId || room.players.b.socket?.readyState === WebSocket.OPEN
      || room.chess.history().length > 0) {
      send(socket, { type: 'error', message: 'The starting position can only be changed before another player joins.' });
      return;
    }
    const initialFen = normalizeStartingFen(message.initialFen, room.variant.boardSize || 8);
    if (!initialFen) {
      send(socket, { type: 'error', message: 'The custom starting position is invalid. Add at least one king per side and correct any castling or en passant settings.' });
      return;
    }
    const initialPieceIds = normalizeStartingPieceIds(message.initialPieceIds, initialFen, room.variant);
    if (!initialPieceIds) {
      send(socket, { type: 'error', message: 'The custom piece identities do not match the lobby position or its custom rules.' });
      return;
    }
    room.initialFen = initialFen;
    room.initialPieceIds = initialPieceIds;
    configureRoomChess(room);
    room.expiresAt = Date.now() + roomLifetimeMs;
    await persistRoomSession(room);
    send(socket, { type: 'room-position-updated', ...roomPosition(room) });
    broadcastSpectators(room, {
      type: 'spectator-start',
      code: room.code,
      players: { w: room.players.w.name, b: room.players.b.name },
      playerProfiles: roomPlayerProfiles(room),
      playerCountries: {
        w: room.players.w.countryCode || null,
        b: room.players.b.countryCode || null,
      },
      ...roomPosition(room),
      waiting: true,
      spectators: room.spectators.size,
      spectatorChat: room.spectatorChat,
    });
    return;
  }

  if (message.type === 'create-room' || message.type === 'create-public-room') {
    const existingRoom = [...rooms.values()].find((room) => (
      [room.players.w, room.players.b].some((roomPlayer) => (
        roomPlayer.accountId === player.identity.id
        && roomPlayer.socket?.readyState === WebSocket.OPEN
      ))
    ));
    if (existingRoom) {
      send(socket, {
        type: 'error',
        message: `You are already playing in room ${existingRoom.code}. Leave that room before creating another.`,
      });
      return;
    }
    const lobbyName = normalizeLobbyName(message.lobbyName);
    const roomPassword = message.password === undefined ? '' : message.password;
    if (!lobbyName) {
      send(socket, { type: 'error', message: 'Enter a lobby name.' });
      return;
    }
    if (typeof roomPassword !== 'string' || roomPassword.length > 128) {
      send(socket, { type: 'error', message: 'Lobby passwords must be 128 characters or fewer.' });
      return;
    }
    const variant = normalizeOnlineVariant(message.variant);
    if (!variant) {
      send(socket, { type: 'error', message: 'Online custom rules must use an 8×8 board or the 18×18 Chess Wars Conquest preset and valid piece movement settings.' });
      return;
    }
    const initialFen = normalizeStartingFen(message.initialFen, variant.boardSize || 8);
    if (!initialFen) {
      send(socket, { type: 'error', message: 'The custom starting position is invalid. Add at least one king per side and correct any castling or en passant settings.' });
      return;
    }
    const initialPieceIds = normalizeStartingPieceIds(message.initialPieceIds, initialFen, variant);
    if (!initialPieceIds) {
      send(socket, { type: 'error', message: 'The custom piece identities do not match the lobby position or its custom rules.' });
      return;
    }
    if (player.room) leaveRoom(player, 'replaced');
    const code = generateRoomCode();
    const passwordSalt = roomPassword ? crypto.randomBytes(16) : null;
    const room = {
      code,
      lobbyName,
      isPublic: message.type === 'create-public-room',
      passwordSalt,
      passwordHash: passwordSalt ? hashRoomPassword(roomPassword, passwordSalt) : null,
      gameId: crypto.randomUUID(),
      variant,
      initialFen,
      initialPieceIds,
      chess: null,
      customMovementBySquare: new Map(),
      customPieceBySquare: new Map(),
      players: {
        w: {
          socket,
          name: player.identity.username,
          countryCode: player.identity.countryCode,
          accountId: player.identity.id,
          onlineElo: player.identity.onlineElo,
          onlineGames: player.identity.onlineGames,
          onlineChaosElo: player.identity.onlineChaosElo,
          onlineChaosGames: player.identity.onlineChaosGames,
        },
        b: {
          socket: null,
          name: 'Black',
          accountId: null,
          onlineElo: null,
          onlineGames: null,
          onlineChaosElo: null,
          onlineChaosGames: null,
        },
      },
      spectators: new Set(),
      playerChat: [],
      spectatorChat: [],
      gameEnded: false,
      termination: null,
      resultWhiteScore: null,
      drawOfferBy: null,
      rematch: null,
      ratingSettlementStarted: false,
      metadata: normalizeRoomMetadata(message.metadata),
      actionLog: [],
      lastMoveAt: null,
      clocks: {},
      dbVersion: undefined,
      expiresAt: Date.now() + roomLifetimeMs,
    };
    configureRoomChess(room);
    rooms.set(code, room);
    player.room = room;
    player.color = 'w';
    player.role = 'player';
    await persistRoomSession(room);
    send(socket, {
      type: 'room-created',
      code,
      gameId: room.gameId,
      color: 'w',
      name: room.players.b.name,
      countryCode: player.identity.countryCode || null,
      playerProfiles: roomPlayerProfiles(room),
      isPublic: room.isPublic,
      lobbyName: room.lobbyName,
      locked: Boolean(room.passwordHash),
      variant: room.variant,
      initialFen: room.initialFen,
      initialPieceIds: room.initialPieceIds,
      playerChat: room.playerChat,
      spectatorChat: room.spectatorChat,
    });
    return;
  }

  if (message.type === 'join-room' || message.type === 'join-public-room') {
    const code = typeof message.code === 'string' ? message.code.trim().toUpperCase() : '';
    const requestedGameId = typeof message.gameId === 'string' && /^[0-9a-f-]{36}$/i.test(message.gameId)
      ? message.gameId : null;
    let room = code ? rooms.get(code) : null;
    if (message.type === 'join-room' && (!room || room.expiresAt < Date.now())
      && (code || requestedGameId)) {
      const restored = await restoreRoomFromSavedGame(player.identity, { roomCode: code, gameId: requestedGameId });
      if (restored) room = restored;
    }
    if (!room || room.expiresAt < Date.now()) {
      send(socket, { type: 'error', message: 'That invite code is not active.' });
      return;
    }
    if (message.type === 'join-public-room' && !room.isPublic) {
      send(socket, { type: 'error', message: 'That room is not listed as a public game.' });
      return;
    }
    if (!roomPasswordMatches(room, message.password)) {
      send(socket, { type: 'error', message: 'That lobby password is incorrect.' });
      return;
    }
    const reconnectColor = ['w', 'b'].find((color) => room.players[color].accountId === player.identity.id);
    const hasConnectedPlayer = [room.players.w, room.players.b].some(
      (slot) => slot.socket?.readyState === WebSocket.OPEN,
    );
    const inviteOpenColor = !reconnectColor && !hasConnectedPlayer
      && room.players.w.accountId && !room.players.b.accountId ? 'b' : null;
    if (!reconnectColor && !hasConnectedPlayer && !inviteOpenColor) {
      send(socket, { type: 'error', message: 'That lobby is empty and can no longer be rejoined.' });
      return;
    }
    if (reconnectColor && room.players[reconnectColor].socket?.readyState === WebSocket.OPEN) {
      send(socket, { type: 'error', message: `You are already connected to room ${room.code}.` });
      return;
    }
    let color = reconnectColor;
    if (!color) {
      color = inviteOpenColor || ['w', 'b'].find((candidate) => (
        room.players[candidate].accountId
        && room.players[candidate].socket?.readyState !== WebSocket.OPEN
      ));
      if (!color && room.players.w.socket?.readyState === WebSocket.OPEN && !room.players.b.accountId) {
        color = 'b';
      }
      if (!color) {
        send(socket, { type: 'error', message: 'That game already has two players.' });
        return;
      }
    }
    if (player.room) leaveRoom(player, 'replaced');
    if (!reconnectColor && room.players[color].accountId) {
      configureRoomChess(room);
      room.gameId = crypto.randomUUID();
      room.gameEnded = false;
      room.termination = null;
      room.resultWhiteScore = null;
      room.rematch = null;
      room.ratingSettlementStarted = false;
      room.actionLog = [];
      room.lastMoveAt = null;
      room.dbVersion = undefined;
    }
    room.players[color].socket = socket;
    room.players[color].name = player.identity.username;
    room.players[color].countryCode = player.identity.countryCode;
    room.players[color].accountId = player.identity.id;
    room.players[color].onlineElo = player.identity.onlineElo;
    room.players[color].onlineGames = player.identity.onlineGames;
    room.players[color].onlineChaosElo = player.identity.onlineChaosElo;
    room.players[color].onlineChaosGames = player.identity.onlineChaosGames;
    room.expiresAt = Date.now() + roomLifetimeMs;
    player.room = room;
    player.color = color;
    player.role = 'player';
    await persistRoomSession(room);
    const players = { w: room.players.w.name, b: room.players.b.name };
    const playerCountries = {
      w: room.players.w.countryCode || null,
      b: room.players.b.countryCode || null,
    };
    const gameStart = {
      type: 'game-start',
      code: room.code,
      players,
      playerProfiles: roomPlayerProfiles(room),
      playerCountries,
      ...roomPosition(room),
      spectators: room.spectators.size,
      playerChat: room.playerChat,
      spectatorChat: room.spectatorChat,
    };
    broadcastSpectators(room, {
      type: 'spectator-start',
      code: room.code,
      players,
      playerProfiles: roomPlayerProfiles(room),
      playerCountries,
      ...roomPosition(room),
      waiting: false,
      spectatorChat: room.spectatorChat,
    });
    for (const playerColor of ['w', 'b']) {
      if (room.players[playerColor].socket?.readyState === WebSocket.OPEN) {
        send(room.players[playerColor].socket, { ...gameStart, color: playerColor });
      }
    }
    if (room.gameEnded && room.rematch?.expiresAt > Date.now()
      && room.rematch.by !== color && room.rematch.challengeId) {
      send(socket, {
        type: 'rematch-offered',
        requestId: room.rematch.requestId,
        gameId: room.rematch.gameId,
        challengeId: room.rematch.challengeId,
        name: room.players[room.rematch.by].name,
      });
    }
    return;
  }

  if (message.type === 'spectate-room') {
    const code = typeof message.code === 'string' ? message.code.trim().toUpperCase() : '';
    const room = rooms.get(code);
    if (!room || room.expiresAt < Date.now()) {
      send(socket, { type: 'error', message: 'That invite code is not active.' });
      return;
    }
    if (!roomPasswordMatches(room, message.password)) {
      send(socket, { type: 'error', message: 'That lobby password is incorrect.' });
      return;
    }
    if ([room.players.w, room.players.b].some((slot) => slot.accountId === player.identity.id)) {
      send(socket, { type: 'error', message: 'Players cannot spectate their own game.' });
      return;
    }
    if (![room.players.w, room.players.b].some((slot) => slot.socket?.readyState === WebSocket.OPEN)) {
      send(socket, { type: 'error', message: 'That game is no longer active.' });
      return;
    }
    if (player.room) leaveRoom(player);
    player.room = room;
    player.role = 'spectator';
    room.spectators.add(player);
    room.expiresAt = Date.now() + roomLifetimeMs;
    send(socket, {
      type: 'spectator-start',
      code: room.code,
      players: {
        w: room.players.w.name,
        b: room.players.b.name,
      },
      playerProfiles: roomPlayerProfiles(room),
      playerCountries: {
        w: room.players.w.countryCode || null,
        b: room.players.b.countryCode || null,
      },
      ...roomPosition(room),
      waiting: !(room.players.w.socket?.readyState === WebSocket.OPEN
        && room.players.b.socket?.readyState === WebSocket.OPEN),
      spectators: room.spectators.size,
      playerChat: room.playerChat,
      spectatorChat: room.spectatorChat,
    });
    broadcast(room, { type: 'spectator-count', count: room.spectators.size });
    return;
  }

  const room = player.room;
  if (!room) {
    send(socket, { type: 'error', message: 'Join or create a room before sending game actions.' });
    return;
  }

  if (message.type === 'chat-send') {
    const isSpectator = player.role === 'spectator' && room.spectators.has(player);
    const isPlayer = player.role === 'player' && player.color
      && room.players[player.color]?.socket === socket;
    if (!isSpectator && !isPlayer) {
      send(socket, { type: 'error', message: 'Join the room before sending a chat message.' });
      return;
    }
    if (typeof message.text !== 'string') {
      send(socket, { type: 'error', message: 'Chat messages must be text.' });
      return;
    }
    const text = message.text.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!text || text.length > maxChatMessageLength) {
      send(socket, { type: 'error', message: `Chat messages must be 1–${maxChatMessageLength} characters.` });
      return;
    }
    const now = Date.now();
    player.chatTimestamps = (player.chatTimestamps || []).filter((timestamp) => now - timestamp < chatRateWindowMs);
    if (player.chatTimestamps.length >= chatRateLimit) {
      send(socket, { type: 'error', message: 'You are sending chat messages too quickly. Please wait a moment.' });
      return;
    }
    player.chatTimestamps.push(now);
    sendRoomChat(room, player, text);
    return;
  }

  if (player.role === 'spectator' || !player.color || room.players[player.color]?.socket !== socket) {
    send(socket, { type: 'error', message: 'Join or create a room before sending game actions.' });
    return;
  }

  if (room.rematch && room.rematch.expiresAt <= Date.now()) {
    const requestColor = room.rematch.by;
    const responseColor = requestColor === 'w' ? 'b' : 'w';
    closeRematchChallenge(room.rematch.challengeId, room.players[requestColor].accountId);
    room.rematch = null;
    send(room.players[requestColor].socket, { type: 'rematch-expired' });
    send(room.players[responseColor].socket, { type: 'rematch-expired' });
  }

  if (message.type === 'offer-draw') {
    if (room.gameEnded) {
      send(socket, { type: 'error', message: 'This game has already ended.' });
      return;
    }
    if (room.variant.noDraws) {
      send(socket, { type: 'error', message: 'Draw offers are disabled by this room’s custom rules.' });
      return;
    }
    if (!room.chess.history().length) {
      send(socket, { type: 'error', message: 'Play at least one move before offering a draw.' });
      return;
    }
    if (room.drawOfferBy) {
      send(socket, { type: 'error', message: 'A draw offer is already awaiting a response.' });
      return;
    }
    const opponentColor = player.color === 'w' ? 'b' : 'w';
    const opponent = room.players[opponentColor];
    if (opponent.socket?.readyState !== WebSocket.OPEN) {
      send(socket, { type: 'error', message: 'Your opponent must be connected to receive a draw offer.' });
      return;
    }
    room.drawOfferBy = player.color;
    send(socket, { type: 'draw-offer-sent' });
    send(opponent.socket, {
      type: 'draw-offered',
      color: player.color,
      name: player.identity.username,
    });
    return;
  }

  if (message.type === 'draw-response') {
    if (room.gameEnded || typeof message.accept !== 'boolean') {
      send(socket, { type: 'error', message: 'That draw response is invalid.' });
      return;
    }
    const opponentColor = player.color === 'w' ? 'b' : 'w';
    if (room.drawOfferBy !== opponentColor) {
      send(socket, { type: 'error', message: 'There is no opponent draw offer to respond to.' });
      return;
    }
    const offerer = room.players[opponentColor];
    room.drawOfferBy = null;
    if (!message.accept) {
      send(offerer.socket, { type: 'draw-offer-declined' });
      return;
    }
    room.gameEnded = true;
    room.termination = 'draw';
    room.resultWhiteScore = 0.5;
    await persistRoomSession(room);
    broadcast(room, { type: 'draw-agreed' });
    await recordOnlineResult(room, 0.5, 'draw');
    return;
  }

  if (message.type === 'rematch-request') {
    if (!room.gameEnded || message.gameId !== room.gameId) {
      send(socket, { type: 'error', message: 'A rematch can only be requested for the completed game.' });
      return;
    }
    if (room.rematch) {
      send(socket, { type: 'error', message: 'A rematch request is already pending.' });
      return;
    }
    const opponentColor = player.color === 'w' ? 'b' : 'w';
    const opponent = room.players[opponentColor];
    const opponentConnected = opponent.socket?.readyState === WebSocket.OPEN;
    if (!opponentConnected && !opponent.accountId) {
      send(socket, { type: 'error', message: 'This opponent cannot receive an inbox rematch request.' });
      return;
    }
    const requestId = crypto.randomUUID();
    let challengeId = null;
    if (!opponentConnected) {
      const challenge = await createSocialGameChallenge({
        p_sender_id: player.identity.id,
        p_username_key: opponent.name.toLowerCase(),
        p_challenge_type: 'rematch',
        p_room_code: room.code,
        p_scheduled_at: null,
      }, 'rematch');
      if (challenge.status === 'already_pending'
        && (challenge.challengeType !== 'rematch' || challenge.roomCode !== room.code)) {
        send(socket, {
          type: 'error',
          message: 'Resolve your existing pending challenge before sending a rematch request.',
        });
        return;
      }
      challengeId = challenge.id;
      if (!challengeId) throw new Error('The rematch inbox notification could not be saved.');
    }
    room.rematch = {
      requestId,
      gameId: room.gameId,
      by: player.color,
      ...(challengeId ? { challengeId } : {}),
      expiresAt: Date.now() + (challengeId ? roomLifetimeMs : rematchRequestLifetimeMs),
    };
    if (challengeId) room.expiresAt = Date.now() + roomLifetimeMs;
    send(socket, { type: 'rematch-waiting', requestId, gameId: room.gameId });
    if (opponentConnected) {
      send(opponent.socket, {
        type: 'rematch-offered',
        requestId,
        gameId: room.gameId,
        name: player.identity.username,
      });
    }
    return;
  }

  if (message.type === 'rematch-cancel') {
    if (!room.rematch || room.rematch.by !== player.color
      || message.requestId !== room.rematch.requestId
      || message.gameId !== room.rematch.gameId || room.gameId !== room.rematch.gameId) {
      send(socket, { type: 'error', message: 'That rematch request is no longer active.' });
      return;
    }
    const opponent = room.players[player.color === 'w' ? 'b' : 'w'];
    closeRematchChallenge(room.rematch.challengeId, player.identity.id);
    room.rematch = null;
    send(socket, { type: 'rematch-request-cancelled' });
    send(opponent.socket, { type: 'rematch-cancelled', message: 'Your opponent cancelled the rematch request.' });
    return;
  }

  if (message.type === 'rematch-response') {
    const pending = room.rematch;
    if (!room.gameEnded || !pending || pending.by === player.color
      || message.accept !== true && message.accept !== false
      || message.requestId !== pending.requestId || message.gameId !== pending.gameId
      || room.gameId !== pending.gameId) {
      send(socket, { type: 'error', message: 'That rematch response is no longer active.' });
      return;
    }
    const requester = room.players[pending.by];
    if (requester.socket?.readyState !== WebSocket.OPEN
      || room.players[player.color].socket?.readyState !== WebSocket.OPEN) {
      room.rematch = null;
      send(socket, { type: 'rematch-opponent-disconnected', message: 'Your opponent disconnected before the rematch started.' });
      return;
    }
    if (pending.challengeId) {
      await callSocialRpc('openboard_respond_game_challenge', {
        p_user_id: player.identity.id,
        p_challenge_id: pending.challengeId,
        p_accept: message.accept,
      });
    }
    room.rematch = null;
    if (!message.accept) {
      send(requester.socket, { type: 'rematch-declined' });
      send(socket, { type: 'rematch-declined-confirmed' });
      return;
    }
    const previousWhite = room.players.w;
    room.players.w = room.players.b;
    room.players.b = previousWhite;
    for (const color of ['w', 'b']) {
      const currentSocket = room.players[color].socket;
      const connectedPlayer = playersBySocket.get(currentSocket);
      if (connectedPlayer) connectedPlayer.color = color;
    }
    configureRoomChess(room);
    room.gameId = crypto.randomUUID();
    room.gameEnded = false;
    room.termination = null;
    room.resultWhiteScore = null;
    room.drawOfferBy = null;
    room.ratingSettlementStarted = false;
    room.actionLog = [];
    room.lastMoveAt = null;
    room.dbVersion = undefined;
    room.expiresAt = Date.now() + roomLifetimeMs;
    await persistRoomSession(room);
    send(room.players.w.socket, { type: 'rematch-accepted' });
    send(room.players.b.socket, { type: 'rematch-accepted' });
    const players = { w: room.players.w.name, b: room.players.b.name };
    const playerCountries = {
      w: room.players.w.countryCode || null,
      b: room.players.b.countryCode || null,
    };
    broadcastSpectators(room, {
      type: 'spectator-start',
      code: room.code,
      players,
      playerProfiles: roomPlayerProfiles(room),
      playerCountries,
      ...roomPosition(room),
      waiting: false,
      spectatorChat: room.spectatorChat,
    });
    for (const color of ['w', 'b']) {
      send(room.players[color].socket, {
        type: 'game-start',
        code: room.code,
        players,
        playerProfiles: roomPlayerProfiles(room),
        playerCountries,
        ...roomPosition(room),
        spectators: room.spectators.size,
        playerChat: room.playerChat,
        spectatorChat: room.spectatorChat,
        color,
        rematch: true,
      });
    }
    return;
  }

  if (message.type === 'shot') {
    if (room.gameEnded) {
      send(socket, { type: 'error', message: 'This game has already ended.' });
      return;
    }
    if (room.variant.projectiles?.enabled !== true) {
      send(socket, { type: 'error', message: 'Projectiles are not enabled in this room.' });
      return;
    }
    if (player.color !== room.chess.turn()) {
      send(socket, { type: 'error', message: 'It is not your turn.' });
      return;
    }
    const from = message.from;
    const to = message.to;
    const boardSize = roomBoardSize(room);
    if (!parseBoardSquare(from, boardSize) || !parseBoardSquare(to, boardSize)) {
      send(socket, { type: 'error', message: 'Invalid projectile coordinates.' });
      return;
    }
    if (!roomProjectileTargets(room, from).has(to)) {
      send(socket, { type: 'error', message: 'The server rejected that projectile shot.' });
      return;
    }
    const victim = room.chess.get(to);
    if (!victim || victim.color === player.color) {
      send(socket, { type: 'error', message: 'The server rejected that projectile shot.' });
      return;
    }
    const shooterDefinition = room.variant.customPieces.find((candidate) =>
      candidate.id === room.customPieceBySquare.get(from));
    room.chess.remove(to);
    room.customMovementBySquare.delete(to);
    room.customPieceBySquare.delete(to);
    roomApplyCrush(room, player.color, to, shooterDefinition);
    room.infectedSquares = new Set();
    roomPassTurn(room);
    room.actionLog.push({ type: 'shot', from, to });
    room.lastMoveAt = Date.now();
    room.expiresAt = Date.now() + roomLifetimeMs;
    const shotGameOver = isRoomGameOver(room);
    let whiteScore = null;
    if (shotGameOver) {
      room.gameEnded = true;
      room.termination = roomTermination(room);
      whiteScore = roomIsCheckmate(room) || (roomIsStalemate(room) && room.variant.noDraws)
        ? room.chess.turn() === 'w' ? 0 : 1
        : 0.5;
      room.resultWhiteScore = whiteScore;
    }
    await persistRoomSession(room);
    broadcast(room, {
      type: 'shot',
      color: player.color,
      from,
      to,
      ...roomPosition(room),
      turn: room.chess.turn(),
      gameOver: shotGameOver,
    });
    if (shotGameOver) {
      broadcast(room, {
        type: 'game-ended',
        gameId: room.gameId,
        termination: room.termination,
        whiteScore,
      });
      await recordOnlineResult(room, whiteScore, room.termination);
    }
    return;
  }

  if (message.type === 'move') {
    if (room.gameEnded) {
      send(socket, { type: 'error', message: 'This game has already ended.' });
      return;
    }
    if (player.color !== room.chess.turn()) {
      send(socket, { type: 'error', message: 'It is not your turn.' });
      return;
    }
    const from = message.from;
    const to = message.to;
    const promotion = message.promotion;
    const boardSize = roomBoardSize(room);
    if (!parseBoardSquare(from, boardSize) || !parseBoardSquare(to, boardSize)
      || (promotion !== undefined && !['q', 'r', 'b', 'n'].includes(promotion))
      || (message.customPromotionId !== undefined && typeof message.customPromotionId !== 'string')) {
      send(socket, { type: 'error', message: 'Invalid move coordinates.' });
      return;
    }
    const move = makeRoomMove(room, from, to, promotion, false, message.customPromotionId ?? null);
    if (!move) {
      send(socket, { type: 'error', message: 'The server rejected that illegal move.' });
      return;
    }
    if (room.drawOfferBy && room.drawOfferBy !== player.color) {
      send(room.players[room.drawOfferBy].socket, {
        type: 'draw-offer-declined',
        reason: 'move',
      });
      room.drawOfferBy = null;
    }
    room.actionLog.push({
      type: 'move', from: move.from, to: move.to,
      ...(move.promotion ? { promotion: move.promotion } : {}),
      ...(move.customPromotionId ? { customPromotionId: move.customPromotionId } : {}),
    });
    room.lastMoveAt = Date.now();
    room.expiresAt = Date.now() + roomLifetimeMs;
    const moveGameOver = isRoomGameOver(room);
    let whiteScore = null;
    if (moveGameOver) {
      room.gameEnded = true;
      room.termination = roomTermination(room);
      whiteScore = roomIsCheckmate(room) || (roomIsStalemate(room) && room.variant.noDraws)
        ? room.chess.turn() === 'w' ? 0 : 1
        : 0.5;
      room.resultWhiteScore = whiteScore;
    }
    await persistRoomSession(room);
    broadcast(room, {
      type: 'move',
      color: player.color,
      from: move.from,
      to: move.to,
      promotion: move.promotion,
      ...(move.customPromotionId ? { customPromotionId: move.customPromotionId } : {}),
      san: move.san,
      ...roomPosition(room),
      turn: room.chess.turn(),
      gameOver: moveGameOver,
    });
    if (moveGameOver) {
      broadcast(room, {
        type: 'game-ended',
        gameId: room.gameId,
        termination: room.termination,
        whiteScore,
      });
      await recordOnlineResult(room, whiteScore, room.termination);
    }
    return;
  }

  if (message.type === 'resign') {
    if (room.gameEnded) {
      send(socket, { type: 'error', message: 'This game has already ended.' });
      return;
    }
    room.gameEnded = true;
    room.termination = 'resignation';
    const whiteScore = player.color === 'w' ? 0 : 1;
    room.resultWhiteScore = whiteScore;
    await persistRoomSession(room);
    broadcast(room, { type: 'resigned', color: player.color, gameId: room.gameId });
    broadcast(room, {
      type: 'game-ended',
      gameId: room.gameId,
      termination: room.termination,
      whiteScore,
    });
    if (room.chess.history().length) {
      await recordOnlineResult(room, whiteScore, room.termination);
    } else {
      broadcast(room, { type: 'rating-not-counted' });
    }
    return;
  }

  send(socket, { type: 'error', message: 'Unsupported game action.' });
}

const server = http.createServer(async (request, response) => {
  const requestUrl = new URL(request.url, 'http://localhost');
  if (requestUrl.pathname === '/community/members') {
    addAuthCorsHeaders(request, response);
    if (request.headers.origin && !isAllowedOrigin(request.headers.origin)) {
      response.writeHead(403).end();
      return;
    }
    if (request.method === 'OPTIONS') {
      response.writeHead(204, {
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type',
        'Access-Control-Max-Age': '600',
      }).end();
      return;
    }
    if (request.method !== 'GET') {
      response.writeHead(405, { Allow: 'GET, OPTIONS' }).end();
      return;
    }
    if (!allowSocialRequest(request, response)) return;
    const search = requestUrl.searchParams.get('search')?.trim() || '';
    const countryCode = requestUrl.searchParams.get('country')?.toUpperCase() || '';
    const sort = requestUrl.searchParams.get('sort') || 'name';
    const ratedOnly = requestUrl.searchParams.get('rated') === 'true';
    if ((search && !/^[A-Za-z0-9_]{1,20}$/.test(search))
      || (countryCode && !/^[A-Z]{2}$/.test(countryCode))
      || !['name', 'rating'].includes(sort)
      || (requestUrl.searchParams.has('rated') && !['true', 'false'].includes(requestUrl.searchParams.get('rated')))) {
      sendSocialResponse(response, 400, { message: 'Choose a valid member search, country, rating filter, and sort order.' });
      return;
    }
    try {
      sendSocialResponse(response, 200, await loadPublicMembers({ search, countryCode, ratedOnly, sort }));
    } catch (error) {
      console.error('Members directory request failed:', error.message);
      sendSocialResponse(response, 503, { message: publicServiceError(error, 'The members directory is temporarily unavailable.') });
    }
    return;
  }
  const isSocialRequest = requestUrl.pathname === '/social' || requestUrl.pathname.startsWith('/social/');
  if (isSocialRequest) {
    addAuthCorsHeaders(request, response);
    if (request.headers.origin && !isAllowedOrigin(request.headers.origin)) {
      response.writeHead(403).end();
      return;
    }
    if (request.method === 'OPTIONS') {
      response.writeHead(204, {
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type',
        'Access-Control-Max-Age': '600',
      }).end();
      return;
    }
    if (!['GET', 'POST'].includes(request.method)) {
      response.writeHead(405, { Allow: 'GET, POST, OPTIONS' }).end();
      return;
    }
    if (!allowSocialRequest(request, response)) return;

    try {
      const [, accessToken] = /^Bearer\s+(.+)$/i.exec(request.headers.authorization || '') || [];
      if (!accessToken) {
        sendSocialResponse(response, 401, { message: 'Sign in to use friends and messages.' });
        return;
      }
      const identity = await authenticateAccessToken(accessToken);
      let result;

      if (request.method === 'GET' && requestUrl.pathname === '/social/overview') {
        result = await loadSocialOverview(identity.id);
      } else if (request.method === 'GET' && requestUrl.pathname === '/social/history/online') {
        result = await callSocialRpc('openboard_load_online_game_history', { p_user_id: identity.id });
      } else if (request.method === 'POST' && requestUrl.pathname === '/social/challenges') {
        const body = await readJsonBody(request);
        const username = typeof body?.username === 'string' ? body.username.trim() : '';
        const challengeType = body?.challengeType;
        const roomCode = typeof body?.roomCode === 'string' ? body.roomCode.trim().toUpperCase() : null;
        const scheduledAt = typeof body?.scheduledAt === 'string' ? new Date(body.scheduledAt) : null;
        const metadata = normalizeChallengeMetadata(body?.metadata);
        if (!/^[A-Za-z0-9_]{3,20}$/.test(username)
          || !['now', 'scheduled'].includes(challengeType)
          || !metadata
          || (challengeType === 'now'
            && (!roomCode || !/^[A-Z0-9]{6}$/.test(roomCode) || body?.scheduledAt != null))
          || (challengeType === 'scheduled'
            && (body?.roomCode != null || !scheduledAt || Number.isNaN(scheduledAt.getTime())
              || scheduledAt.getTime() < Date.now() + 60_000))) {
          sendSocialResponse(response, 400, { message: 'Choose a player and provide a valid play-now or future scheduled challenge.' });
          return;
        }
        result = await createSocialGameChallenge({
          p_sender_id: identity.id,
          p_username_key: username.toLowerCase(),
          p_challenge_type: challengeType,
          p_room_code: roomCode,
          p_scheduled_at: scheduledAt?.toISOString() || null,
          p_metadata: metadata,
        }, challengeType);
        sendSocialResponse(response, 200, result);
        return;
      } else if (request.method === 'POST' && requestUrl.pathname === '/social/challenges/cancel') {
        const body = await readJsonBody(request);
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body?.challengeId || '')) {
          sendSocialResponse(response, 400, { message: 'Choose a valid pending challenge to cancel.' });
          return;
        }
        try {
          result = await callSocialRpc('openboard_cancel_game_challenge', {
            p_user_id: identity.id,
            p_challenge_id: body.challengeId,
          });
        } catch (error) {
          if (!error.schemaMissing) throw error;
          result = await cancelLegacyPendingChallenge(identity.id, body.challengeId);
        }
      } else if (request.method === 'GET' && requestUrl.pathname === '/social/notifications/sync') {
        const overview = await loadSocialOverview(identity.id);
        let notifications;
        let legacyNotifications = false;
        try {
          notifications = await callSocialRpc('openboard_list_notifications', { p_user_id: identity.id });
        } catch (error) {
          if (!error.schemaMissing) throw error;
          legacyNotifications = true;
          notifications = deriveLegacyChallengeNotifications(overview);
        }
        result = {
          overview,
          notifications: Array.isArray(notifications) ? notifications : [],
          serverNow: new Date().toISOString(),
          ...(legacyNotifications ? { legacyNotifications: true } : {}),
        };
      } else if (request.method === 'GET' && requestUrl.pathname === '/social/notifications') {
        try {
          result = await callSocialRpc('openboard_list_notifications', { p_user_id: identity.id });
        } catch (error) {
          if (!error.schemaMissing) throw error;
          result = deriveLegacyChallengeNotifications(await loadSocialOverview(identity.id));
        }
      } else if (request.method === 'POST' && requestUrl.pathname === '/social/notifications/read') {
        const body = await readJsonBody(request);
        const ids = Array.isArray(body?.notificationIds)
          ? body.notificationIds.filter((id) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))
          : null;
        try {
          result = await callSocialRpc('openboard_mark_notifications_read', {
            p_user_id: identity.id,
            p_notification_ids: body?.all === true ? null : ids,
            p_all: body?.all === true,
          });
        } catch (error) {
          if (!error.schemaMissing) throw error;
          result = { marked: 0 };
        }
      } else if (request.method === 'POST' && requestUrl.pathname === '/social/notifications/hide') {
        const body = await readJsonBody(request);
        const ids = Array.isArray(body?.notificationIds)
          ? body.notificationIds.filter((id) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))
          : [];
        if (!ids.length) {
          sendSocialResponse(response, 400, { message: 'Choose a valid notification to hide.' });
          return;
        }
        try {
          result = await callSocialRpc('openboard_hide_notifications', {
            p_user_id: identity.id,
            p_notification_ids: ids,
          });
        } catch (error) {
          if (!error.schemaMissing) throw error;
          result = { hidden: 0 };
        }
      } else if (request.method === 'GET' && requestUrl.pathname === '/social/games') {
        try {
          result = await callSocialRpc('openboard_load_online_games', { p_user_id: identity.id });
        } catch (error) {
          if (!error.schemaMissing) throw error;
          result = [];
        }
      } else if (request.method === 'POST' && requestUrl.pathname === '/social/games') {
        sendSocialResponse(response, 403, {
          message: 'Online game state is saved by the room server and cannot be written directly.' ,
        });
        return;
      } else if (request.method === 'POST' && requestUrl.pathname === '/social/challenges/respond') {
        const body = await readJsonBody(request);
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body?.challengeId || '')
          || typeof body?.accept !== 'boolean') {
          sendSocialResponse(response, 400, { message: 'Choose a valid challenge and response.' });
          return;
        }
        result = await callSocialRpc('openboard_respond_game_challenge', {
          p_user_id: identity.id,
          p_challenge_id: body.challengeId,
          p_accept: body.accept,
        });
      } else if (request.method === 'POST' && requestUrl.pathname === '/social/friends/request') {
        const body = await readJsonBody(request);
        const username = typeof body?.username === 'string' ? body.username.trim() : '';
        if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) {
          sendSocialResponse(response, 400, { message: 'Enter a username with 3–20 letters, numbers, or underscores.' });
          return;
        }
        result = await callSocialRpc('openboard_send_friend_request', {
          p_sender_id: identity.id,
          p_username_key: username.toLowerCase(),
        });
        if (result.status === 'not_found') {
          sendSocialResponse(response, 404, { message: 'No player was found with that username.' });
          return;
        }
        sendSocialResponse(response, 200, result);
        return;
      } else if (request.method === 'POST' && requestUrl.pathname === '/social/friends/respond') {
        const body = await readJsonBody(request);
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body?.requestId || '')
          || typeof body?.accept !== 'boolean') {
          sendSocialResponse(response, 400, { message: 'Choose a valid friend request and response.' });
          return;
        }
        result = await callSocialRpc('openboard_respond_friend_request', {
          p_user_id: identity.id,
          p_request_id: body.requestId,
          p_accept: body.accept,
        });
      } else if (request.method === 'POST' && requestUrl.pathname === '/social/blocks') {
        const body = await readJsonBody(request);
        const username = typeof body?.username === 'string' ? body.username.trim() : '';
        if (!/^[A-Za-z0-9_]{3,20}$/.test(username) || typeof body?.block !== 'boolean') {
          sendSocialResponse(response, 400, { message: 'Choose a player and whether to block or unblock them.' });
          return;
        }
        result = await callSocialRpc('openboard_block_user', {
          p_user_id: identity.id,
          p_target_username_key: username.toLowerCase(),
          p_block: body.block,
        });
      } else if (request.method === 'POST' && requestUrl.pathname === '/social/messages') {
        const body = await readJsonBody(request);
        const username = typeof body?.username === 'string' ? body.username.trim() : '';
        const text = typeof body?.text === 'string'
          ? body.text.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()
          : '';
        if (!/^[A-Za-z0-9_]{3,20}$/.test(username) || !text || text.length > 1000) {
          sendSocialResponse(response, 400, { message: 'Enter a valid friend username and a message up to 1,000 characters.' });
          return;
        }
        result = await callSocialRpc('openboard_send_direct_message', {
          p_sender_id: identity.id,
          p_recipient_username_key: username.toLowerCase(),
          p_body: text,
        });
      } else {
        const messagePath = /^\/social\/messages\/([0-9a-f-]+)$/i.exec(requestUrl.pathname);
        if (request.method !== 'GET' || !messagePath
          || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(messagePath[1])) {
          sendSocialResponse(response, 404, { message: 'That social feature was not found.' });
          return;
        }
        result = await callSocialRpc('openboard_load_direct_messages', {
          p_user_id: identity.id,
          p_peer_id: messagePath[1],
        });
      }

      sendSocialResponse(response, 200, result);
    } catch (error) {
      const message = publicServiceError(error, 'The social service is temporarily unavailable.');
      const statusCode = error.statusCode
        || (/sign in|sign-in expired|invalid.*token/i.test(message) ? 401 : 503);
      if (statusCode >= 500) console.error('Social request failed:', message);
      sendSocialResponse(response, statusCode, { message });
    }
    return;
  }

  const publicProfileMatch = /^\/profiles\/([^/]+)$/.exec(requestUrl.pathname);
  const isOwnProfileRequest = requestUrl.pathname === '/profile/me';
  if (publicProfileMatch || isOwnProfileRequest) {
    addAuthCorsHeaders(request, response);
    if (request.headers.origin && !isAllowedOrigin(request.headers.origin)) {
      response.writeHead(403).end();
      return;
    }
    if (request.method === 'OPTIONS') {
      response.writeHead(204, {
        'Access-Control-Allow-Methods': 'GET, PATCH, OPTIONS',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type',
        'Access-Control-Max-Age': '600',
      }).end();
      return;
    }
    if (request.method !== 'GET' && !(isOwnProfileRequest && request.method === 'PATCH')) {
      response.writeHead(405, { Allow: isOwnProfileRequest ? 'GET, PATCH, OPTIONS' : 'GET, OPTIONS' }).end();
      return;
    }
    try {
      let profile;
      let viewerIdentity = null;
      if (isOwnProfileRequest) {
        const [, accessToken] = /^Bearer\s+(.+)$/i.exec(request.headers.authorization || '') || [];
        if (!accessToken) {
          response.writeHead(401, {
            'Cache-Control': 'no-store',
            'Content-Type': 'application/json; charset=utf-8',
          }).end(JSON.stringify({ message: 'Sign in to view your player profile.' }));
          return;
        }
        const identity = await authenticateAccessToken(accessToken);
        if (request.method === 'PATCH') {
          const body = await readJsonBody(request, 200000);
          const countryCode = body?.countryCode == null
            ? null
            : typeof body.countryCode === 'string' ? body.countryCode.trim() : body.countryCode;
          const bio = body?.bio == null ? null : body.bio;
          const avatarData = body?.avatarData == null ? null : body.avatarData;
          if (countryCode !== null && (typeof countryCode !== 'string' || !/^[A-Za-z]{2}$/.test(countryCode))) {
            response.writeHead(400, {
              'Cache-Control': 'no-store',
              'Content-Type': 'application/json; charset=utf-8',
            }).end(JSON.stringify({ message: 'Choose a valid country or region.' }));
            return;
          }
          if (bio !== null && (typeof bio !== 'string' || bio.length > 160)) {
            response.writeHead(400, {
              'Cache-Control': 'no-store',
              'Content-Type': 'application/json; charset=utf-8',
            }).end(JSON.stringify({ message: 'Your bio must be 160 characters or fewer.' }));
            return;
          }
          if (avatarData !== null && (typeof avatarData !== 'string'
            || (avatarData !== '' && (!/^data:image\/webp;base64,[A-Za-z0-9+/]+=*$/.test(avatarData)
              || avatarData.length > 180000)))) {
            response.writeHead(400, {
              'Cache-Control': 'no-store',
              'Content-Type': 'application/json; charset=utf-8',
            }).end(JSON.stringify({ message: 'Choose a valid profile image.' }));
            return;
          }
          if (countryCode === null && bio === null && avatarData === null) {
            response.writeHead(400, {
              'Cache-Control': 'no-store',
              'Content-Type': 'application/json; charset=utf-8',
            }).end(JSON.stringify({ message: 'There are no profile changes to save.' }));
            return;
          }
          await callSocialRpc('openboard_update_profile', {
            p_user_id: identity.id,
            p_country_code: countryCode?.toUpperCase() || null,
            p_bio: bio,
            p_avatar_data: avatarData,
          });
          const result = await loadProfile('id', identity.id);
          if (!result) throw new Error('Your player profile could not be found.');
          result.isOwnProfile = true;
          response.writeHead(200, {
            'Cache-Control': 'no-store',
            'Content-Type': 'application/json; charset=utf-8',
          }).end(JSON.stringify(result));
          return;
        }
        profile = await loadProfile('id', identity.id);
        if (profile) profile.isOwnProfile = true;
      } else {
        const [, accessToken] = /^Bearer\s+(.+)$/i.exec(request.headers.authorization || '') || [];
        if (accessToken) viewerIdentity = await authenticateAccessToken(accessToken);
        let username;
        try {
          username = decodeURIComponent(publicProfileMatch[1]);
        } catch {
          response.writeHead(400, {
            'Cache-Control': 'no-store',
            'Content-Type': 'application/json; charset=utf-8',
          }).end(JSON.stringify({ message: 'Enter a valid player username.' }));
          return;
        }
        if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) {
          response.writeHead(400, {
            'Cache-Control': 'no-store',
            'Content-Type': 'application/json; charset=utf-8',
          }).end(JSON.stringify({ message: 'Enter a valid player username.' }));
          return;
        }
        profile = await loadProfile('username_key', username.toLowerCase());
        if (profile && viewerIdentity) {
          profile.isOwnProfile = profile.id === viewerIdentity.id
            || profile.username.toLowerCase() === viewerIdentity.username.toLowerCase();
        }
      }
      if (!profile) {
        response.writeHead(404, {
          'Cache-Control': 'no-store',
          'Content-Type': 'application/json; charset=utf-8',
        }).end(JSON.stringify({ message: 'No player profile was found for that username.' }));
        return;
      }
      response.writeHead(200, {
        'Cache-Control': 'no-store',
        'Content-Type': 'application/json; charset=utf-8',
      }).end(JSON.stringify(profile));
    } catch (error) {
      console.error('Player profile request failed:', error.message);
      response.writeHead(503, {
        'Cache-Control': 'no-store',
        'Content-Type': 'application/json; charset=utf-8',
      }).end(JSON.stringify({ message: publicServiceError(error, 'Player profiles are temporarily unavailable.') }));
    }
    return;
  }
  if (['/auth/signup', '/auth/username', '/auth/recover', '/auth/verify-recovery'].includes(requestUrl.pathname)) {
    const isSignup = requestUrl.pathname === '/auth/signup';
    const isRecovery = requestUrl.pathname === '/auth/recover';
    const isRecoveryVerification = requestUrl.pathname === '/auth/verify-recovery';
    addAuthCorsHeaders(request, response);
    if (request.headers.origin && !isAllowedOrigin(request.headers.origin)) {
      response.writeHead(403).end();
      return;
    }
    if (request.method === 'OPTIONS') {
      response.writeHead(204, {
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '600',
      }).end();
      return;
    }
    if (request.method !== 'POST') {
      response.writeHead(405, { Allow: 'POST, OPTIONS' }).end();
      return;
    }
    if (!allowAccountRequest(request, response)) return;
    let credentials;
    try {
      credentials = await readJsonBody(request);
    } catch (error) {
      response.writeHead(400, {
        'Cache-Control': 'no-store',
        'Content-Type': 'application/json; charset=utf-8',
      }).end(JSON.stringify({ message: error.message }));
      return;
    }
    if (isSignup) {
      const username = typeof credentials?.username === 'string' ? credentials.username.trim() : '';
      const email = typeof credentials?.email === 'string' ? credentials.email.trim() : '';
      const password = typeof credentials?.password === 'string' ? credentials.password : '';
      if (!/^[A-Za-z0-9_]{3,20}$/.test(username)
        || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        || email.length > 254
        || password.length < 8
        || password.length > 72) {
        response.writeHead(400, {
          'Cache-Control': 'no-store',
          'Content-Type': 'application/json; charset=utf-8',
        }).end(JSON.stringify({ message: 'Enter a valid username, email address, and password.' }));
        return;
      }
      let redirectTo;
      try {
        redirectTo = validateSignupRedirectUrl(credentials?.redirectTo, request.headers.origin);
      } catch (error) {
        response.writeHead(400, {
          'Cache-Control': 'no-store',
          'Content-Type': 'application/json; charset=utf-8',
        }).end(JSON.stringify({ message: error.message }));
        return;
      }
      try {
        const { status, result } = await createAccountWithCountry({
          username,
          email,
          password,
          countryCode: countryCodeForRequest(request),
          redirectTo,
        });
        response.writeHead(status >= 200 && status < 300 ? status : status === 400 || status === 422 ? status : 503, {
          'Cache-Control': 'no-store',
          'Content-Type': 'application/json; charset=utf-8',
        }).end(JSON.stringify(result));
      } catch (error) {
        console.error('Account signup failed:', error.message);
        response.writeHead(503, {
          'Cache-Control': 'no-store',
          'Content-Type': 'application/json; charset=utf-8',
        }).end(JSON.stringify({ message: publicServiceError(error, 'The account service is unavailable right now. Try again later.') }));
      }
      return;
    }
    if (isRecoveryVerification) {
      const identity = typeof credentials?.identity === 'string' ? credentials.identity.trim() : '';
      const token = typeof credentials?.token === 'string' ? credentials.token.trim() : '';
      if ((!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identity) && !/^[A-Za-z0-9_]{3,20}$/.test(identity))
        || !/^\d{6}$/.test(token)) {
        response.writeHead(400, {
          'Cache-Control': 'no-store',
          'Content-Type': 'application/json; charset=utf-8',
        }).end(JSON.stringify({ message: 'Enter the account email or username and the six-digit recovery code.' }));
        return;
      }
      try {
        const session = await verifyPasswordRecovery(identity, token);
        response.writeHead(200, {
          'Cache-Control': 'no-store',
          'Content-Type': 'application/json; charset=utf-8',
        }).end(JSON.stringify(session));
      } catch (error) {
        if (error.statusCode !== 400) {
          console.error('Password recovery code verification failed:', error.message);
        }
        response.writeHead(error.statusCode || 503, {
          'Cache-Control': 'no-store',
          'Content-Type': 'application/json; charset=utf-8',
        }).end(JSON.stringify({
          message: error.statusCode === 400
            ? error.message
            : publicServiceError(error, 'The account service is unavailable right now. Try again later.'),
        }));
      }
      return;
    }
    if (isRecovery) {
      const identity = typeof credentials?.identity === 'string' ? credentials.identity.trim() : '';
      let redirectUrl;
      try {
        redirectUrl = new URL(credentials?.redirectTo);
      } catch {
        response.writeHead(400, {
          'Cache-Control': 'no-store',
          'Content-Type': 'application/json; charset=utf-8',
        }).end(JSON.stringify({ message: 'Enter a valid password-reset link destination.' }));
        return;
      }
      if (!isAllowedOrigin(redirectUrl.origin) || !['https:', 'http:'].includes(redirectUrl.protocol)) {
        response.writeHead(400, {
          'Cache-Control': 'no-store',
          'Content-Type': 'application/json; charset=utf-8',
        }).end(JSON.stringify({ message: 'Password-reset links can only return to an approved website.' }));
        return;
      }
      if (!identity || identity.length > 254
        || (!identity.includes('@') && !/^[A-Za-z0-9_]{3,20}$/.test(identity))) {
        response.writeHead(400, {
          'Cache-Control': 'no-store',
          'Content-Type': 'application/json; charset=utf-8',
        }).end(JSON.stringify({ message: 'Enter a valid account email or username.' }));
        return;
      }
      try {
        await sendPasswordRecovery(identity, redirectUrl.toString());
        response.writeHead(200, {
          'Cache-Control': 'no-store',
          'Content-Type': 'application/json; charset=utf-8',
        }).end(JSON.stringify({
          message: 'If an account exists for that email or username, password reset instructions have been sent.',
        }));
      } catch (error) {
        console.error('Password recovery request failed:', error.message);
        response.writeHead(503, {
          'Cache-Control': 'no-store',
          'Content-Type': 'application/json; charset=utf-8',
        }).end(JSON.stringify({ message: publicServiceError(error, 'The account service is unavailable right now. Try again later.') }));
      }
      return;
    }

    const username = typeof credentials?.username === 'string' ? credentials.username.trim() : '';
    const password = typeof credentials?.password === 'string' ? credentials.password : '';
    if (!/^[A-Za-z0-9_]{3,20}$/.test(username) || password.length < 8 || password.length > 72) {
      response.writeHead(400, {
        'Cache-Control': 'no-store',
        'Content-Type': 'application/json; charset=utf-8',
      }).end(JSON.stringify({ message: 'Enter a valid username and password.' }));
      return;
    }
    try {
      const session = await signInWithUsername(username, password);
      if (!session?.access_token || !session.refresh_token) {
        response.writeHead(401, {
          'Cache-Control': 'no-store',
          'Content-Type': 'application/json; charset=utf-8',
        }).end(JSON.stringify({ message: 'Invalid username or password.' }));
        return;
      }
      response.writeHead(200, {
        'Cache-Control': 'no-store',
        'Content-Type': 'application/json; charset=utf-8',
      }).end(JSON.stringify(session));
    } catch (error) {
      console.error('Username sign-in failed:', error.message);
      response.writeHead(503, {
        'Cache-Control': 'no-store',
        'Content-Type': 'application/json; charset=utf-8',
      }).end(JSON.stringify({ message: publicServiceError(error, 'The account service is unavailable right now. Try again later.') }));
    }
    return;
  }
  if (request.method !== 'GET' || requestUrl.pathname !== '/health') {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found');
    return;
  }
  response.writeHead(200, {
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json; charset=utf-8',
  }).end(JSON.stringify({ status: 'ok', activeRooms: rooms.size }));
});
const websocketServer = new WebSocketServer({
  server,
  path: '/ws',
  maxPayload: 262144,
  verifyClient: ({ origin }, done) => {
    if (!isAllowedOrigin(origin)) {
      done(false, 403, 'Origin not allowed');
      return;
    }
    done(true);
  },
});

websocketServer.on('connection', (socket) => {
  const player = { socket, room: null, color: null, role: null, identity: null, authenticating: false };
  playersBySocket.set(socket, player);
  socket.on('message', (rawMessage) => {
    handleMessage(socket, player, rawMessage.toString()).catch((error) => {
      console.error('Online game request failed:', error);
      send(socket, {
        type: 'error',
        message: error.statusCode ? error.message : 'The server could not process that request.',
      });
    });
  });
  socket.on('close', () => leaveRoom(player));
  socket.on('error', (error) => console.error('Online game socket error:', error.message));
});

const cleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    if (room.rematch?.expiresAt <= now) {
      const requestColor = room.rematch.by;
      const responseColor = requestColor === 'w' ? 'b' : 'w';
      closeRematchChallenge(room.rematch.challengeId, room.players[requestColor].accountId);
      room.rematch = null;
      send(room.players[requestColor].socket, { type: 'rematch-expired' });
      send(room.players[responseColor].socket, { type: 'rematch-expired' });
    }
    if (room.expiresAt <= now) {
      for (const slot of Object.values(room.players)) {
        send(slot.socket, { type: 'room-ended' });
        slot.socket?.close(1000, 'Room expired.');
        slot.socket = null;
      }
      for (const spectator of room.spectators) {
        send(spectator.socket, { type: 'room-ended' });
        spectator.room = null;
        spectator.role = null;
        spectator.socket.close(1000, 'Room expired.');
      }
      room.spectators.clear();
      rooms.delete(code);
    }
  }
}, 5_000);
cleanupTimer.unref();

async function startRoomServer() {
  const largeBoardPath = path.resolve(__dirname, '../src/large-board-chess.js');
  const largeBoardContext = { console, structuredClone };
  vm.runInNewContext(fs.readFileSync(largeBoardPath, 'utf8'), largeBoardContext);
  LargeBoardChess = largeBoardContext.OpenboardLargeChess;
  const { patchChessSource } = await import('../src/custom-chess-patch.js');
  const chessPath = require.resolve('chess.js');
  const patchedChessModule = new Module(chessPath, module);
  patchedChessModule.filename = chessPath;
  patchedChessModule.paths = Module._nodeModulePaths(path.dirname(chessPath));
  patchedChessModule._compile(
    patchChessSource(fs.readFileSync(chessPath, 'utf8')),
    chessPath,
  );
  Chess = patchedChessModule.exports.Chess;
  server.listen(port, '0.0.0.0', () => {
    console.log(`Openboard online rooms listening on port ${port} (WebSocket /ws).`);
  });
}

startRoomServer().catch((error) => {
  console.error('Could not initialize the online chess rules engine:', error);
  process.exitCode = 1;
});

function shutdown() {
  clearInterval(cleanupTimer);
  for (const socket of websocketServer.clients) socket.close(1001, 'Server is shutting down.');
  websocketServer.close();
  server.close(() => process.exit(0));
  // Do not let a stuck WebSocket close handshake keep the process alive.
  setTimeout(() => process.exit(0), 1500);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
