import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const source = await readFile(new URL('../src/game-insights.js', import.meta.url), 'utf8');
const context = vm.createContext({});
vm.runInContext(source, context);
const insights = context.OpenboardGameInsights;

test('recognizes common openings and the plans they create', () => {
  const sicilian = insights.openingForHistory(['e4', 'c5']);
  assert.equal(sicilian.name, 'Sicilian Defense');
  assert.match(sicilian.theme, /counterplay/i);

  const kingsIndian = insights.openingForHistory(['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4']);
  assert.equal(kingsIndian.name, 'King’s Indian Defense');
  assert.match(kingsIndian.theme, /kingside/i);

  const ruyLopez = insights.openingForHistory(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5']);
  assert.equal(ruyLopez.name, 'Ruy Lopez · Spanish Opening');

  const twoKnights = insights.openingForHistory(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6']);
  assert.equal(twoKnights.name, 'Italian · Two Knights Defense');

  const polerio = insights.openingForHistory(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5']);
  assert.equal(polerio.name, 'Italian · Polerio Defense');
});

test('recognizes the Slippery Serpent 18x18 line from the first move through checkmate', () => {
  const line = ['Bg7', 'Ri11', 'j7', 'Bk11', 'm7', 'Bj8', 'Bl8', 'Re11', 'Bxg13', 'Rxe4', 'Rxe4', 'Bxh14', 'Bxh14', 'Bxj16'];
  assert.equal(insights.openingForHistory(['Bg7']).name, 'Slippery Serpent');
  assert.equal(insights.openingForHistory(line.slice(0, 8)).name, 'Slippery Serpent');
  assert.equal(insights.openingForHistory([...line.slice(0, 13), 'Bxj16#']).name, 'Slippery Serpent');
  // The name stays when Black counters with a different move.
  assert.equal(insights.openingForHistory(['Bg7', 'd5', 'j7', 'e6']).name, 'Slippery Serpent');
  assert.equal(insights.matchedOpeningForHistory(['Bg7', 'd5', 'j7']).name, 'Slippery Serpent');
  assert.equal(insights.matchedOpeningForHistory(['e4']), null);
  // Only White's moves are book. Black's replies are left for normal grading.
  assert.equal(insights.getMoveContext(line, 0, {}).book, true);
  assert.equal(insights.getMoveContext(line, 12, {}).book, true);
  assert.equal(insights.getMoveContext(line, 13, {}).book, true);
  assert.equal(insights.getMoveContext(line, 1, {}).book, false);
  assert.equal(insights.getMoveContext(line, 11, {}).book, false);
  // White's book move still counts when Black plays a different reply.
  assert.equal(insights.getMoveContext(['Bg7', 'd5', 'j7'], 2, {}).book, true);
});

test('uses broad opening-family names before enough moves exist for a specific line', () => {
  assert.equal(insights.openingForHistory([]), null);
  assert.equal(insights.openingForHistory(['e4']).name, 'King’s Pawn Opening');
  assert.equal(insights.openingForHistory(['e4', 'e5']).name, 'Open Game');
  assert.equal(insights.openingForHistory(['e4', 'e5', 'Nf3', 'Nc6']).name, 'Open Game');
});

test('recognizes flexible openings and labels uncommon replies without calling them book moves', () => {
  assert.equal(insights.openingForHistory(['Nf3']).name, 'Réti Opening');
  assert.equal(insights.openingForHistory(['e3']).name, 'Uncommon Opening · e3');
  assert.equal(insights.openingForHistory(['e4']).name, 'King’s Pawn Opening');
  assert.equal(insights.openingForHistory(['e4', 'a6', 'Bb5', 'c5']).name, 'St. George Defense · ...c5 setup');
  const retiA5 = insights.getMoveContext(['Nf3', 'a5'], 1, {
    piece: 'p',
    to: 'a5',
  });
  assert.equal(retiA5.opening.name, 'Réti Opening · ...a5');
  assert.equal(retiA5.book, false);
  assert.match(retiA5.theme, /queenside space/i);

  const flankAdvance = insights.getMoveContext(['d4', 'd5', 'c4', 'a5'], 3, {
    piece: 'p',
    to: 'a5',
  });
  assert.match(flankAdvance.theme, /queenside flank pawn advance/i);
});

test('marks only moves that continue a recognized book line', () => {
  const line = ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'];
  assert.equal(insights.getMoveContext(line, 4, {}).book, true);
  const defense = insights.getMoveContext(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6'], 5, {});
  assert.equal(defense.bookName, 'Italian · Two Knights Defense');
  assert.match(defense.bookTheme, /develops with tempo/i);
  assert.equal(insights.getMoveContext(['e4', 'e5', 'Nf3', 'd6'], 3, {}).book, true);
  assert.equal(insights.getMoveContext(['e4', 'c5', 'Nf3', 'd6', 'd4', 'd5'], 5, {}).book, false);
  assert.equal(insights.getMoveContext(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'd6'], 5, {}).book, false);
});

test('marks Réti book moves and leaves off-book replies for engine grading', () => {
  assert.equal(insights.getMoveContext(['Nf3'], 0, {}).book, true);
  assert.equal(insights.getMoveContext(['Nf3', 'd5'], 1, {}).book, true);
  assert.equal(insights.getMoveContext(['Nf3', 'd5', 'e3'], 2, {}).book, true);
  assert.equal(insights.getMoveContext(['Nf3', 'd5', 'e3', 'e6'], 3, {}).book, false);
});

test('classifies move quality conservatively from centipawn loss', () => {
  assert.equal(insights.classifyMove({ loss: 0 }).label, 'Apex');
  assert.equal(insights.classifyMove({ loss: 10 }).label, 'Apex');
  assert.equal(insights.classifyMove({ loss: 25 }).label, 'Excellent');
  assert.equal(insights.classifyMove({ loss: 70 }).label, 'Good');
  assert.equal(insights.classifyMove({ loss: 150 }).label, 'Fumble');
  assert.equal(insights.classifyMove({ loss: 250 }).label, 'Fatal');
  assert.equal(insights.classifyMove({ loss: 400 }).label, 'Fatal');
  assert.equal(insights.classifyMove({ loss: 10, soundSacrifice: true }).label, 'Masterpiece');
});

test('uses the win-chance classifications and makes Apex the best move only', () => {
  assert.equal(insights.classifyMove({ loss: 0, scoreBefore: 100, scoreAfter: 100, isTopMove: true }).label, 'Apex');
  assert.equal(insights.classifyMove({ loss: 10, scoreBefore: 300, scoreAfter: 280 }).label, 'Excellent');
  assert.equal(insights.classifyMove({ loss: 50, scoreBefore: 300, scoreAfter: 250 }).label, 'Good');
  assert.equal(insights.classifyMove({ loss: 70, scoreBefore: 300, scoreAfter: 230 }).label, 'Fumble');
  assert.notEqual(insights.classifyMove({ loss: 50, scoreBefore: 300, scoreAfter: 250 }).label, 'Apex');
  for (const removed of ['Razor', 'Steady', 'Drift']) {
    assert.notEqual(insights.classifyMove({ loss: 50, scoreBefore: 300, scoreAfter: 250 }).label, removed);
  }
  assert.equal(insights.classifyMove({ loss: 220, scoreBefore: 300, scoreAfter: 80 }).label, 'Fumble');
  assert.equal(insights.classifyMove({ loss: 400, scoreBefore: 300, scoreAfter: -100 }).label, 'Fatal');
  assert.equal(insights.classifyMove({ loss: 0, scoreBefore: 0, scoreAfter: 0, secondBestScore: -400, isTopMove: true }).label, 'Lifeline');
  assert.equal(insights.classifyMove({ loss: 0, scoreBefore: 400, scoreAfter: 400, secondBestScore: -200, isTopMove: true, sacrifice: true }).label, 'Masterpiece');
  assert.equal(insights.classifyMove({ loss: 300, scoreBefore: 400, scoreAfter: 50, opponentBlundered: true }).label, 'Blindspot');
  assert.equal(insights.classifyMove({ loss: 0, scoreBefore: 100, scoreAfter: -100000, forcedMateAllowed: true }).label, 'Fatal');
});

test('has an SVG icon for every grade and only existing PNG sprites', async () => {
  const names = ['masterpiece', 'lifeline', 'apex', 'excellent', 'good', 'blindspot', 'fumble', 'fatal', 'book'];
  for (const name of names) {
    await access(new URL(`../Classifications/svg/${name}.svg`, import.meta.url));
    try {
      await access(new URL(`../Classifications/png/${name}.png`, import.meta.url));
    } catch (error) {
      // The board badge falls back to the SVG icon when a PNG sprite is missing.
      assert.equal(error.code, 'ENOENT');
    }
  }
});
