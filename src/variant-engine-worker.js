importScripts('https://cdnjs.cloudflare.com/ajax/libs/chess.js/0.10.3/chess.min.js');
importScripts('./large-board-chess.js?v=7');

const pieceValues = { p: 100, n: 320, b: 335, r: 500, q: 900, k: 0 };
let game;
let gameSize = 8;
let largeBoard = false;
let customRules;
let customMovementBySquare;
let customPieceBySquare;
let customDefinitions;
let deadline;
let maxNodes;
let nodes;
let timedOut;
let squareNames = null;
let squareIndex = null;
let rootPly = 0;
let customValues = new Map();

function squareAt(row, col) {
  return `${String.fromCharCode(97 + col)}${gameSize - row}`;
}

function boardGrid() {
  return largeBoard ? game.squares : game.board();
}

function studioForEngine(definition) {
  const studio = definition?.studio;
  if (!studio) return null;
  const vectors = studio.movementType === 'compound' && Array.isArray(studio.parts)
    ? studio.parts.flatMap((part) => part.vectors ?? [])
    : studio.vectors ?? [];
  const forwardStep = vectors.some((vector) => vector.dx === 0 && vector.dy === 1
    && (vector.mode ?? studio.captureMode ?? 'both') !== 'capture');
  const pawnStep = studio.promotion === true
    || (definition.replaces === 'p' && forwardStep);
  return pawnStep ? { ...studio, pawnStep: true } : studio;
}

const studioAttackSpecCache = new WeakMap();

function buildStudioAttackSpec(studio, flipRow) {
  const steps = [];
  const slides = [];
  const slideIndex = new Map();
  const parts = Array.isArray(studio.parts) && studio.parts.length
    ? studio.parts
    : [{ movementType: studio.movementType, range: studio.range, vectors: studio.vectors, jump: studio.jump }];
  for (const part of parts) {
    const slide = part.movementType === 'slide';
    for (const vector of part.vectors ?? []) {
      const mode = vector.mode ?? studio.captureMode ?? 'both';
      if (mode === 'move') continue;
      let dx = vector.dx;
      let dy = vector.dy;
      const jump = part.jump === true || studio.jump === true;
      if (slide) {
        let a = Math.abs(dx);
        let b = Math.abs(dy);
        while (b) [a, b] = [b, a % b];
        const divisor = a || 1;
        dx /= divisor;
        dy /= divisor;
      }
      const rowStep = flipRow ? dy : -dy;
      if (slide) {
        const key = `${dx},${rowStep}`;
        const existing = slideIndex.get(key);
        if (existing) {
          existing.range = Math.max(existing.range, part.range);
          if (jump) existing.jump = true;
          if (part.multiCapture === true) existing.multiCapture = true;
        } else {
          const entry = { dx, rowStep, range: part.range, jump, multiCapture: part.multiCapture === true };
          slides.push(entry);
          slideIndex.set(key, entry);
        }
      } else if (!steps.some((entry) => entry.dx === dx && entry.rowStep === rowStep)) {
        steps.push({ dx, rowStep });
      }
    }
  }
  return { steps, slides };
}

function studioAttackSpec(definition, color) {
  const studio = definition?.studio;
  if (!studio) return null;
  let cached = studioAttackSpecCache.get(studio);
  if (!cached) {
    cached = { white: buildStudioAttackSpec(studio, false), black: null };
    studioAttackSpecCache.set(studio, cached);
  }
  if (color === 'w') return cached.white;
  if (!cached.black) {
    cached.black = studio.mirror === true ? buildStudioAttackSpec(studio, true) : cached.white;
  }
  return cached.black;
}

function studioPieceAttacks(definition, piece, fromRow, fromCol, targetRow, targetCol, board) {
  const spec = studioAttackSpec(definition, piece.color);
  if (!spec) return false;
  const dc = targetCol - fromCol;
  const dr = targetRow - fromRow;
  if (dc === 0 && dr === 0) return false;
  for (const step of spec.steps) {
    if (step.dx === dc && step.rowStep === dr) return true;
  }
  let a = Math.abs(dc);
  let b = Math.abs(dr);
  while (b) [a, b] = [b, a % b];
  const distance = a || 1;
  const colStep = dc / distance;
  const rowStep = dr / distance;
  let slide = null;
  for (const entry of spec.slides) {
    if (entry.dx === colStep && entry.rowStep === rowStep) {
      slide = entry;
      break;
    }
  }
  if (!slide || distance > slide.range) return false;
  if (slide.multiCapture) {
    for (let step = 1; step < distance; step += 1) {
      const occupant = board[fromRow + rowStep * step][fromCol + colStep * step];
      if (occupant && occupant.color === piece.color) return false;
    }
    const targetOccupant = board[targetRow][targetCol];
    return !(targetOccupant && targetOccupant.color === piece.color);
  }
  if (!slide.jump) {
    for (let step = 1; step < distance; step += 1) {
      if (board[fromRow + rowStep * step][fromCol + colStep * step]) return false;
    }
  }
  return true;
}

function parseSquare(square) {
  const match = /^([a-z]+)(\d+)$/.exec(square);
  if (!match) return null;
  let file = 0;
  for (const character of match[1]) file = file * 26 + character.charCodeAt(0) - 96;
  return { col: file - 1, rank: Number(match[2]) };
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

function attacksBoardSquare(board, fromRow, fromCol, toRow, toCol, color, pattern) {
  const fromRank = gameSize - fromRow;
  const toRank = gameSize - toRow;
  const dx = toCol - fromCol;
  const dy = toRank - fromRank;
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
  const rowStep = -Math.sign(dy);
  let row = fromRow + rowStep;
  let col = fromCol + stepX;
  while (row !== toRow || col !== toCol) {
    if (board[row][col]) return false;
    row += rowStep;
    col += stepX;
  }
  return true;
}

function squareAttackedAt(targetRow, targetCol, attackerColor, grid = null) {
  const board = grid ?? boardGrid();
  const size = gameSize;
  for (let row = 0; row < size; row += 1) {
    const boardRow = board[row];
    for (let col = 0; col < size; col += 1) {
      const piece = boardRow[col];
      if (!piece || piece.color !== attackerColor) continue;
      const from = squareNames[row][col];
      const definition = customDefinitionAt(from);
      if (definition?.studio) {
        if (studioPieceAttacks(definition, piece, row, col, targetRow, targetCol, board)) return true;
        continue;
      }
      let patterns;
      if (definition) {
        patterns = definition.movements ?? [piece.type];
      } else {
        const movement = customMovementBySquare.get(from);
        if (movement) patterns = movement.movements;
        else {
          const configured = customRules.pieceMovements[piece.type];
          patterns = Array.isArray(configured) ? configured : configured?.[piece.color] ?? [piece.type];
        }
      }
      for (const pattern of patterns) {
        if (attacksBoardSquare(board, row, col, targetRow, targetCol, piece.color, pattern)) return true;
      }
    }
  }
  return false;
}

function variantSquareAttacked(square, attackerColor) {
  if (!largeBoard && game.is_attacked(square, attackerColor)) return true;
  const target = parseSquare(square);
  if (!target) return false;
  return squareAttackedAt(gameSize - target.rank, target.col, attackerColor);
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
  const range = config.range === 0 ? gameSize - 1 : Math.max(1, Math.min(config.range, gameSize - 1));
  const position = parseSquare(square);
  if (!position) return targets;
  const file = position.col;
  const rank = position.rank;
  for (const direction of projectileDirections(square)) {
    for (let distance = 1; distance <= range; distance += 1) {
      const targetFile = file + direction.dx * distance;
      const targetRank = rank + direction.dy * distance;
      if (targetFile < 0 || targetFile >= gameSize || targetRank < 1 || targetRank > gameSize) break;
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
        try {
          // Look at the opponent's best reply so a shot that allows an
          // immediate mate or a big capture does not look free.
          score = search(1, -Infinity, Infinity, 1);
        } finally {
          game.undoPassTurn();
        }
      }
      game.put(victim, target);
      customMovementBySquare = movementSnapshot;
      customPieceBySquare = pieceSnapshot;
      if (customDefinitionAt(target)?.studio) game.setCustomMovement(target, studioForEngine(customDefinitionAt(target)));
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
  const board = boardGrid();
  const size = gameSize;
  for (let row = 0; row < size; row += 1) {
    const boardRow = board[row];
    for (let col = 0; col < size; col += 1) {
      const piece = boardRow[col];
      if (piece?.type === 'k' && piece.color === color) {
        return squareAttackedAt(row, col, color === 'w' ? 'b' : 'w', board);
      }
    }
  }
  return true;
}

function isPromotionSquare(square, color) {
  return parseSquare(square)?.rank === (color === 'w' ? gameSize : 1);
}

function enPassantCapturedSquare(move) {
  const file = String(move.to).match(/^[a-z]+/)?.[0] ?? move.to[0];
  const rank = String(move.from).match(/\d+$/)?.[0] ?? move.from[1];
  return `${file}${rank}`;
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
  for (const extraSquare of played.multiCaptures ?? []) {
    customMovementBySquare.delete(extraSquare);
    customPieceBySquare.delete(extraSquare);
    if (typeof game.setCustomMovement === 'function') game.setCustomMovement(extraSquare, null);
  }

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
    const offset = (gameSize - 8) / 2;
    const rank = played.color === 'w' ? '1' : String(gameSize);
    const kingSide = played.flags.includes('k');
    const rookFrom = `${String.fromCharCode(97 + offset + (kingSide ? 7 : 0))}${rank}`;
    const rookTo = `${String.fromCharCode(97 + offset + (kingSide ? 5 : 3))}${rank}`;
    moveIdentity(customMovementBySquare, rookFrom, rookTo);
    moveIdentity(customPieceBySquare, rookFrom, rookTo);
  }
  const boardChanges = [];
  if (played.captured) {
    // Match the game rules: the Serpent poisons neighbours after a capture and
    // the Anvil crushes enemy neighbours, so the search must see both effects.
    const studio = customDefinitionAt(played.to)?.studio;
    if (studio?.infection === true) applySearchInfection(studio, played, boardChanges);
    if (studio?.crush === true) applySearchCrush(played, boardChanges);
  }
  return { movementSnapshot, pieceSnapshot, boardChanges };
}

function searchNeighborSquares(square, offsets) {
  const position = parseSquare(square);
  if (!position) return [];
  const squares = [];
  for (const [dx, dy] of offsets) {
    const file = position.col + dx;
    const rank = position.rank + dy;
    if (file < 0 || file >= gameSize || rank < 1 || rank > gameSize) continue;
    squares.push(`${String.fromCharCode(97 + file)}${rank}`);
  }
  return squares;
}

function convertSearchSquare(square, piece, color, changes) {
  const original = game.get(square);
  if (changes) changes.push({ square, piece: original ? { type: original.type, color: original.color } : null });
  game.remove(square);
  if (typeof game.setCustomMovement === 'function') game.setCustomMovement(square, null);
  customMovementBySquare.delete(square);
  customPieceBySquare.delete(square);
  if (piece) game.put({ type: piece.type, color }, square);
}

function applySearchInfection(studio, played, changes) {
  const offsets = studio.infectionArea === 'plus'
    ? [[1, 0], [-1, 0], [0, 1], [0, -1]]
    : studio.infectionArea === 'diagonal'
      ? [[1, 1], [1, -1], [-1, 1], [-1, -1]]
      : [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  for (const square of searchNeighborSquares(played.to, offsets)) {
    const target = game.get(square);
    if (!target || target.color === played.color || target.type === 'k') continue;
    convertSearchSquare(square, target, played.color, changes);
  }
}

function applySearchCrush(played, changes) {
  for (const square of searchNeighborSquares(played.to, [[1, 0], [-1, 0], [0, 1], [0, -1]])) {
    const target = game.get(square);
    if (!target || target.color === played.color || target.type === 'k') continue;
    convertSearchSquare(square, null, played.color, changes);
  }
}

function undoSearchMove(snapshot) {
  game.undo();
  // chess.js undo only restores the moved piece, so put back poisoned and
  // crushed squares by hand. On the large board this repeats the same state.
  for (const change of snapshot.boardChanges ?? []) {
    game.remove(change.square);
    if (change.piece) game.put(change.piece, change.square);
  }
  customMovementBySquare = snapshot.movementSnapshot;
  customPieceBySquare = snapshot.pieceSnapshot;
}

function getLegalMoves(options = {}) {
  const board = boardGrid();
  const size = gameSize;
  const turnColor = game.turn();
  const squares = [];
  let kingRow = -1;
  let kingCol = -1;
  for (let row = 0; row < size; row += 1) {
    const boardRow = board[row];
    for (let col = 0; col < size; col += 1) {
      const piece = boardRow[col];
      if (!piece || piece.color !== turnColor) continue;
      squares.push(squareNames[row][col]);
      if (piece.type === 'k') {
        kingRow = row;
        kingCol = col;
      }
    }
  }
  const legal = [];
  const seen = new Set();
  const offset = (size - 8) / 2;
  const capturesOnly = options.capturesOnly === true;
  const attackerColor = turnColor === 'w' ? 'b' : 'w';
  if (largeBoard) {
    for (const square of squares) {
      const fromPos = squareIndex.get(square);
      const piece = board[fromPos.row][fromPos.col];
      if (!piece || piece.color !== turnColor) continue;
      for (const pattern of movementPatternsFor(square, piece)) {
        const before = piece;
        if (before.type !== pattern) board[fromPos.row][fromPos.col] = { type: pattern, color: before.color };
        const movingPiece = board[fromPos.row][fromPos.col];
        const candidates = game.moves({ square, verbose: true, capturesOnly });
        for (const candidate of candidates) {
          const toPos = squareIndex.get(candidate.to);
          if (!toPos) continue;
          const targetPiece = board[toPos.row][toPos.col];
          if (targetPiece?.type === 'k') continue;
          const castling = candidate.flags.includes('k') || candidate.flags.includes('q');
          if (capturesOnly && !castling && !candidate.captured && !candidate.promotion) continue;
          const key = `${candidate.from}${candidate.to}${candidate.promotion ?? ''}`;
          if (seen.has(key)) continue;
          const extraCaptures = [];
          let extraKing = false;
          for (const extraSquare of candidate.multiCaptures ?? []) {
            const extraPos = squareIndex.get(extraSquare);
            const extraPiece = extraPos ? board[extraPos.row][extraPos.col] : null;
            if (extraPiece?.type === 'k') { extraKing = true; break; }
            if (extraPiece && extraPos) {
              extraCaptures.push({ row: extraPos.row, col: extraPos.col, piece: extraPiece });
              board[extraPos.row][extraPos.col] = null;
            }
          }
          if (extraKing) {
            for (const extra of extraCaptures) board[extra.row][extra.col] = extra.piece;
            continue;
          }
          if (castling) {
            if (variantIsInCheck(candidate.color)) continue;
            const rank = candidate.color === 'w' ? '1' : String(size);
            const files = candidate.flags.includes('k')
              ? [offset + 5, offset + 6]
              : [offset + 3, offset + 2];
            let attacked = false;
            for (const file of files) {
              if (squareAttackedAt(size - Number(rank), file, candidate.color === 'w' ? 'b' : 'w', board)) {
                attacked = true;
                break;
              }
            }
            if (attacked) continue;
          }
          const capturedSquare = candidate.flags.includes('e') ? enPassantCapturedSquare(candidate) : candidate.to;
          const capturedPos = squareIndex.get(capturedSquare);
          const capturedPiece = capturedPos ? board[capturedPos.row][capturedPos.col] : null;
          let rookFromPos = null;
          let rookToPos = null;
          let rookPiece = null;
          if (castling) {
            const rankRow = piece.color === 'w' ? size - 1 : 0;
            const kingSide = candidate.flags.includes('k');
            rookFromPos = { row: rankRow, col: offset + (kingSide ? 7 : 0) };
            rookToPos = { row: rankRow, col: offset + (kingSide ? 5 : 3) };
            rookPiece = board[rookFromPos.row][rookFromPos.col];
          }
          board[fromPos.row][fromPos.col] = null;
          if (capturedPiece && capturedPos) board[capturedPos.row][capturedPos.col] = null;
          board[toPos.row][toPos.col] = movingPiece;
          if (rookPiece && rookFromPos && rookToPos) {
            board[rookFromPos.row][rookFromPos.col] = null;
            board[rookToPos.row][rookToPos.col] = rookPiece;
          }
          const targetKingRow = movingPiece.type === 'k' ? toPos.row : kingRow;
          const targetKingCol = movingPiece.type === 'k' ? toPos.col : kingCol;
          const safe = targetKingRow >= 0 && !squareAttackedAt(targetKingRow, targetKingCol, attackerColor, board);
          if (rookPiece && rookFromPos && rookToPos) {
            board[rookToPos.row][rookToPos.col] = null;
            board[rookFromPos.row][rookFromPos.col] = rookPiece;
          }
          board[toPos.row][toPos.col] = targetPiece ?? null;
          if (capturedPiece && capturedPos) board[capturedPos.row][capturedPos.col] = capturedPiece;
          for (const extra of extraCaptures) board[extra.row][extra.col] = extra.piece;
          board[fromPos.row][fromPos.col] = movingPiece;
          if (safe) {
            legal.push(candidate);
            seen.add(key);
          }
        }
        if (before.type !== pattern) board[fromPos.row][fromPos.col] = before;
      }
    }
    return legal;
  }
  for (const square of squares) {
    const piece = game.get(square);
    if (!piece || piece.color !== game.turn()) continue;
    for (const pattern of movementPatternsFor(square, piece)) {
      const before = piece;
      if (before.type !== pattern) {
        game.remove(square);
        game.put({ type: pattern, color: before.color }, square);
      }
      const candidates = game.moves({ square, verbose: true });
      for (const candidate of candidates) {
        if (game.get(candidate.to)?.type === 'k') continue;
        const castling = candidate.flags.includes('k') || candidate.flags.includes('q');
        if (capturesOnly && !castling && !candidate.captured && !candidate.promotion) continue;
        const key = `${candidate.from}${candidate.to}${candidate.promotion ?? ''}`;
        if (seen.has(key)) continue;
        if (castling) {
          if (variantIsInCheck(candidate.color)) continue;
          const rank = candidate.color === 'w' ? '1' : String(size);
          const files = candidate.flags.includes('k')
            ? [offset + 5, offset + 6]
            : [offset + 3, offset + 2];
          if (files.some((file) => variantSquareAttacked(
            `${String.fromCharCode(97 + file)}${rank}`,
            candidate.color === 'w' ? 'b' : 'w',
          ))) continue;
        }
        const capturedSquare = candidate.flags.includes('e') ? enPassantCapturedSquare(candidate) : candidate.to;
        const movingPiece = game.get(candidate.from);
        const capturedPiece = game.get(capturedSquare);
        const extraCaptures = [];
        let extraKing = false;
        for (const extraSquare of candidate.multiCaptures ?? []) {
          const extraPiece = game.get(extraSquare);
          if (extraPiece?.type === 'k') { extraKing = true; break; }
          if (extraPiece) {
            extraCaptures.push({ square: extraSquare, piece: extraPiece });
            game.remove(extraSquare);
          }
        }
        if (extraKing) {
          for (const extra of extraCaptures) game.put(extra.piece, extra.square);
          continue;
        }
        let castlingRook = null;
        if (castling) {
          const rank = candidate.color === 'w' ? '1' : String(size);
          const kingSide = candidate.flags.includes('k');
          const rookFrom = `${String.fromCharCode(97 + offset + (kingSide ? 7 : 0))}${rank}`;
          const rookTo = `${String.fromCharCode(97 + offset + (kingSide ? 5 : 3))}${rank}`;
          castlingRook = { from: rookFrom, to: rookTo, piece: game.get(rookFrom) };
        }
        if (movingPiece) game.remove(candidate.from);
        if (capturedPiece) game.remove(capturedSquare);
        if (movingPiece) game.put({ type: movingPiece.type, color: movingPiece.color }, candidate.to);
        if (castlingRook?.piece) {
          game.remove(castlingRook.from);
          game.put({ type: castlingRook.piece.type, color: castlingRook.piece.color }, castlingRook.to);
        }
        const safe = !variantIsInCheck(piece.color);
        if (movingPiece) game.remove(candidate.to);
        if (castlingRook?.piece) {
          game.remove(castlingRook.to);
          game.put({ type: castlingRook.piece.type, color: castlingRook.piece.color }, castlingRook.from);
        }
        if (capturedPiece) game.put({ type: capturedPiece.type, color: capturedPiece.color }, capturedSquare);
        for (const extra of extraCaptures) game.put(extra.piece, extra.square);
        if (movingPiece) game.put({ type: movingPiece.type, color: movingPiece.color }, candidate.from);
        if (safe) {
          legal.push(candidate);
          seen.add(key);
        }
      }
      if (before.type !== pattern) {
        game.remove(square);
        game.put({ type: before.type, color: before.color }, square);
      }
    }
  }
  return legal;
}

function estimateCustomValue(definition) {
  const studio = definition?.studio;
  if (!studio) return pieceValues[definition?.replaces] ?? 300;
  const parts = Array.isArray(studio.parts) && studio.parts.length
    ? studio.parts
    : [{ movementType: studio.movementType, range: studio.range, vectors: studio.vectors }];
  let value = 0;
  for (const part of parts) {
    const vectors = (part.vectors ?? []).filter((vector) => (vector.mode ?? studio.captureMode ?? 'both') !== 'move');
    if (part.movementType === 'slide') {
      const factor = Math.max(1, Math.min(7, part.range || 1)) / 7;
      for (const vector of vectors) {
        const orthogonal = vector.dx === 0 || vector.dy === 0;
        value += (orthogonal ? 125 : 84) * factor;
      }
    } else {
      const leaper = vectors.some((vector) => Math.max(Math.abs(vector.dx), Math.abs(vector.dy)) > 1);
      value += vectors.length * (leaper ? 36 : 16);
    }
  }
  if (studio.infection === true) value += 70;
  if (studio.crush === true) value += 90;
  if (studio.projectile && typeof studio.projectile === 'object') value += 70;
  const base = pieceValues[definition?.replaces] ?? 100;
  return Math.round(Math.max(base * 0.6, Math.min(1150, value)));
}

function evaluate(ply) {
  const board = boardGrid();
  const size = gameSize;
  const center = (size - 1) / 2;
  const opening = rootPly + ply < 24;
  let score = 0;
  for (let row = 0; row < size; row += 1) {
    const boardRow = board[row];
    for (let col = 0; col < size; col += 1) {
      const piece = boardRow[col];
      if (!piece) continue;
      const square = squareNames ? squareNames[row][col] : squareAt(row, col);
      const sign = piece.color === 'w' ? 1 : -1;
      const movement = customMovementBySquare.size ? customMovementBySquare.get(square) : null;
      const customId = customPieceBySquare.size ? customPieceBySquare.get(square) : null;
      const customDefinition = customId ? customDefinitions.get(customId) : null;
      const originalType = customDefinition?.replaces ?? movement?.original ?? piece.type;
      let value;
      if (customId && customValues.has(customId)) value = customValues.get(customId);
      else value = pieceValues[originalType] ?? pieceValues[piece.type] ?? 0;
      const progress = Math.max(0, 1 - (Math.abs(center - col) + Math.abs(center - row)) / (size - 1));
      let positional = 0;
      if (originalType === 'p') {
        if (!opening) {
          const advancement = piece.color === 'w' ? size - 2 - row : row - 1;
          positional = Math.max(0, advancement) * 4 + progress * 4;
        } else {
          positional = progress * 4;
        }
      } else if (originalType === 'k') {
        positional = progress * (opening ? 6 : 10);
      } else {
        positional = progress * (originalType === 'q' ? 10 : 22);
        const home = piece.color === 'w' ? size - 1 : 0;
        if (row === home && ['n', 'b', 'r', 'q'].includes(originalType)) positional -= opening ? 12 : 4;
      }
      score += sign * (value + positional);
    }
  }
  return score;
}

function moveOrderScore(move) {
  let score = move.captured ? 10000 + (pieceValues[move.captured] || 0) * 10 - (pieceValues[move.piece] || 0) : 0;
  if (move.promotion) score += 8000 + (pieceValues[move.promotion] || 0);
  if (/[+#]/.test(move.san)) score += 500;
  if (!move.captured && !move.promotion && squareIndex) {
    const pos = squareIndex.get(move.to);
    if (pos) {
      const size = gameSize;
      const center = (size - 1) / 2;
      const centerDistance = Math.abs(center - pos.col) + Math.abs(center - pos.row);
      score += Math.max(0, 1 - centerDistance / (size - 1)) * 24;
    }
  }
  return score;
}

function visitNode() {
  nodes += 1;
  if (nodes >= maxNodes || (nodes & 63) === 0 && performance.now() >= deadline) {
    timedOut = true;
    return false;
  }
  return true;
}

function isRepeatedDraw() {
  if (customRules.noDraws) return false;
  if (largeBoard) return game.halfmoveClock >= 100;
  return Number(game.fen().split(' ')[4]) >= 100
    || (customMovementBySquare.size === 0 && customPieceBySquare.size === 0
      && game.insufficient_material());
}

function quiescence(alpha, beta, ply, qdepth) {
  if (!visitNode()) return evaluate(ply);
  if (qdepth <= 0 || ply > 24) return evaluate(ply);
  if (isRepeatedDraw()) return 0;
  const turn = game.turn();
  const inCheck = variantIsInCheck(turn);
  const moves = largeBoard
    ? getLegalMoves({ capturesOnly: !inCheck })
    : getLegalMoves();
  if (!moves.length) {
    if (inCheck) return turn === 'w' ? -100000 + ply : 100000 - ply;
    if (largeBoard) return evaluate(ply);
    if (customRules.noDraws) return turn === 'w' ? -100000 + ply : 100000 - ply;
    return 0;
  }
  const maximizing = turn === 'w';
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
  if (largeBoard && depth <= 0) return quiescence(alpha, beta, ply, 2);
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
  const fen = String(data.fen ?? '');
  const size = Number(data.boardSize) || Number(customRules.boardSize)
    || fen.split(' ')[0]?.split('/').length || 8;
  gameSize = size;
  largeBoard = size !== 8;
  squareNames = Array.from({ length: size }, (_, row) => Array.from({ length: size }, (_, col) => squareAt(row, col)));
  squareIndex = new Map();
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) squareIndex.set(squareNames[row][col], { row, col });
  }
  rootPly = Number(data.ply) || 0;
  customValues = new Map();
  for (const definition of customRules.customPieces ?? []) {
    if (definition?.studio) customValues.set(definition.id, estimateCustomValue(definition));
  }
  if (largeBoard) {
    if (typeof OpenboardLargeChess !== 'function') {
      throw new Error('The large-board rules are not available.');
    }
    game = new OpenboardLargeChess(size);
  } else {
    game = new Chess();
  }
  if (!game.load(fen)) throw new Error('The variant engine received an invalid position.');
  game.clearCustomMovements();
  if (data.pawnStartRows && typeof game.setPawnStartRows === 'function') {
    game.setPawnStartRows(data.pawnStartRows);
  }
  for (const [square, id] of customPieceBySquare) {
    const definition = customDefinitions.get(id);
    if (definition?.studio) game.setCustomMovement(square, studioForEngine(definition));
  }

  const rootMoves = getLegalMoves();
  if (!rootMoves.length) throw new Error('No legal moves are available for the bot.');
  rootMoves.sort((a, b) => moveOrderScore(b) - moveOrderScore(a));
  let bestMove = rootMoves[0];
  let bestScore = null;
  const bot = data.bot;
  const maximumEffort = bot.maximumEffort === true;
  deadline = performance.now() + Math.max(350, Math.min(maximumEffort ? 15000 : 10000, bot.thinkMs || 450));
  maxNodes = Math.max(1000, Math.min(400000, bot.maxNodes || 30000));
  nodes = 0;
  timedOut = false;
  const maximumDepth = Math.max(1, Math.min(maximumEffort ? 6 : 4, bot.depth || 1));
  let completedDepth = 0;
  for (let depth = 1; depth <= maximumDepth; depth += 1) {
    const depthStartNodes = nodes;
    timedOut = false;
    const scoredMoves = [];
    const maximizing = game.turn() === 'w';
    const useWindow = largeBoard && bot?.unrestricted === true;
    let alpha = -Infinity;
    let beta = Infinity;
    for (const move of rootMoves) {
      if (performance.now() >= deadline || nodes >= maxNodes) {
        timedOut = true;
        break;
      }
      const snapshot = applySearchMove(move);
      let score;
      try {
        score = search(depth - 1, alpha, beta, 1);
      } finally {
        undoSearchMove(snapshot);
      }
      if (timedOut) break;
      scoredMoves.push({ move, score });
      if (useWindow) {
        if (maximizing) alpha = Math.max(alpha, score);
        else beta = Math.min(beta, score);
      }
    }
    if (scoredMoves.length) {
      scoredMoves.sort((a, b) => maximizing ? b.score - a.score : a.score - b.score);
      if (!timedOut) {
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
        completedDepth = depth;
        self.postMessage({
          id: data.id,
          type: 'info',
          depth,
          nodes: nodes - depthStartNodes,
          totalNodes: nodes,
          best: uci(bestMove),
        });
      } else if (depth === 1 && completedDepth === 0) {
        bestScore = scoredMoves[0].score;
        bestMove = scoredMoves[0].move;
      }
    }
    if (timedOut) break;
  }
  const shot = bestProjectileShot();
  if (shot && (bestScore === null
    || (game.turn() === 'w' ? shot.score > bestScore : shot.score < bestScore))) {
    self.postMessage({
      id: data.id,
      type: 'bestmove',
      from: shot.from,
      to: shot.to,
      move: `${shot.from}${shot.to}`,
      shot: true,
    });
    return;
  }
  self.postMessage({
    id: data.id,
    type: 'bestmove',
    from: bestMove.from,
    to: bestMove.to,
    ...(bestMove.promotion ? { promotion: bestMove.promotion } : {}),
    move: uci(bestMove),
  });
}

self.onmessage = ({ data }) => {
  if (data?.command !== 'search') return;
  try {
    searchPosition(data);
  } catch (error) {
    self.postMessage({ id: data.id, type: 'error', error: error.message });
  }
};
