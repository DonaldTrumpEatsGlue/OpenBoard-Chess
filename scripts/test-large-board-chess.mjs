import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const source = await readFile(new URL('../src/large-board-chess.js', import.meta.url), 'utf8');
const context = { console, structuredClone };
runInNewContext(source, context);
const LargeBoardChess = context.OpenboardLargeChess;

for (const size of [6, 8, 10, 12, 14, 16, 18, 20]) {
  const game = new LargeBoardChess(size);
  const board = game.board();
  assert.equal(board.length, size);
  assert.ok(board.every((row) => row.length === size));
  assert.equal(board.flat().filter((piece) => piece?.type === 'p').length, size * 2);
  assert.equal(board.flat().filter((piece) => piece?.type === 'k').length, 2);
  assert.equal(board[0].filter(Boolean).length, size);
  assert.equal(board[size - 1].filter(Boolean).length, size);
  const lastFile = String.fromCharCode(96 + size);
  assert.equal(game.get(`${lastFile}${size}`)?.color, 'b');
  assert.equal(game.get(`${lastFile}1`)?.color, 'w');
}

const roundTrip = new LargeBoardChess(20);
const reloaded = new LargeBoardChess(20);
assert.equal(reloaded.load(roundTrip.fen()), true, 'a 20x20 FEN must load back into the large-board engine');
assert.equal(reloaded.fen(), roundTrip.fen(), 'a 20x20 FEN must round-trip exactly');

const game = new LargeBoardChess(12);
assert.deepEqual(
  [...game.moves({ square: 'a2', verbose: true }).map((move) => move.to)].sort(),
  ['a3', 'a4'],
);
assert.ok(game.moves({ square: 'd1', verbose: true }).some((move) => move.to === 'c3'));

const before = game.fen();
const pawnMove = game.moves({ square: 'a2', verbose: true }).find((move) => move.to === 'a4');
game.move(pawnMove);
assert.equal(game.turn(), 'b');
assert.equal(game.get('a4')?.type, 'p');
game.undo();
assert.equal(game.fen(), before);

game.setCustomMovement('d1', {
  vectors: [{ dx: 3, dy: 2, mode: 'both' }],
  movementType: 'leap',
  captureMode: 'both',
  range: 1,
  mirror: false,
  jump: true,
});
assert.ok(game.moves({ square: 'd1', verbose: true }).some((move) => move.to === 'g3'));

const customPawnGame = new LargeBoardChess(10);
for (const row of customPawnGame.squares) row.fill(null);
customPawnGame.put({ type: 'p', color: 'w' }, 'e2');
customPawnGame.put({ type: 'k', color: 'w' }, 'a1');
customPawnGame.put({ type: 'k', color: 'b' }, 'j10');
customPawnGame.setCustomMovement('e2', {
  vectors: [{ dx: 0, dy: 1, mode: 'both' }],
  movementType: 'step',
  captureMode: 'both',
  range: 1,
  mirror: true,
  promotion: true,
  pawnStep: true,
});
assert(customPawnGame.moves({ square: 'e2', verbose: true }).some((move) => move.to === 'e4'),
  'a custom pawn on a 10x10 board must double-step from its home rank');
customPawnGame.move(customPawnGame.moves({ square: 'e2', verbose: true }).find((move) => move.to === 'e4'));
assert(!customPawnGame.moves({ square: 'e4', verbose: true }).some((move) => move.to === 'e6'),
  'a custom pawn must lose the double step after moving');
customPawnGame.undo();
assert(customPawnGame.moves({ square: 'e2', verbose: true }).some((move) => move.to === 'e4'),
  'undo must restore the custom pawn double step');

const castleGame = new LargeBoardChess(10);
for (const row of castleGame.squares) row.fill(null);
castleGame.put({ type: 'k', color: 'w' }, 'f1');
castleGame.put({ type: 'r', color: 'w' }, 'i1');
castleGame.put({ type: 'k', color: 'b' }, 'f10');
const castle = castleGame.moves({ square: 'f1', verbose: true }).find((move) => move.flags.includes('k'));
assert.equal(castle?.to, 'h1');
castleGame.move(castle);
assert.equal(castleGame.get('h1')?.type, 'k');
assert.equal(castleGame.get('g1')?.type, 'r');
castleGame.undo();
assert.equal(castleGame.get('f1')?.type, 'k');
assert.equal(castleGame.get('i1')?.type, 'r');

const chaosCastleGame = new LargeBoardChess(18);
for (const row of chaosCastleGame.squares) row.fill(null);
chaosCastleGame.put({ type: 'k', color: 'w' }, 'j1');
chaosCastleGame.put({ type: 'r', color: 'w' }, 'f1');
chaosCastleGame.put({ type: 'r', color: 'w' }, 'm1');
chaosCastleGame.put({ type: 'k', color: 'b' }, 'j18');
const chaosStartFen = chaosCastleGame.fen();
assert.ok(chaosStartFen.includes(' KQkq '), 'an 18x18 FEN must keep castling rights');
const chaosReloaded = new LargeBoardChess(18);
assert.equal(chaosReloaded.load(chaosStartFen), true);
assert.equal(chaosReloaded.castlingRights.w.k, true);
assert.equal(chaosReloaded.castlingRights.w.q, true);
assert.equal(chaosReloaded.castlingRights.b.k, true);
assert.equal(chaosReloaded.castlingRights.b.q, true);
const chaosCastles = chaosReloaded.moves({ square: 'j1', verbose: true });
const queensideCastle = chaosCastles.find((move) => move.flags.includes('q'));
const kingsideCastle = chaosCastles.find((move) => move.flags.includes('k'));
assert.equal(queensideCastle?.to, 'h1', 'White must be able to castle queenside on 18x18');
assert.equal(kingsideCastle?.to, 'l1', 'White must be able to castle kingside on 18x18');
chaosReloaded.move(queensideCastle);
assert.equal(chaosReloaded.get('h1')?.type, 'k');
assert.equal(chaosReloaded.get('i1')?.type, 'r');
assert.equal(chaosReloaded.get('f1'), null);
chaosReloaded.undo();
assert.equal(chaosReloaded.get('j1')?.type, 'k');
assert.equal(chaosReloaded.get('f1')?.type, 'r');

const blockedCastleGame = new LargeBoardChess(18);
for (const row of blockedCastleGame.squares) row.fill(null);
blockedCastleGame.put({ type: 'k', color: 'w' }, 'j1');
blockedCastleGame.put({ type: 'r', color: 'w' }, 'f1');
blockedCastleGame.put({ type: 'r', color: 'w' }, 'm1');
blockedCastleGame.put({ type: 'k', color: 'b' }, 'j18');
blockedCastleGame.put({ type: 'n', color: 'w' }, 'g1');
const blockedCastles = blockedCastleGame.moves({ square: 'j1', verbose: true });
assert(!blockedCastles.some((move) => move.flags.includes('q')),
  'a piece between the king and the queenside rook must stop queenside castling');
assert(blockedCastles.some((move) => move.flags.includes('k')),
  'a blocker on the queenside must not stop kingside castling');

const chaosPawnGame = new LargeBoardChess(18);
for (const row of chaosPawnGame.squares) row.fill(null);
chaosPawnGame.put({ type: 'k', color: 'w' }, 'j1');
chaosPawnGame.put({ type: 'k', color: 'b' }, 'j18');
chaosPawnGame.put({ type: 'p', color: 'w' }, 'a6');
chaosPawnGame.put({ type: 'p', color: 'b' }, 'a13');
chaosPawnGame.put({ type: 'p', color: 'w' }, 'b6');
chaosPawnGame.put({ type: 'p', color: 'w' }, 'b8');
assert.equal(chaosPawnGame.setPawnStartRows({ w: 18 - 6, b: 6 - 1 }), true);
assert.deepEqual([...chaosPawnGame.moves({ square: 'a6', verbose: true }).map((move) => move.to)].sort(),
  ['a7', 'a8'], 'a Chaos pawn on rank 6 must double-step on its first move');
assert.deepEqual([...chaosPawnGame.moves({ square: 'b6', verbose: true }).map((move) => move.to)].sort(),
  ['b7'], 'a blocked Chaos pawn must not double-step');
const chaosDouble = chaosPawnGame.moves({ square: 'a6', verbose: true }).find((move) => move.to === 'a8');
chaosPawnGame.move(chaosDouble);
assert(!chaosPawnGame.moves({ square: 'a8', verbose: true }).some((move) => move.to === 'a10'),
  'a Chaos pawn must lose the double step after moving');
chaosPawnGame.undo();
assert(chaosPawnGame.moves({ square: 'a6', verbose: true }).some((move) => move.to === 'a8'),
  'undo must restore the Chaos pawn double step');
const blackTurnFen = chaosPawnGame.fen().split(' ');
blackTurnFen[1] = 'b';
assert.equal(chaosPawnGame.load(blackTurnFen.join(' ')), true);
assert.deepEqual([...chaosPawnGame.moves({ square: 'a13', verbose: true }).map((move) => move.to)].sort(),
  ['a11', 'a12'], 'a black Chaos pawn on rank 13 must double-step on its first move');

const chaosSpearGame = new LargeBoardChess(18);
for (const row of chaosSpearGame.squares) row.fill(null);
chaosSpearGame.put({ type: 'k', color: 'w' }, 'j1');
chaosSpearGame.put({ type: 'k', color: 'b' }, 'j18');
chaosSpearGame.put({ type: 'p', color: 'w' }, 'd5');
chaosSpearGame.setCustomMovement('d5', {
  vectors: [{ dx: 0, dy: 1, mode: 'both' }, { dx: -1, dy: 1, mode: 'both' }, { dx: 1, dy: 1, mode: 'both' }],
  movementType: 'step',
  captureMode: 'both',
  range: 1,
  mirror: true,
  jump: false,
  promotion: true,
  pawnStep: true,
});
assert(chaosSpearGame.moves({ square: 'd5', verbose: true }).some((move) => move.to === 'd7'),
  'a custom pawn on rank 5 must double-step on its first move');
chaosSpearGame.move(chaosSpearGame.moves({ square: 'd5', verbose: true }).find((move) => move.to === 'd7'));
assert(!chaosSpearGame.moves({ square: 'd7', verbose: true }).some((move) => move.to === 'd9'),
  'a custom Chaos pawn must lose the double step after moving');
chaosSpearGame.undo();
assert(chaosSpearGame.moves({ square: 'd5', verbose: true }).some((move) => move.to === 'd7'),
  'undo must restore the custom Chaos pawn double step');

const enPassantGame = new LargeBoardChess(10);
for (const [from, to] of [
  ['e2', 'e4'], ['a9', 'a8'],
  ['e4', 'e5'], ['a8', 'a7'],
  ['e5', 'e6'], ['b9', 'b8'],
  ['e6', 'e7'], ['d9', 'd7'],
]) {
  const move = enPassantGame.moves({ square: from, verbose: true }).find((candidate) => candidate.to === to);
  assert.ok(move, `${from}-${to} should be available`);
  enPassantGame.move(move);
}
const enPassant = enPassantGame.moves({ square: 'e7', verbose: true }).find((move) => move.to === 'd8');
assert.equal(enPassant?.flags, 'e');
enPassantGame.move(enPassant);
assert.equal(enPassantGame.get('d8')?.color, 'w');
assert.equal(enPassantGame.get('d7'), null);

for (const row of game.squares) row.fill(null);
game.put({ type: 'k', color: 'w' }, 'b1');
game.put({ type: 'k', color: 'b' }, 'b8');
game.put({ type: 'p', color: 'w' }, 'a11');
assert.deepEqual(
  [...game.moves({ square: 'a11', verbose: true }).map((move) => move.promotion)].sort(),
  ['b', 'n', 'q', 'r'],
);

const customPromotionGame = new LargeBoardChess(16);
for (const row of customPromotionGame.squares) row.fill(null);
customPromotionGame.put({ type: 'k', color: 'w' }, 'a1');
customPromotionGame.put({ type: 'k', color: 'b' }, 'a16');
customPromotionGame.put({ type: 'p', color: 'w' }, 'e15');
customPromotionGame.setCustomMovement('e15', {
  vectors: [{ dx: 0, dy: 1, mode: 'both' }],
  movementType: 'step',
  captureMode: 'both',
  range: 1,
  mirror: false,
  jump: false,
  promotion: true,
});
assert.deepEqual(
  [...customPromotionGame.moves({ square: 'e15', verbose: true })
    .filter((move) => move.to === 'e16')
    .map((move) => move.promotion)].sort(),
  ['b', 'n', 'q', 'r'],
);

assert.throws(() => new LargeBoardChess(9), /must be 6, 8, 10, 12, 14, 16, 18, or 20/);
console.log('Large-board chess tests passed: board sizes, starting positions, moves, undo, custom movement, and promotion.');
