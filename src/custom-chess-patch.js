function replaceOnce(source, before, after, label) {
  const firstIndex = source.indexOf(before);
  if (firstIndex < 0 || source.indexOf(before, firstIndex + before.length) >= 0) {
    throw new Error(`Could not patch chess.js ${label}: expected exactly one matching source block.`);
  }
  return `${source.slice(0, firstIndex)}${after}${source.slice(firstIndex + before.length)}`;
}

export function patchChessSource(source) {
  let patched = replaceOnce(
    source,
    '  var board = new Array(128)\n',
    '  var board = new Array(128)\n  var custom_movements = {}\n',
    'custom movement state',
  );
  patched = replaceOnce(
    patched,
    `    if (tokens[2].indexOf('q') > -1) {
      castling.b |= BITS.QSIDE_CASTLE
    }

`,
    `    if (tokens[2].indexOf('q') > -1) {
      castling.b |= BITS.QSIDE_CASTLE
    }
    if (castling.w && board[SQUARES.e1] && board[SQUARES.e1].type === KING
      && board[SQUARES.e1].color === WHITE) kings.w = SQUARES.e1
    if (castling.b && board[SQUARES.e8] && board[SQUARES.e8].type === KING
      && board[SQUARES.e8].color === BLACK) kings.b = SQUARES.e8

`,
    'castling king selection with multiple kings',
  );
  patched = replaceOnce(
    patched,
    `    /* don't let the user place more than one king */
    if (
      piece.type == KING &&
      !(kings[piece.color] == EMPTY || kings[piece.color] == sq)
    ) {
      return false
    }

`,
    `    /* Track one king for the base rules engine; the app validates every king. */
`,
    'multiple royal kings',
  );
  patched = replaceOnce(
    patched,
    `    if (piece && piece.type === KING) {
      kings[piece.color] = EMPTY
    }
`,
    `    if (piece && piece.type === KING && kings[piece.color] === SQUARES[square]) {
      kings[piece.color] = EMPTY
      for (var king_square = SQUARES.a8; king_square <= SQUARES.h1; king_square++) {
        if (king_square & 0x88) {
          king_square += 7
          continue
        }
        if (board[king_square] && board[king_square].type === KING
          && board[king_square].color === piece.color) {
          kings[piece.color] = king_square
          break
        }
      }
    }
`,
    'multiple royal king removal',
  );
  patched = replaceOnce(
    patched,
    '  function generate_moves(options) {\n',
    `  function custom_valid_vectors(vectors, captureMode) {
    return Array.isArray(vectors) && vectors.length <= 288 && vectors.every(function(vector) {
      return vector && Number.isInteger(vector.dx) && Number.isInteger(vector.dy)
        && Math.abs(vector.dx) <= 8 && Math.abs(vector.dy) <= 8
        && (vector.dx !== 0 || vector.dy !== 0)
        && ['both', 'move', 'capture', 'attack'].indexOf(vector.mode || captureMode || 'both') >= 0
    })
  }

  function custom_valid_definition(definition) {
    if (!definition || typeof definition !== 'object') return false
    var isCompound = definition.movementType === 'compound'
    var parts = isCompound ? definition.parts : null
    if (isCompound && (!Array.isArray(parts) || parts.length < 1 || parts.length > 4)) return false
    if (isCompound && !parts.every(function(part) {
      return part && ['step', 'slide', 'leap'].indexOf(part.movementType) >= 0
        && Number.isInteger(part.range) && part.range >= 1 && part.range <= 8
        && custom_valid_vectors(part.vectors, definition.captureMode)
    })) return false
    if (!isCompound && (!['step', 'slide', 'leap'].includes(definition.movementType)
      || !Number.isInteger(definition.range) || definition.range < 1 || definition.range > 8)) return false
    return custom_valid_vectors(definition.vectors || [], definition.captureMode)
  }

  function custom_definition_parts(definition) {
    if (definition.parts && definition.parts.length) return definition.parts
    return [{
      movementType: definition.movementType,
      vectors: definition.vectors,
      range: definition.range,
      jump: definition.jump
    }]
  }

  function custom_vector_mode(definition, vector) {
    return vector.mode || definition.captureMode || 'both'
  }

  function custom_vector_offset(vector, color, definition, distance, movementType) {
    var dx = vector.dx
    var dy = vector.dy * (definition.mirror && color === BLACK ? -1 : 1)
    if (movementType === 'slide') {
      var a = Math.abs(dx)
      var b = Math.abs(dy)
      while (b) {
        var remainder = a % b
        a = b
        b = remainder
      }
      var divisor = a || 1
      dx /= divisor
      dy /= divisor
    }
    return (dx - 16 * dy) * distance
  }

  function custom_attacks_square(from, to, definition) {
    var parts = custom_definition_parts(definition)
    for (var partIndex = 0; partIndex < parts.length; partIndex++) {
      var part = parts[partIndex]
      for (var i = 0; i < part.vectors.length; i++) {
        var vector = part.vectors[i]
        var mode = custom_vector_mode(definition, vector)
        if (mode !== 'attack' && mode !== 'both' && mode !== 'capture') continue
        var limit = part.movementType === 'slide' ? part.range : 1
        for (var distance = 1; distance <= limit; distance++) {
          var target = from + custom_vector_offset(vector, board[from].color, definition, distance, part.movementType)
          if (target & 0x88) break
          if (part.multiCapture === true && part.movementType === 'slide') {
            if (board[target] != null && board[target].color === board[from].color) break
            if (target === to) return true
            continue
          }
          if (target === to) return true
          if (board[target] != null && !part.jump && !definition.jump && part.movementType !== 'leap') break
        }
      }
    }
    return false
  }

  function generate_moves(options) {
`,
    'custom movement helpers',
  );
  patched = replaceOnce(
    patched,
    '      if (piece.type === PAWN) {\n        /* single square, non-capturing */\n',
    `      if (custom_movements[i]) {
        var definition = custom_movements[i]
        var destinations = {}
        var customParts = custom_definition_parts(definition)
        var pawnDoubleStep = definition.pawnStep === true && definition.moved !== true
          && ((us === WHITE && rank(i) === RANK_2) || (us === BLACK && rank(i) === RANK_7))
        for (var partIndex = 0; partIndex < customParts.length; partIndex++) {
          var part = customParts[partIndex]
          if (part.multiCapture === true && part.movementType === 'slide') {
            for (var mcVectorIndex = 0; mcVectorIndex < part.vectors.length; mcVectorIndex++) {
              var mcVector = part.vectors[mcVectorIndex]
              var mcMode = custom_vector_mode(definition, mcVector)
              if (mcMode === 'attack') continue
              var mcCaptured = []
              for (var mcDistance = 1; mcDistance <= part.range; mcDistance++) {
                var mcTarget = i + custom_vector_offset(mcVector, us, definition, mcDistance, 'slide')
                if (mcTarget & 0x88) break
                var mcOccupant = board[mcTarget]
                if (mcOccupant == null) {
                  if ((mcMode === 'both' || mcMode === 'move') && !destinations[mcTarget]
                    && (mcDistance === 1 || mcCaptured.length)) {
                    var mcEmptyStart = moves.length
                    add_move(board, moves, i, mcTarget, BITS.NORMAL)
                    if (mcCaptured.length) {
                      for (var mcEmpty = mcEmptyStart; mcEmpty < moves.length; mcEmpty++) {
                        moves[mcEmpty].multiCaptures = mcCaptured.map(function(entry) { return entry.square })
                        moves[mcEmpty].multiCapturedTypes = mcCaptured.map(function(entry) { return entry.type })
                        moves[mcEmpty].captured = mcCaptured[mcCaptured.length - 1].type
                      }
                    }
                    destinations[mcTarget] = true
                  }
                  continue
                }
                if (mcOccupant.color === us) break
                if (mcOccupant.type === KING) {
                  if ((mcMode === 'both' || mcMode === 'capture') && !destinations[mcTarget]) {
                    add_move(board, moves, i, mcTarget, BITS.CAPTURE)
                    destinations[mcTarget] = true
                  }
                  break
                }
                if ((mcMode === 'both' || mcMode === 'capture') && !destinations[mcTarget]) {
                  var mcCaptureStart = moves.length
                  add_move(board, moves, i, mcTarget, BITS.CAPTURE)
                  if (mcCaptured.length) {
                    for (var mcTake = mcCaptureStart; mcTake < moves.length; mcTake++) {
                      moves[mcTake].multiCaptures = mcCaptured.map(function(entry) { return entry.square })
                      moves[mcTake].multiCapturedTypes = mcCaptured.map(function(entry) { return entry.type })
                    }
                  }
                  destinations[mcTarget] = true
                }
                mcCaptured.push({ square: algebraic(mcTarget), type: mcOccupant.type })
              }
            }
            continue
          }
          for (var vectorIndex = 0; vectorIndex < part.vectors.length; vectorIndex++) {
            var vector = part.vectors[vectorIndex]
            var mode = custom_vector_mode(definition, vector)
            if (mode === 'attack') continue
            var limit = part.movementType === 'slide' ? part.range : 1
            for (var distance = 1; distance <= limit; distance++) {
              var target = i + custom_vector_offset(vector, us, definition, distance, part.movementType)
              if (target & 0x88) break
              var occupant = board[target]
              if (occupant == null) {
                if (mode === 'both' || mode === 'move') {
                  if (!destinations[target]) {
                    add_move(board, moves, i, target, BITS.NORMAL)
                    destinations[target] = true
                  }
                }
              } else {
                if (occupant.color === them && (mode === 'both' || mode === 'capture')
                  && !destinations[target]) {
                  add_move(board, moves, i, target, BITS.CAPTURE)
                  destinations[target] = true
                }
                if (!part.jump && !definition.jump && part.movementType !== 'leap') break
              }
              if (part.movementType !== 'slide') break
            }
          }
        }
        if (pawnDoubleStep) {
          var stepOne = i + (us === WHITE ? -16 : 16)
          var stepTwo = i + (us === WHITE ? -32 : 32)
          if (!(stepOne & 0x88) && !(stepTwo & 0x88)
            && board[stepOne] == null && board[stepTwo] == null) {
            add_move(board, moves, i, stepTwo, BITS.BIG_PAWN)
          }
        }
      } else if (piece.type === PAWN) {
        /* single square, non-capturing */
`,
    'custom move generation',
  );
  patched = replaceOnce(
    patched,
    '        board[from].type === PAWN &&\n',
    `        (board[from].type === PAWN || (custom_movements[from] && custom_movements[from].promotion
          && ((board[from].color === WHITE && rank(to) === RANK_8)
            || (board[from].color === BLACK && rank(to) === RANK_1)))) &&
`,
    'custom promotion',
  );
  patched = replaceOnce(
    patched,
    '  function attacked(color, square) {\n',
    `  function attacked(color, square) {
    for (var custom_from = SQUARES.a8; custom_from <= SQUARES.h1; custom_from++) {
      if (custom_from & 0x88) {
        custom_from += 7
        continue
      }
      if (custom_movements[custom_from] && board[custom_from] != null
        && board[custom_from].color === color
        && custom_attacks_square(custom_from, square, custom_movements[custom_from])) return true
    }
`,
    'custom attack detection',
  );
  patched = replaceOnce(
    patched,
    '      if (board[i] == null || board[i].color !== color) continue\n',
    '      if (board[i] == null || board[i].color !== color || custom_movements[i]) continue\n',
    'custom attacks replace native attacks',
  );
  patched = replaceOnce(
    patched,
    '      move: move,\n',
    '      move: move,\n      custom_movements: Object.assign({}, custom_movements),\n',
    'custom move history snapshot',
  );
  patched = replaceOnce(
    patched,
    '    push(move)\n\n    board[move.to] = board[move.from]\n',
    `    push(move)
    var custom_movement = custom_movements[move.from]
    delete custom_movements[move.from]
    delete custom_movements[move.to]
    if (custom_movement && !(move.flags & BITS.PROMOTION)) {
      custom_movement = Object.assign({}, custom_movement)
      custom_movement.moved = true
      custom_movements[move.to] = custom_movement
    }

    board[move.to] = board[move.from]
`,
    'custom move identity',
  );
  patched = replaceOnce(
    patched,
    '        board[castling_from] = null\n      } else if (move.flags & BITS.QSIDE_CASTLE)',
    `        board[castling_from] = null
        if (custom_movements[castling_from]) {
          custom_movements[castling_to] = custom_movements[castling_from]
          delete custom_movements[castling_from]
        }
      } else if (move.flags & BITS.QSIDE_CASTLE)`,
    'custom king-side castling identity',
  );
  patched = replaceOnce(
    patched,
    '        board[castling_from] = null\n      }\n\n      /* turn off castling */',
    `        board[castling_from] = null
        if (custom_movements[castling_from]) {
          custom_movements[castling_to] = custom_movements[castling_from]
          delete custom_movements[castling_from]
        }
      }

      /* turn off castling */`,
    'custom queen-side castling identity',
  );
  patched = replaceOnce(
    patched,
    '    var move = old.move\n',
    '    var move = old.move\n    custom_movements = old.custom_movements\n',
    'custom move undo',
  );
  patched = replaceOnce(
    patched,
    '    load: function(fen) {\n      return load(fen)\n    },\n',
    `    load: function(fen) {
      custom_movements = {}
      return load(fen)
    },

    setCustomMovement: function(square, definition) {
      if (!(square in SQUARES)) throw new Error('Invalid square for a custom movement rule.')
      if (definition == null) {
        delete custom_movements[SQUARES[square]]
        return
      }
      if (!custom_valid_definition(definition)) {
        throw new Error('Invalid custom movement definition.')
      }
      custom_movements[SQUARES[square]] = Object.assign({}, definition)
    },

    clearCustomMovements: function() {
      custom_movements = {}
    },

    passTurn: function() {
      turn = swap_color(turn)
      ep_square = EMPTY
      half_moves += 1
      if (turn === WHITE) move_number += 1
      return turn
    },

    undoPassTurn: function() {
      turn = swap_color(turn)
      half_moves = Math.max(0, half_moves - 1)
      if (turn === BLACK) move_number = Math.max(1, move_number - 1)
      return turn
    },

    is_attacked: function(square, color) {
      if (!(square in SQUARES) || (color !== WHITE && color !== BLACK)) {
        throw new Error('Invalid square or color for attack detection.')
      }
      return attacked(color, SQUARES[square])
    },
`,
    'custom movement API',
  );
  patched = replaceOnce(
    patched,
    '    reset: function() {\n      return reset()\n    },\n',
    '    reset: function() {\n      custom_movements = {}\n      return reset()\n    },\n',
    'custom movement reset',
  );
  patched = replaceOnce(
    patched,
    '    load_pgn: function(pgn, options) {\n',
    '    load_pgn: function(pgn, options) {\n      custom_movements = {}\n',
    'custom movement PGN reset',
  );
  patched = replaceOnce(
    patched,
    '    clear: function() {\n      return clear()\n    },\n',
    '    clear: function() {\n      custom_movements = {}\n      return clear()\n    },\n',
    'custom movement clear',
  );
  patched = replaceOnce(
    patched,
    `      if (move.flags & (BITS.CAPTURE | BITS.EP_CAPTURE)) {
        if (move.piece === PAWN) {`,
    `      if ((move.flags & (BITS.CAPTURE | BITS.EP_CAPTURE))
        || (move.multiCaptures && move.multiCaptures.length)) {
        if (move.piece === PAWN) {`,
    'multi-capture SAN',
  );
  patched = replaceOnce(
    patched,
    `    } else if (move.flags & (BITS.CAPTURE | BITS.EP_CAPTURE)) {
      half_moves = 0`,
    `    } else if ((move.flags & (BITS.CAPTURE | BITS.EP_CAPTURE))
      || (move.multiCaptures && move.multiCaptures.length)) {
      half_moves = 0`,
    'multi-capture halfmove clock',
  );
  patched = replaceOnce(
    patched,
    `    board[move.to] = board[move.from]
    board[move.from] = null
`,
    `    board[move.to] = board[move.from]
    board[move.from] = null

    /* if a multi-capture charge, remove the extra captured pieces */
    if (move.multiCaptures && move.multiCaptures.length) {
      for (var mcTakeIndex = 0; mcTakeIndex < move.multiCaptures.length; mcTakeIndex++) {
        var mcTakeSquare = SQUARES[move.multiCaptures[mcTakeIndex]]
        if (mcTakeSquare !== undefined && mcTakeSquare !== move.to) board[mcTakeSquare] = null
      }
    }
`,
    'multi-capture move application',
  );
  patched = replaceOnce(
    patched,
    `    board[move.from] = board[move.to]
    board[move.from].type = move.piece // to undo any promotions
    board[move.to] = null
`,
    `    board[move.from] = board[move.to]
    board[move.from].type = move.piece // to undo any promotions
    board[move.to] = null

    /* restore pieces captured by a multi-capture charge */
    if (move.multiCaptures && move.multiCaptures.length) {
      for (var mcUndoIndex = 0; mcUndoIndex < move.multiCaptures.length; mcUndoIndex++) {
        var mcUndoSquare = SQUARES[move.multiCaptures[mcUndoIndex]]
        if (mcUndoSquare !== undefined && mcUndoSquare !== move.to) {
          board[mcUndoSquare] = { type: move.multiCapturedTypes[mcUndoIndex], color: them }
        }
      }
    }
`,
    'multi-capture undo',
  );
  patched = replaceOnce(
    patched,
    `    move.flags = flags

    return move`,
    `    if (move.multiCaptures && move.multiCaptures.length && flags.indexOf('c') < 0) flags += 'c'
    move.flags = flags

    return move`,
    'multi-capture pretty flags',
  );
  return patched;
}
