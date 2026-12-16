importScripts('../vendor/chess.js');

const pieceValues = { p: 100, n: 320, b: 335, r: 500, q: 900, k: 0 };
let game;
let customRules;
let customMovementBySquare;
let customPieceBySquare;
let customDefinitions;
let deadline;
let maxNodes;
let nodes;
let timedOut;

function squareAt(row, col) {
  return `${String.fromCharCode(97 + col)}${8 - row}`;
}

function moveIdentity(map, from, to) {
  const identity = map.get(from);
  map.delete(from);
  map.delete(to);
  if (identity) map.set(to, identity);
}

function customDefinitionAt(square) {
  return customDefinitions.get(customPieceBySquare.get(square));
}

function movementPatternsFor(square, piece = game.get(square)) {
  if (!piece) return [];
  const customDefinition = customDefinitionAt(square);
  if (customDefinition) return customDefinition.studio ? [piece.type] : customDefinition.movements ?? [piece.type];
  const movement = customMovementBySquare.get(square);
  if (movement) return movement.movements;
  const configured = customRules.pieceMovements[piece.type];
  if (Array.isArray(configured)) return configured;
  return configured?.[piece.color] ?? [piece.type];
}

function fileNumber(square) {
  return square.charCodeAt(0) - 97;
}

function attacksSquare(from, to, color, pattern) {
  const dx = fileNumber(to) - fileNumber(from);
  const fromRank = Number(from[1]);
  const dy = Number(to[1]) - fromRank;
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
  let file = fileNumber(from) + stepX;
  let rank = fromRank + stepY;
  while (file !== fileNumber(to) || rank !== Number(to[1])) {
    if (game.get(`${String.fromCharCode(97 + file)}${rank}`)) return false;
    file += stepX;
    rank += stepY;
  }
  return true;
}

function variantSquareAttacked(square, attackerColor) {
  if (game.is_attacked(square, attackerColor)) return true;
  const board = game.board();
  for (let row = 0; row < 8; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      const piece = board[row][col];
      if (!piece || piece.color !== attackerColor) continue;
      const from = squareAt(row, col);
      if (customDefinitionAt(from)?.studio) continue;
      if (movementPatternsFor(from, piece).some((pattern) => attacksSquare(from, square, piece.color, pattern))) return true;
    }
  }
  return false;
}

function projectileConfigFor(square) {
  if (customRules.projectiles?.enabled !== true) return null;
  const value = customDefinitionAt(square)?.studio?.projectile;
  if (!value || typeof value !== 'object' || value.enabled !== true) return null;
  const types = ['arrow', 'bolt', 'cannonball', 'stone', 'flame', 'magic', 'arcane', 'laser'];
  const modes = ['all', 'straight', 'diagonal', 'move', 'vectors'];
  const vectors = Array.isArray(value.vectors)
    ? value.vectors
      .filter((vector) => vector && Number.isInteger(vector.dx) && Number.isInteger(vector.dy)
        && Math.abs(vector.dx) <= 8 && Math.abs(vector.dy) <= 8 && (vector.dx !== 0 || vector.dy !== 0))
      .slice(0, 16)
    : [];
  return {
    type: types.includes(value.type) ? value.type : 'bolt',
    range: Number.isInteger(value.range) && value.range >= 0 && value.range <= 20 ? value.range : 3,
    directions: modes.includes(value.directions) ? value.directions : 'move',
    vectors,
    blocked: value.blocked !== false,
    targets: value.targets === 'any' || ['p', 'n', 'b', 'r', 'q'].includes(value.targets) ? value.targets : 'any',
  };
}

function projectileDirections(square) {
  const piece = game.get(square);
  const studio = customDefinitionAt(square)?.studio;
  const config = projectileConfigFor(square);
  if (!piece || !studio || !config) return [];
  const directions = [];
  const add = (dx, dy) => {
    const direction = { dx, dy: studio.mirror && piece.color === 'b' ? -dy : dy };
    if (!directions.some((entry) => entry.dx === direction.dx && entry.dy === direction.dy)) {
      directions.push(direction);
    }
  };
  const straight = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const diagonal = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  if (config.directions === 'straight') straight.forEach(([dx, dy]) => add(dx, dy));
  else if (config.directions === 'diagonal') diagonal.forEach(([dx, dy]) => add(dx, dy));
  else if (config.directions === 'all') [...straight, ...diagonal].forEach(([dx, dy]) => add(dx, dy));
  else if (config.directions === 'vectors') config.vectors.forEach((vector) => add(vector.dx, vector.dy));
  else {
    const sources = studio.movementType === 'compound' && Array.isArray(studio.parts)
      ? studio.parts.flatMap((entry) => entry.vectors.map((vector) => ({ ...vector, slide: entry.movementType === 'slide' })))
      : (studio.vectors ?? []).map((vector) => ({ ...vector, slide: studio.movementType === 'slide' }));
    for (const vector of sources) {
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
      add(dx, dy);
    }
  }
  return directions;
}

function projectileTargets(square) {
  const targets = new Set();
  const piece = game.get(square);
  const config = projectileConfigFor(square);
  if (!piece || !config) return targets;
  const range = config.range === 0 ? 8 : Math.max(1, Math.min(config.range, 8));
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square[1]);
  for (const direction of projectileDirections(square)) {
    for (let distance = 1; distance <= range; distance += 1) {
      const targetFile = file + direction.dx * distance;
      const targetRank = rank + direction.dy * distance;
      if (targetFile < 0 || targetFile > 7 || targetRank < 1 || targetRank > 8) break;
      const target = `${String.fromCharCode(97 + targetFile)}${targetRank}`;
      const occupant = game.get(target);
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

function bestProjectileShot() {
  if (customRules.projectiles?.enabled !== true) return null;
  let best = null;
  for (const [square] of customPieceBySquare) {
    const piece = game.get(square);
    if (!piece || piece.color !== game.turn() || !projectileConfigFor(square)) continue;
    for (const target of projectileTargets(square)) {
      const victim = game.get(target);
      if (!victim || victim.color === piece.color) continue;
      const movementSnapshot = new Map(customMovementBySquare);
      const pieceSnapshot = new Map(customPieceBySquare);
      game.remove(target);
      game.setCustomMovement(target, null);
      customPieceBySquare.delete(target);
      const safe = !variantIsInCheck(piece.color);
      let score = null;
      if (safe) {
        game.passTurn();
        score = evaluate(0);
        if (variantIsInCheck(game.turn())) score += game.moves().length ? 150 : 90000;
        game.undoPassTurn();
      }
      game.put(victim, target);
      customMovementBySquare = movementSnapshot;
      customPieceBySquare = pieceSnapshot;
      if (customDefinitionAt(target)?.studio) game.setCustomMovement(target, customDefinitionAt(target).studio);
      if (score === null) continue;
      score += piece.color === 'w' ? 15 : -15;
      if (!best || (piece.color === 'w' ? score > best.score : score < best.score)) {
        best = { from: square, to: target, score };
      }
    }
  }
  return best;
}

function variantIsInCheck(color) {
  const board = game.board();
  for (let row = 0; row < 8; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      const piece = board[row][col];
      if (piece?.type === 'k' && piece.color === color) {
        return variantSquareAttacked(squareAt(row, col), color === 'w' ? 'b' : 'w');
      }
    }
  }
  return true;
}

function isPromotionSquare(square, color) {
  return Number(square[1]) === (color === 'w' ? 8 : 1);
}

function enPassantCapturedSquare(move) {
  return `${move.to[0]}${move.from[1]}`;
}

function applySearchMove(move) {
  const movementSnapshot = new Map(customMovementBySquare);
  const pieceSnapshot = new Map(customPieceBySquare);
  const movingIdentity = customMovementBySquare.get(move.from);
  const movingCustomPiece = customDefinitionAt(move.from);
  const played = game.move(move);
  if (!played) throw new Error('The variant engine could not apply a legal move.');

  const capturedSquare = played.flags.includes('e') ? enPassantCapturedSquare(played) : played.to;
  customMovementBySquare.delete(capturedSquare);
  customPieceBySquare.delete(capturedSquare);
  moveIdentity(customMovementBySquare, played.from, played.to);
  moveIdentity(customPieceBySquare, played.from, played.to);

  if (played.promotion) {
    customMovementBySquare.delete(played.to);
    customPieceBySquare.delete(played.to);
  } else if ((movingIdentity?.original === 'p' || movingCustomPiece?.replaces === 'p')
    && isPromotionSquare(played.to, played.color)) {
    game.remove(played.to);
    game.put({ type: 'q', color: played.color }, played.to);
    customMovementBySquare.delete(played.to);
    customPieceBySquare.delete(played.to);
  }

  if (played.flags.includes('k') || played.flags.includes('q')) {
    const rank = played.color === 'w' ? '1' : '8';
    const kingSide = played.flags.includes('k');
    const rookFrom = `${kingSide ? 'h' : 'a'}${rank}`;
    const rookTo = `${kingSide ? 'f' : 'd'}${rank}`;
    moveIdentity(customMovementBySquare, rookFrom, rookTo);
    moveIdentity(customPieceBySquare, rookFrom, rookTo);
  }
  return { movementSnapshot, pieceSnapshot };
}

function undoSearchMove(snapshot) {
  game.undo();
  customMovementBySquare = snapshot.movementSnapshot;
  customPieceBySquare = snapshot.pieceSnapshot;
}

function getLegalMoves() {
  const squares = game.board().flatMap((rank, row) => rank
    .map((piece, col) => piece?.color === game.turn() ? squareAt(row, col) : null)
    .filter(Boolean));
  const legal = [];
  const seen = new Set();
  for (const square of squares) {
    const piece = game.get(square);
    if (!piece || piece.color !== game.turn()) continue;
    for (const pattern of movementPatternsFor(square, piece)) {
      if (piece.type !== pattern) {
        game.remove(square);
        game.put({ type: pattern, color: piece.color }, square);
      }
      const candidates = game.moves({ square, verbose: true });
      for (const candidate of candidates) {
        if (candidate.flags.includes('k') || candidate.flags.includes('q')) {
          if (variantIsInCheck(candidate.color)) continue;
          const rank = candidate.color === 'w' ? '1' : '8';
          const files = candidate.flags.includes('k') ? ['f', 'g'] : ['d', 'c'];
          if (files.some((file) => variantSquareAttacked(`${file}${rank}`, candidate.color === 'w' ? 'b' : 'w'))) continue;
        }
        const key = `${candidate.from}${candidate.to}${candidate.promotion ?? ''}`;
        if (seen.has(key)) continue;
        const snapshot = applySearchMove(candidate);
        const safe = !variantIsInCheck(piece.color);
        undoSearchMove(snapshot);
        if (safe) {
          legal.push(candidate);
          seen.add(key);
        }
      }
      if (piece.type !== pattern) {
        game.remove(square);
        game.put(piece, square);
      }
    }
  }
  return legal;
}

function evaluate(ply) {
  const board = game.board();
  let score = 0;
  for (let row = 0; row < 8; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      const piece = board[row][col];
      if (!piece) continue;
      const square = squareAt(row, col);
      const sign = piece.color === 'w' ? 1 : -1;
      const movement = customMovementBySquare.get(square);
      const customDefinition = customDefinitionAt(square);
      const originalType = customDefinition?.replaces ?? movement?.original ?? piece.type;
      const advancement = piece.color === 'w' ? 6 - row : row - 1;
      const center = 7 - Math.abs(3.5 - row) - Math.abs(3.5 - col);
      let positional = 0;
      if (originalType === 'p') positional = advancement * 7;
      if (originalType === 'n' || originalType === 'b') positional = center * 4;
      if (originalType === 'k' && ply > 24) positional = center * 2;
      score += sign * ((pieceValues[originalType] ?? pieceValues[piece.type] ?? 0) + positional);
    }
  }
  return score;
}

function moveOrderScore(move) {
  let score = move.captured ? 10000 + (pieceValues[move.captured] || 0) * 10 - (pieceValues[move.piece] || 0) : 0;
  if (move.promotion) score += 8000 + (pieceValues[move.promotion] || 0);
  if (/[+#]/.test(move.san)) score += 500;
  return score;
}

function visitNode() {
  nodes += 1;
  if (nodes >= maxNodes || (nodes & 255) === 0 && performance.now() >= deadline) {
    timedOut = true;
    return false;
  }
  return true;
}

function isRepeatedDraw() {
  return !customRules.noDraws
    && (Number(game.fen().split(' ')[4]) >= 100
      || (customMovementBySquare.size === 0 && customPieceBySquare.size === 0
        && game.insufficient_material()));
}

function quiescence(alpha, beta, ply, qdepth) {
  if (!visitNode()) return evaluate(ply);
  const moves = getLegalMoves();
  const turn = game.turn();
  if (!moves.length) {
    if (variantIsInCheck(turn) || customRules.noDraws) return turn === 'w' ? -100000 + ply : 100000 - ply;
    return 0;
  }
  if (isRepeatedDraw()) return 0;
  if (qdepth <= 0 || ply > 24) return evaluate(ply);
  const maximizing = turn === 'w';
  const inCheck = variantIsInCheck(turn);
  const standPat = evaluate(ply);
  if (!inCheck) {
    if (maximizing) {
      if (standPat >= beta) return beta;
      if (standPat > alpha) alpha = standPat;
    } else {
      if (standPat <= alpha) return alpha;
      if (standPat < beta) beta = standPat;
    }
  }
  const tactical = inCheck ? moves : moves.filter((move) => move.captured || move.promotion);
  if (!tactical.length) return standPat;
  tactical.sort((a, b) => moveOrderScore(b) - moveOrderScore(a));
  let best = inCheck ? (maximizing ? -Infinity : Infinity) : standPat;
  for (const move of tactical) {
    const snapshot = applySearchMove(move);
    const score = quiescence(alpha, beta, ply + 1, qdepth - 1);
    undoSearchMove(snapshot);
    if (maximizing) {
      if (score > best) best = score;
      if (best > alpha) alpha = best;
    } else {
      if (score < best) best = score;
      if (best < beta) beta = best;
    }
    if (timedOut || beta <= alpha) break;
  }
  return best;
}

function search(depth, alpha, beta, ply) {
  if (!visitNode()) return evaluate(ply);
  const moves = getLegalMoves();
  const turn = game.turn();
  if (!moves.length) {
    if (variantIsInCheck(turn) || customRules.noDraws) return turn === 'w' ? -100000 + ply : 100000 - ply;
    return 0;
  }
  if (isRepeatedDraw()) return 0;
  if (depth <= 0) return quiescence(alpha, beta, ply, 3);

  moves.sort((a, b) => moveOrderScore(b) - moveOrderScore(a));
  const maximizing = turn === 'w';
  let best = maximizing ? -Infinity : Infinity;
  for (const move of moves) {
    const snapshot = applySearchMove(move);
    const score = search(depth - 1, alpha, beta, ply + 1);
    undoSearchMove(snapshot);
    if (maximizing) {
      best = Math.max(best, score);
      alpha = Math.max(alpha, best);
    } else {
      best = Math.min(best, score);
      beta = Math.min(beta, best);
    }
    if (timedOut || beta <= alpha) break;
  }
  return best;
}

function uci(move) {
  return `${move.from}${move.to}${move.promotion || ''}`;
}

function variantMargin(bot, opening) {
  const elo = Number(bot?.elo) || 1200;
  const variety = Math.max(1, Number(bot?.variety) || 1);
  const base = opening
    ? (elo >= 2400 ? 16 : elo >= 2000 ? 24 : elo >= 1400 ? 34 : elo >= 800 ? 50 : 80)
    : (elo >= 2400 ? 5 : elo >= 2000 ? 8 : elo >= 1400 ? 12 : elo >= 800 ? 20 : 35);
  return base + Math.max(0, variety - 1) * (opening ? 3 : 1);
}

function pickWeightedEntry(entries, weightFor) {
  if (!entries.length) return null;
  let total = 0;
  const weighted = entries.map((entry) => {
    const weight = Math.max(0.0001, Number(weightFor(entry)) || 0);
    total += weight;
    return { entry, weight };
  });
  let roll = Math.random() * total;
  for (const { entry, weight } of weighted) {
    roll -= weight;
    if (roll <= 0) return entry;
  }
  return weighted[weighted.length - 1]?.entry ?? entries[0];
}

function searchPosition(data) {
  customRules = data.customRules;
  customMovementBySquare = new Map(data.customMovementBySquare);
  customPieceBySquare = new Map(data.customPieceBySquare);
  customDefinitions = new Map(customRules.customPieces.map((piece) => [piece.id, piece]));
  game = new Chess();
  if (!game.load(data.fen)) throw new Error('The variant engine received an invalid position.');
  game.clearCustomMovements();
  for (const [square, id] of customPieceBySquare) {
    const definition = customDefinitions.get(id);
    if (definition?.studio) game.setCustomMovement(square, definition.studio);
  }

  const rootMoves = getLegalMoves();
  if (!rootMoves.length) throw new Error('No legal moves are available for the bot.');
  let bestMove = rootMoves[0];
  let bestScore = null;
  const bot = data.bot;
  deadline = performance.now() + Math.max(350, Math.min(5000, bot.thinkMs || 450));
  maxNodes = Math.max(1000, Math.min(250000, bot.maxNodes || 30000));
  nodes = 0;
  timedOut = false;
  const maximumDepth = Math.max(1, Math.min(4, bot.depth || 1));
  for (let depth = 1; depth <= maximumDepth; depth += 1) {
    const depthStartNodes = nodes;
    timedOut = false;
    const orderedMoves = [...rootMoves].sort((a, b) => moveOrderScore(b) - moveOrderScore(a));
    const scoredMoves = [];
    const maximizing = game.turn() === 'w';
    for (const move of orderedMoves) {
      if (performance.now() >= deadline || nodes >= maxNodes) {
        timedOut = true;
        break;
      }
      const snapshot = applySearchMove(move);
      const score = search(depth - 1, -Infinity, Infinity, 1);
      undoSearchMove(snapshot);
      if (timedOut) break;
      scoredMoves.push({ move, score });
    }
    if (timedOut) break;
    if (scoredMoves.length) {
      scoredMoves.sort((a, b) => maximizing ? b.score - a.score : a.score - b.score);
      bestScore = scoredMoves[0].score;
      const hasVariety = Number.isFinite(Number(bot?.variety));
      if (bot?.unrestricted === true || !hasVariety) {
        bestMove = scoredMoves[0].move;
      } else {
        const opening = Number(data.ply ?? 0) < 24;
        const margin = variantMargin(bot, opening);
        const pool = scoredMoves.filter((entry) => Math.abs(entry.score - bestScore) <= margin);
        const counts = opening && bot.openingCounts && typeof bot.openingCounts === 'object' ? bot.openingCounts : {};
        const choice = pickWeightedEntry(pool, (entry) => {
          const count = Number(counts[uci(entry.move)]) || 0;
          return (opening ? 1 / (1 + count * count) : 1) * (0.75 + Math.random() * 0.5);
        });
        bestMove = choice?.move ?? scoredMoves[0].move;
      }
    }
    self.postMessage({
      id: data.id,
      type: 'info',
      depth,
      nodes: nodes - depthStartNodes,
      totalNodes: nodes,
      best: uci(bestMove),
    });
  }
  const shot = bestProjectileShot();
  if (shot && (bestScore === null
    || (game.turn() === 'w' ? shot.score > bestScore : shot.score < bestScore))) {
    self.postMessage({ id: data.id, type: 'bestmove', move: `${shot.from}${shot.to}`, shot: true });
    return;
  }
  self.postMessage({ id: data.id, type: 'bestmove', move: uci(bestMove) });
}

self.onmessage = ({ data }) => {
  if (data?.command !== 'search') return;
  try {
    searchPosition(data);
  } catch (error) {
    self.postMessage({ id: data.id, type: 'error', error: error.message });
  }
};
