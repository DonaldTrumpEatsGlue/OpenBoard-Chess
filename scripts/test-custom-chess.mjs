import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { patchChessSource } from '../src/custom-chess-patch.js';

const source = await readFile(new URL('../node_modules/chess.js/chess.js', import.meta.url), 'utf8');
const temporaryModule = join(tmpdir(), `openboard-chess-${randomUUID()}.cjs`);
await writeFile(temporaryModule, patchChessSource(source));

try {
  const require = createRequire(import.meta.url);
  const { Chess } = require(temporaryModule);
  const custom = (vectors, options = {}) => ({
    vectors,
    movementType: options.movementType ?? 'step',
    captureMode: options.captureMode ?? 'both',
    range: options.range ?? 1,
    mirror: options.mirror === true,
    jump: options.jump === true,
    promotion: options.promotion === true,
  });

  const leapGame = new Chess();
  assert.equal(leapGame.load('7k/8/8/8/8/8/8/R6K w - - 0 1'), true);
  leapGame.setCustomMovement('a1', custom([{ dx: 2, dy: 3 }]));
  assert(leapGame.moves({ square: 'a1' }).includes('Rc4'));
  assert(!leapGame.moves({ square: 'a1' }).includes('Ra2'));
  assert(leapGame.move({ from: 'a1', to: 'c4' }));
  assert.equal(leapGame.get('c4').type, 'r');
  leapGame.undo();
  assert(leapGame.moves({ square: 'a1' }).includes('Rc4'), 'undo should restore the custom movement rule');

  const slideGame = new Chess();
  assert.equal(slideGame.load('7k/8/8/8/8/8/8/R1N4K w - - 0 1'), true);
  slideGame.setCustomMovement('a1', custom([{ dx: 1, dy: 0 }], { movementType: 'slide', range: 8 }));
  assert(slideGame.moves({ square: 'a1' }).includes('Rb1'));
  assert(!slideGame.moves({ square: 'a1' }).includes('Rc1'));
  assert(!slideGame.moves({ square: 'a1' }).includes('Rd1'));
  slideGame.setCustomMovement('a1', custom([{ dx: 1, dy: 0 }], { movementType: 'slide', range: 8, jump: true }));
  assert(slideGame.moves({ square: 'a1' }).includes('Rd1'), 'jumping sliders should pass through blockers');

  const captureGame = new Chess();
  assert.equal(captureGame.load('7k/8/8/8/8/8/1n6/R6K w - - 0 1'), true);
  captureGame.setCustomMovement('a1', custom([{ dx: 1, dy: 1, mode: 'capture' }]));
  assert(captureGame.moves({ square: 'a1' }).includes('Rxb2'));
  assert(!captureGame.moves({ square: 'a1' }).includes('Ra2'), 'capture-only vectors must not move to empty squares');

  const attackGame = new Chess();
  assert.equal(attackGame.load('8/6k1/5R2/8/8/8/8/7K b - - 0 1'), true);
  attackGame.setCustomMovement('f6', custom([{ dx: 1, dy: 1 }]));
  assert.equal(attackGame.is_attacked('g7', 'w'), true);
  assert.equal(attackGame.in_check(), true, 'custom movement must participate in check detection');

  const replacementAttackGame = new Chess();
  assert.equal(replacementAttackGame.load('8/8/8/8/3R4/8/8/4k2K b - - 0 1'), true);
  replacementAttackGame.setCustomMovement('d4', custom([{ dx: 1, dy: 2 }], { movementType: 'leap', jump: true }));
  assert.equal(replacementAttackGame.is_attacked('e4', 'w'), false,
    'a custom piece must not retain its carrier rook attacks');
  assert.equal(replacementAttackGame.is_attacked('e6', 'w'), true,
    'a custom piece must attack using its Studio movement');

  const attackOnlyGame = new Chess();
  assert.equal(attackOnlyGame.load('8/6k1/5R2/8/8/8/8/7K w - - 0 1'), true);
  attackOnlyGame.setCustomMovement('f6', custom([{ dx: 1, dy: 1, mode: 'attack' }]));
  assert.equal(attackOnlyGame.is_attacked('g7', 'w'), true);
  assert.equal(attackOnlyGame.moves({ square: 'f6' }).length, 0, 'attack-only vectors must not create moves');

  const kingSafetyGame = new Chess();
  assert.equal(kingSafetyGame.load('7k/8/8/8/8/6r1/8/R3K3 w - - 0 1'), true);
  kingSafetyGame.setCustomMovement('g3', custom([{ dx: -2, dy: -2 }]));
  assert.equal(kingSafetyGame.in_check(), true);
  assert(!kingSafetyGame.moves({ square: 'a1' }).includes('Ra2'), 'custom attacks must constrain legal king safety');

  const mirroredGame = new Chess();
  assert.equal(mirroredGame.load('r6k/8/8/8/8/8/8/7K b - - 0 1'), true);
  mirroredGame.setCustomMovement('a8', custom([{ dx: 0, dy: 1 }], { mirror: true }));
  assert(mirroredGame.moves({ square: 'a8' }).includes('Ra7'), 'mirrored movement must reverse for Black');

  const promotionGame = new Chess();
  assert.equal(promotionGame.load('7k/P7/8/8/8/8/8/7K w - - 0 1'), true);
  promotionGame.setCustomMovement('a7', custom([{ dx: 0, dy: 1 }], { promotion: true }));
  const promotions = promotionGame.moves({ square: 'a7', verbose: true });
  assert.deepEqual(promotions.map((move) => move.promotion).sort(), ['b', 'n', 'q', 'r']);
  assert(promotionGame.move({ from: 'a7', to: 'a8', promotion: 'n' }));
  assert.equal(promotionGame.get('a8').type, 'n');

  const compoundGame = new Chess();
  assert.equal(compoundGame.load('7k/8/8/8/8/8/8/R6K w - - 0 1'), true);
  compoundGame.setCustomMovement('a1', {
    vectors: [],
    parts: [
      { movementType: 'slide', vectors: [{ dx: 1, dy: 0 }, { dx: 0, dy: 1 }], range: 7 },
      { movementType: 'leap', vectors: [{ dx: 2, dy: 1 }], range: 1, jump: true },
    ],
    movementType: 'compound',
    captureMode: 'both',
    range: 1,
    mirror: false,
    jump: false,
    promotion: false,
  });
  const compoundMoves = compoundGame.moves({ square: 'a1' });
  assert(compoundMoves.includes('Rb1'), 'compound slide part must move along ranks');
  assert(compoundMoves.includes('Ra2'), 'compound slide part must move along files');
  assert(compoundMoves.includes('Rc2'), 'compound leap part must keep the knight jump');

  const backRankGame = new Chess();
  assert.equal(backRankGame.load('7k/8/8/8/8/8/1N6/K7 w - - 0 1'), true);
  backRankGame.setCustomMovement('b2', custom([{ dx: 0, dy: -1 }], { promotion: true }));
  const backRankMoves = backRankGame.moves({ square: 'b2', verbose: true });
  assert(backRankMoves.some((move) => move.to === 'b1'), 'a piece may step back to its own back rank');
  assert.equal(backRankMoves.filter((move) => move.promotion).length, 0,
    'custom pieces must never promote on their own back rank');
  assert(backRankGame.move({ from: 'b2', to: 'b1' }));
  assert.equal(backRankGame.get('b1').type, 'n');

  const pawnStepGame = new Chess();
  assert.equal(pawnStepGame.load('7k/8/8/8/8/8/4P3/7K w - - 0 1'), true);
  pawnStepGame.setCustomMovement('e2', {
    ...custom([{ dx: 0, dy: 1 }], { promotion: true }),
    pawnStep: true,
  });
  assert(pawnStepGame.moves({ square: 'e2' }).includes('e4'), 'a custom pawn must double-step from its home rank');
  assert(pawnStepGame.moves({ square: 'e2' }).includes('e3'), 'a custom pawn keeps its single step');
  assert(pawnStepGame.move({ from: 'e2', to: 'e4' }));
  assert(!pawnStepGame.moves({ square: 'e4' }).includes('e6'), 'a custom pawn loses the double step after moving');
  pawnStepGame.undo();
  assert(pawnStepGame.moves({ square: 'e2' }).includes('e4'), 'undo must restore the double-step eligibility');

  const blockedPawnGame = new Chess();
  assert.equal(blockedPawnGame.load('7k/8/8/8/8/4n3/4P3/7K w - - 0 1'), true);
  blockedPawnGame.setCustomMovement('e2', {
    ...custom([{ dx: 0, dy: 1 }], { promotion: true }),
    pawnStep: true,
  });
  assert(!blockedPawnGame.moves({ square: 'e2' }).includes('e4'), 'a blocked custom pawn cannot double-step');

  const blackPawnGame = new Chess();
  assert.equal(blackPawnGame.load('7k/4p3/8/8/8/8/8/7K b - - 0 1'), true);
  blackPawnGame.setCustomMovement('e7', {
    ...custom([{ dx: 0, dy: 1 }], { promotion: true, mirror: true }),
    pawnStep: true,
  });
  assert(blackPawnGame.moves({ square: 'e7' }).includes('e5'), 'a black custom pawn must double-step forward');

  console.log('Custom chess movement tests passed: leaps, slides, compound moves, captures, attacks, mirroring, pawn double steps, undo, and far-rank promotion.');
} finally {
  await rm(temporaryModule, { force: true });
}
