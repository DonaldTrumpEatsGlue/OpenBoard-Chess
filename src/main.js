let game = typeof Chess === 'undefined' ? null : new Chess();
let activeBoardSize = 8;
const boardElement = document.querySelector('#board');
const evalWrap = document.querySelector('#eval-wrap');
const evalBar = document.querySelector('#eval-bar');
const evalFill = document.querySelector('#eval-fill');
const evalValue = document.querySelector('#eval-value');
const moveListElement = document.querySelector('#move-list');
const gameMessage = document.querySelector('#game-message');
const difficultySelect = document.querySelector('#difficulty');
const promotionDialog = document.querySelector('#promotion-dialog');
const playColorSelect = document.querySelector('#play-color');
const timeControlSelect = document.querySelector('#time-control');
const maxEngineTimeSelect = document.querySelector('#max-engine-time');
const maxEngineTimeSetting = document.querySelector('#max-engine-time-setting');
const boardThemeSelect = document.querySelector('#board-theme');
const pieceSetSelect = document.querySelector('#piece-set');
const pieceStyleCatalog = window.OpenboardPieceStyles || { collections: [], byId: new Map(), autoMap: {}, coreSlugs: [], original: null };
const pieceStyleCollections = Array.isArray(pieceStyleCatalog.collections) ? pieceStyleCatalog.collections : [];
const pieceStyleById = pieceStyleCatalog.byId instanceof Map ? pieceStyleCatalog.byId : new Map(pieceStyleCollections.map((style) => [style.id, style]));
function selectedPieceCollection() {
  const selected = pieceSetSelect?.value || 'supplied';
  if (selected === 'supplied') return pieceStyleCatalog.original || null;
  if (selected === 'auto') {
    const autoId = pieceStyleCatalog.autoMap?.[boardThemeSelect?.value] || pieceStyleCollections[0]?.id;
    return pieceStyleById.get(autoId) || pieceStyleCollections[0] || null;
  }
  return pieceStyleById.get(selected) || null;
}
function pieceCollectionAssetUrl(style, sideFolder, prefix, slug, version) {
  if (!style) return '';
  const base = String(style.assetBase || './pieces').replace(/^\.\//, '');
  const suffix = version ? `?v=${version}` : '';
  return new URL(`./${base}/${sideFolder}/${prefix}-${slug}.png${suffix}`, document.baseURI).href;
}
function styledPieceImagePath(original) {
  const style = selectedPieceCollection();
  if (!style || style.id === 'supplied') return original;
  const match = String(original || '').match(/^\.?\/?pieces\/(White|Black)\/(white|black)-([a-z0-9_]+)\.png(?:\?v=\d+)?$/i);
  if (!match) return original;
  const slug = match[3];
  if (style.kind === 'partial' && !(pieceStyleCatalog.coreSlugs || []).includes(slug)) return original;
  return pieceCollectionAssetUrl(style, match[1], match[2], slug);
}
const interfaceThemeSelect = document.querySelector('#interface-theme');
const soundToggle = document.querySelector('#sound-toggle');
const messageDialog = document.querySelector('#message-dialog');
const botDirectory = document.querySelector('#bot-directory');
const botDirectoryGrid = document.querySelector('#bot-directory-grid');
const customRulesDialog = document.querySelector('#custom-rules-dialog');
const positionEditorDialog = document.querySelector('#position-editor-dialog');
const soundSettingsDialog = document.querySelector('#sound-settings-dialog');
const displaySettingsDialog = document.querySelector('#display-settings-dialog');
const onlineDialog = document.querySelector('#online-dialog');
const accountDialog = document.querySelector('#account-dialog');
const practiceSetupDialog = document.querySelector('#practice-setup-dialog');
const practiceCoachElement = document.querySelector('#practice-coach');
const practiceCoachHome = practiceCoachElement.parentElement;
const profilesPage = document.querySelector('#profiles-page');
const playerProfilePage = document.querySelector('#player-profile-page');
const gamePage = document.querySelector('#game-page');
const socialPanel = document.querySelector('#social-panel');
const onlineLeaveDialog = document.querySelector('#online-leave-dialog');
const onlineOpponentLeftDialog = document.querySelector('#online-opponent-left-dialog');
const onlineDrawOfferDialog = document.querySelector('#online-draw-offer-dialog');
const resignConfirmDialog = document.querySelector('#resign-confirm-dialog');
const gameOverDialog = document.querySelector('#game-over-dialog');
const rematchOfferDialog = document.querySelector('#rematch-offer-dialog');
const pieceTheme = window.OpenboardPieceThemes.classic;
const pieceAssetNames = window.OpenboardPieceThemes.suppliedAssets;
const soundManifest = window.OpenboardSoundManifest;
const defaultAudioSettings = {
  muted: false,
  masterVolume: 0.7,
  effectsVolume: 0.8,
  events: Object.fromEntries(Object.entries(soundManifest).map(([id, sound]) => [id, sound.available])),
};
const bots = {
  pip: { name: 'Pip', elo: 250, depth: 0, variety: 12, difficulty: 'BEGINNER', style: 'casual', description: 'A cheerful beginner who makes frequent mistakes and enjoys surprising moves.' },
  juniper: { name: 'Juniper', elo: 400, depth: 1, variety: 8, difficulty: 'BEGINNER', style: 'casual', description: 'A relaxed learner who likes getting pieces into the game.' },
  scout: { name: 'Scout', elo: 600, depth: 1, variety: 7, difficulty: 'CASUAL', style: 'casual', description: 'A curious explorer who spots simple captures but misses deeper tactics.' },
  moss: { name: 'Moss', elo: 800, depth: 1, variety: 4, difficulty: 'CASUAL', style: 'defensive', description: 'A patient defender who keeps the position calm and protects material.' },
  sage: { name: 'Sage', elo: 1000, depth: 2, variety: 4, difficulty: 'INTERMEDIATE', style: 'positional', description: 'A measured player who develops carefully and prefers sound trades.' },
  ember: { name: 'Ember', elo: 1200, depth: 2, variety: 3, difficulty: 'INTERMEDIATE', style: 'attacking', description: 'An energetic attacker who looks for open lines and tactical chances.' },
  rook: { name: 'Rook', elo: 1400, depth: 3, variety: 4, difficulty: 'ADVANCED', style: 'defensive', description: 'A sturdy opponent who values safety, structure, and connected rooks.' },
  lyra: { name: 'Lyra', elo: 1600, depth: 3, variety: 3, difficulty: 'ADVANCED', style: 'positional', description: 'A strategic thinker who aims for active pieces and lasting advantages.' },
  vale: { name: 'Vale', elo: 1800, depth: 3, variety: 2, difficulty: 'EXPERT', style: 'tactical', description: 'A sharp tactician who calculates forcing moves and punishes loose pieces.' },
  atlas: { name: 'Atlas', elo: 2000, depth: 4, variety: 3, thinkMs: 900, difficulty: 'EXPERT', style: 'positional', description: 'A resilient all-rounder who combines patient planning with accurate tactics.' },
  nyx: { name: 'Nyx', elo: 2200, depth: 5, variety: 2, thinkMs: 1400, difficulty: 'MASTER', style: 'attacking', description: 'A dangerous attacker who presses for initiative at every opportunity.' },
  sol: { name: 'Sol', elo: 2400, depth: 5, variety: 1, thinkMs: 1600, difficulty: 'MASTER', style: 'tactical', description: 'A demanding opponent who searches for precise combinations and endgames.' },
  quartz: { name: 'Quartz', elo: 2600, depth: 6, variety: 1, thinkMs: 1900, difficulty: 'ELITE', style: 'positional', description: 'The strongest regular profile: disciplined, calculating, and hard to dislodge.' },
  max: {
    name: 'MAX ENGINE',
    elo: 3200,
    depth: 20,
    thinkMs: 30000,
    difficulty: 'UNRESTRICTED',
    unrestricted: true,
    description: 'Full Stockfish 19 strength with no skill restriction. Its effective strength varies with search time and device.',
  },
  // Original cat opponents. Their portrait, playing style, and dialogue are independent of the chess rules.
  taffy: {
    name: 'Taffy', elo: 300, depth: 0, variety: 12, difficulty: 'BEGINNER', style: 'attacking', catBot: true,
    trait: 'The impulsive kitten',
    portrait: './assets/cat-opponents/taffy.png', idleGif: './assets/cat-opponents/taffy-idle.gif', color: '#e7a05a',
    description: 'A scarf-wearing kitten who pounces on tempting captures and sometimes forgets to check the whole board.',
    lines: {
      thinking: ['Hold on… that square looks suspicious.', 'I need to inspect this with my paw.', 'One tiny think. Then: pounce.', 'My brain is doing its little gears thing.'],
      move: ['Pounce! That was definitely planned.', 'I meant to do that. Probably.', 'Your move made my whiskers twitch.', 'Ooh, a new square to sit on.'],
      capture: ['Ooh, shiny piece! Mine now.', 'Could not resist the capture.', 'One less toy on your side.', 'Got it! Was it a trap? I do not know yet.'],
      playerCaptured: ['Hey! That was one of my favorites.', 'I was still playing with that piece!', 'Rude. I shall remember this.'],
      playerCheck: ['Eep! That was closer than I liked.', 'My tail just got twice as fluffy.', 'Okay, no more chasing imaginary butterflies.'],
      check: ['Tag! Your king is it.', 'I found your king. Look!', 'Check! Did I do that right?'],
      mate: ['Oh! I think that means I win. Purrhaps.', 'That was a very big pounce.', 'Checkmate! I planned that. Mostly.'],
      hello: ['Hi hi! I brought my lucky paw for this game.', 'Oh, a new game! I promise to sit still. Mostly.'],
      win: ['I WON! I WON! Did you see that?!', 'A tiny kitten-sized victory!'],
      loss: ['That was fun anyway. Can we play again?', 'I will get better. And maybe chase fewer imaginary bugs.'],
      draw: ['A tie! I call that a very good adventure.', 'We both get to keep our crowns.'],
      rewind: ['Back we go! Do-over!', 'Rewind? Okay, but I am pouncing again.', 'Wait, we are back here? I like this square.'],
    },
  },
  pebble: {
    name: 'Pebble', elo: 550, depth: 1, variety: 8, difficulty: 'CASUAL', style: 'positional', catBot: true,
    trait: 'The curious explorer',
    portrait: './assets/cat-opponents/pebble.png', idleGif: './assets/cat-opponents/pebble-idle.gif', color: '#c89c55',
    description: 'A bright-eyed explorer who likes discovering new squares, testing ideas, and learning from every exchange.',
    lines: {
      thinking: ['What is over on that square?', 'I have a theory. It involves this knight.', 'Let us see what happens if I go this way.', 'Maybe this square has a secret path.'],
      move: ['New territory!', 'That square looked interesting.', 'I am mapping the board as we go.', 'A small detour worth trying.'],
      capture: ['Found a souvenir!', 'A little treasure for my collection.', 'This expedition is going well.', 'A new piece for my explorer pack.'],
      playerCaptured: ['Interesting choice. I will investigate.', 'A setback is just a new path.', 'Noted in my exploration journal.'],
      playerCheck: ['Oh! A surprise around the corner.', 'I should have checked that route.', 'Time to find a safer path.'],
      check: ['I found a path to your king!', 'A little exploration turned into check.'],
      mate: ['The map led me right to victory!'],
      hello: ['Hello! I have never seen this exact board before. Have you?', 'Ready to explore? I made a map, but it has pawprints all over it.'],
      win: ['The expedition reached its destination!', 'We found the path. What a journey!'],
      loss: ['A new discovery: there is more to learn. Well played.', 'I would like to explore this position again sometime.'],
      draw: ['An even result. A map with two destinations!', 'We discovered a draw together.'],
      rewind: ['Back to an earlier square. Another path to explore.', 'A rewind! Let us see where this route goes.', 'Returning to a spot on the map.'],
    },
  },
  inkwell: {
    name: 'Inkwell', elo: 750, depth: 1, variety: 5, difficulty: 'CASUAL', style: 'positional', catBot: true,
    trait: 'The quiet scholar',
    portrait: './assets/cat-opponents/inkwell.png', idleGif: './assets/cat-opponents/inkwell-idle.gif', color: '#a58e6d',
    description: 'A bespectacled book cat who prefers careful development, tidy positions, and a moment to consider every move.',
    lines: {
      thinking: ['One moment. I am checking my notes.', 'There is a line here worth studying.', 'Patience. The board will explain itself.', 'I should like to check one more page first.'],
      move: ['A small improvement, carefully chosen.', 'The position is beginning to make sense.', 'I shall put that in the margin.', 'A tidy square for a tidy plan.'],
      capture: ['A useful exchange. Nothing more.', 'Material accounted for.', 'A clean capture. How satisfying.', 'That piece was standing on the wrong page.'],
      playerCaptured: ['An unfortunate footnote.', 'I will revise the plan.', 'That was not in the first edition.'],
      playerCheck: ['A sharp annotation from you.', 'I overlooked that detail. Correcting it now.'],
      check: ['Please note: that is check.', 'A line worth underlining.'],
      mate: ['And that concludes the chapter.'],
      hello: ['Good day. I have set aside a fresh page for our game.', 'Welcome. Shall we begin with a little order?'],
      win: ['The analysis is complete. A successful conclusion.', 'A well-constructed game. I am pleased with the result.'],
      loss: ['Your preparation was sound. I shall study this game.', 'A useful lesson. You have my respect.'],
      draw: ['A balanced result. Neither side could improve further.', 'A fitting conclusion to a well-fought study.'],
      rewind: ['Back to the previous page.', 'A revision. Let us study this line once more.', 'Rewind noted. I shall rewrite the paragraph.'],
    },
  },
  grumble: {
    name: 'Grumble', elo: 950, depth: 2, variety: 4, difficulty: 'INTERMEDIATE', style: 'defensive', catBot: true,
    trait: 'The stubborn defender',
    portrait: './assets/cat-opponents/grumble.png', idleGif: './assets/cat-opponents/grumble-idle.gif', color: '#92a0a2',
    description: 'A permanently unimpressed gray cat who builds a stubborn defense and would rather hold ground than chase glory.',
    lines: {
      thinking: ['Must I do everything myself?', 'I am considering my options. Quietly.', 'This position is becoming a nuisance.', 'I was having a perfectly nice nap before this.'],
      move: ['There. Are you satisfied?', 'A sensible move. Do not make a fuss.', 'I suppose that will do.', 'Fine. That move will keep things quiet.'],
      capture: ['That was in my way.', 'Good. One less problem.', 'I will take that, thank you.', 'Hmph. I needed that square more than you did.'],
      playerCaptured: ['Hmph. A temporary inconvenience.', 'I was finished with that piece anyway.', 'Do not get comfortable.'],
      playerCheck: ['Oh, very clever. Hmph.', 'That is irritating. I will deal with it.'],
      check: ['Your king is in trouble. Obviously.', 'Check. Try not to panic.'],
      mate: ['Well. That was finally worth my time.'],
      hello: ['You again? Fine. Sit down. Do not touch the pieces.', 'All right. One game. And no knocking things off the table.'],
      win: ['There. Maybe now I can finally nap.', 'Hmph. A win is a win.'],
      loss: ['Do not look so pleased. I will be ready next time.', 'Fine. You earned that one.'],
      draw: ['A draw. At least nobody knocked the pieces over.', 'Hmph. I suppose that is fair.'],
      rewind: ['Back again? Hmph. Fine.', 'Rewind. I was not finished complaining about that.', 'We are back here? Make up your mind.'],
    },
  },
  riffraff: {
    name: 'Riffraff', elo: 1150, depth: 2, variety: 4, difficulty: 'INTERMEDIATE', style: 'tactical', catBot: true,
    trait: 'The cheeky trickster',
    portrait: './assets/cat-opponents/riffraff.png', idleGif: './assets/cat-opponents/riffraff-idle.gif', color: '#a78ad4',
    description: 'A theatrical troublemaker who loves forks, sneaky checks, and making perfectly respectable positions feel suspicious.',
    lines: {
      thinking: ['I wonder what you are not watching.', 'A little mischief may be in order.', 'Look over there! Just kidding.', 'Every good trick needs a dramatic pause.'],
      move: ['Ta-da! Did you expect that?', 'A little trick for a little friend.', 'The best plans have a tiny bit of chaos.', 'Another scene, another surprise.'],
      capture: ['Yoink. That looked unguarded.', 'I shall be keeping this.', 'A delightful little theft.', 'It practically jumped into my paws.'],
      playerCaptured: ['You caught me! For now.', 'A clever swipe. I respect the hustle.', 'Well played. I will be less generous.'],
      playerCheck: ['A dramatic plot twist!', 'Oho, the tables have turned.', 'I do enjoy a challenge.'],
      check: ['Surprise! Check!', 'You may want to look at your king.', 'A fork in the road. And a check.'],
      mate: ['Curtain call! What a performance.', 'The final act! I could not have written a better ending.'],
      hello: ['Ladies, gentlecats, and suspicious pawns—let the show begin!', 'Oh, excellent. A new audience. Try to keep up.'],
      win: ['And the curtain falls! Try the fish special on your way out.', 'A flawless performance. Mostly.'],
      loss: ['A plot twist! I demand a sequel.', 'You got me this time. The rematch will have a better script.'],
      draw: ['A cliffhanger! The audience will have to imagine the ending.', 'Neither hero falls. How unconventional.'],
      rewind: ['Rewind! A plot twist in reverse.', 'Back to the last scene. Shall we try a new script?', 'Encore of the previous position!'],
    },
  },
  bramble: {
    name: 'Bramble', elo: 1450, depth: 3, thinkMs: 750, variety: 3, difficulty: 'ADVANCED', style: 'defensive', catBot: true,
    trait: 'The forest guardian',
    portrait: './assets/cat-opponents/bramble.png', idleGif: './assets/cat-opponents/bramble-idle.gif', color: '#86a879',
    description: 'A steady Maine Coon guardian who protects the king, values sturdy squares, and waits for opponents to overreach.',
    lines: {
      thinking: ['Let the position settle.', 'My king stays under my protection.', 'There is no need to rush.', 'Slow steps keep the roots strong.'],
      move: ['The path is secure.', 'A solid step forward.', 'I will keep the important squares covered.', 'The forest does not hurry, and neither do I.'],
      capture: ['A threat removed.', 'That piece was too close to my territory.', 'The forest is a little quieter now.', 'That piece strayed too far from safety.'],
      playerCaptured: ['A branch can bend without breaking.', 'I will reinforce the position.', 'You have my attention now.'],
      playerCheck: ['My guard was tested. Not broken.', 'The king is safe. Let us continue.'],
      check: ['Your king has wandered too far.', 'Check. The safe path is closing.'],
      mate: ['The forest holds. Game over.', 'The roots held firm. A good result.'],
      hello: ['Welcome, friend. Take a breath; there is no need to hurry.', 'The board is ready. I will keep watch over my king.'],
      win: ['The grove stands. You gave it a worthy test.', 'A good game, friend. I will remember it.'],
      loss: ['You found a way through. I respect your patience.', 'The grove will grow back. Well played.'],
      draw: ['A peaceful ending. The grove rests for now.', 'A fair balance. Let us leave the board as we found it.'],
      rewind: ['Back to the roots, then.', 'A rewind. We can walk this path again.', 'The board returns to an earlier step. Take your time.'],
    },
  },
  regal: {
    name: 'Duchess Mallow', elo: 1750, depth: 3, thinkMs: 950, variety: 2, difficulty: 'EXPERT', style: 'positional', catBot: true,
    trait: 'The composed strategist',
    portrait: './assets/cat-opponents/regal.png', idleGif: './assets/cat-opponents/regal-idle.gif', color: '#d8c28d',
    description: 'A poised Persian who prefers elegant development, long-term pressure, and moves that leave no loose ends.',
    lines: {
      thinking: ['A moment. I prefer a considered answer.', 'The position calls for a little refinement.', 'Let us avoid anything inelegant.', 'One should never hurry a good plan.'],
      move: ['A graceful improvement.', 'The board is coming together rather nicely.', 'Order has been restored.', 'A neat move, placed with care.'],
      capture: ['A necessary exchange, executed neatly.', 'I will take that. Thank you.', 'A small adjustment to the material balance.', 'A piece left unguarded is a piece invited to leave.'],
      playerCaptured: ['Unexpected, but hardly disastrous.', 'I shall adjust my plans.', 'A blemish, not a catastrophe.'],
      playerCheck: ['A bold interruption. I shall respond.', 'You have made your point. Now my turn.'],
      check: ['Your king is rather exposed.', 'Check, delivered with impeccable timing.'],
      mate: ['A most satisfactory conclusion.'],
      hello: ['How delightful. I trust we shall have a well-mannered match.', 'You may begin. I have arranged the pieces to my liking.'],
      win: ['An agreeable result. The board has been most cooperative.', 'A victory achieved with excellent manners.'],
      loss: ['A gracious defeat. You have my sincere compliments.', 'I shall return with a more refined plan.'],
      draw: ['A perfectly balanced conclusion. How satisfying.', 'A draw can be every bit as elegant as a win.'],
      rewind: ['Back to the previous arrangement. How tidy.', 'A rewind. One should never be afraid to reconsider.', 'We return to this position. Very well.'],
    },
  },
  nocturne: {
    name: 'Nocturne', elo: 2200, depth: 5, thinkMs: 1400, variety: 1, difficulty: 'MASTER', style: 'tactical', catBot: true,
    trait: 'The midnight tactician',
    portrait: './assets/cat-opponents/nocturne.png', idleGif: './assets/cat-opponents/nocturne-idle.gif', color: '#7c9bd6',
    description: 'A silent night hunter who calculates forcing lines, notices loose pieces, and rarely gives a second chance.',
    lines: {
      thinking: ['…', 'I have already looked three moves ahead.', 'The quiet move is often the sharpest.', '…Quiet. I am counting.'],
      move: ['The line was there all along.', 'No wasted motion.', 'You left a door open.', 'Expected.'],
      capture: ['Taken.', 'That piece was never safe.', 'A clean tactical point.', 'The square was already mine.'],
      playerCaptured: ['Noted.', 'I will account for that.', 'A useful detail.'],
      playerCheck: ['You found one line. I have another.', 'An interruption. Nothing more.'],
      check: ['Check.', 'Your king has run out of shadows.', 'The position has narrowed.'],
      mate: ['The final line was unavoidable.'],
      hello: ['You came back.', 'The board is quiet. Let us begin.'],
      win: ['The position ended exactly where the calculation led.', 'It is over. Rest.'],
      loss: ['You found the line. I will remember it.', '…Well played.'],
      draw: ['No conclusion. Only a pause.', 'A draw. The night continues.'],
      rewind: ['Back.', 'We return. I will look again.', 'Rewind. The line is not finished.'],
    },
  },
  // Original mystery cat: a deceptively sweet, full-strength opponent with a distinct design and voice.
  morrow: {
    name: 'Morrow', elo: 1, depth: 20, thinkMs: 5000, variety: 1, difficulty: 'MYSTERY',
    style: 'tactical', catBot: true, unrestricted: true, mysteryRating: true,
    trait: 'The sweet-faced enigma',
    portrait: './assets/cat-opponents/morrow.png', idleGif: './assets/cat-opponents/morrow-idle.gif', color: '#61b9ad',
    description: 'A soft-spoken calico who claims to be a beginner. She is unfailingly polite, strangely calm under pressure, and far more dangerous than her displayed rating suggests.',
    lines: {
      thinking: ['I am still learning. I think.', 'Please, take your time. I already have.', 'Oh, that is an interesting square. I have been looking at it for a while.', 'Let me look at this a little longer. I like to be sure.'],
      move: ['Just a little move. Nothing dramatic.', 'I was hoping you would choose that.', 'There. The board is beginning to tell us a story.', 'A quiet little move. Nothing to worry about.'],
      capture: ['Oh dear. That piece was standing all alone.', 'May I keep this? Thank you.', 'A tiny souvenir. How lovely.', 'Oh, how nice. It was just sitting there.'],
      playerCaptured: ['Very good. You found that one.', 'Oh! I rather liked that piece.', 'You are making this interesting.'],
      playerCheck: ['What a lovely surprise. Let me see...', 'You found a check. How exciting.', 'I should not have left that door open.'],
      check: ['Would you look at that? Check.', 'Your king seems a little lost.', 'Just one small question for your king.'],
      mate: ['It was a lovely game. I hope you enjoyed it as much as I did.', 'Oh, we reached the end already. How time flies.', 'And that is the end. I do hope it was not too quick.'],
      hello: ['Oh, hello. I hope we have a lovely game. I do enjoy chess.', 'You look friendly. I promise to be gentle… if the position allows it.'],
      win: ['I am sorry. I did try to make it a gentle game.', 'You played beautifully. I simply had a little more time to think.', 'Oh, I won? How unexpected. And yet, how nice.'],
      loss: ['Oh! You found the ending. Well played. I shall remember this board.', 'A lovely victory. Would you care for another game?', 'You were wonderful. I hope I made you think a little.'],
      draw: ['A draw. How considerate of the board to leave us both here.', 'Neither of us gets the last word. For now.', 'We shall have to settle this another time. I look forward to it.'],
      rewind: ['Back we go. I do not mind; I like this part.', 'A rewind? How fun. I get to see your idea twice.', 'The board returns to where it was. Take your time.'],
    },
  },
};
const advancedBotNames = [
  'Aster', 'Bramble', 'Cinder', 'Dahlia', 'Echo', 'Fable', 'Gale', 'Harbor', 'Indigo', 'Jasper',
  'Kestrel', 'Lumen', 'Marble', 'Nimbus', 'Onyx', 'Peregrine', 'Quill', 'Riven', 'Sable', 'Thistle',
  'Umber', 'Vesper', 'Warden', 'Xanthe', 'Yarrow', 'Zephyr', 'Axiom', 'Borealis', 'Cipher', 'Drift',
  'Everest', 'Frost', 'Gambit', 'Helix', 'Isotope', 'Javelin', 'Keystone', 'Labyrinth', 'Monarch', 'Nightfall',
  'Obsidian', 'Parallax', 'Quasar', 'Rookery', 'Solstice', 'Tempest', 'Umbra', 'Vanguard', 'Wildcard', 'Zenith',
];
const advancedStyles = ['positional', 'tactical', 'attacking', 'defensive'];
advancedBotNames.forEach((name, index) => {
  const elo = Math.round(2700 + (index * 500) / (advancedBotNames.length - 1));
  const difficulty = elo >= 3100 ? 'MYTHIC' : elo >= 2900 ? 'LEGEND' : 'GRANDMASTER';
  const style = advancedStyles[index % advancedStyles.length];
  const id = `challenge-${index + 1}`;
  bots[id] = {
    name,
    elo,
    depth: Math.min(7, 5 + Math.floor(index / 15)),
    thinkMs: Math.min(3200, 1400 + index * 36),
    variety: index > 35 ? 1 : index > 18 ? 2 : 3,
    difficulty,
    style,
    description: `${difficulty[0]}${difficulty.slice(1).toLowerCase()} challenge profile with a ${style} style.`,
  };
});
for (const [id, bot] of Object.entries(bots)) {
  if ([...difficultySelect.options].some((option) => option.value === id)) continue;
  const option = document.createElement('option');
  option.value = id;
  option.textContent = `${bot.name} · ${bot.difficulty}`;
  difficultySelect.append(option);
}
const catPersonalityProfiles = {
  taffy: { temperament: 'Bouncy, affectionate, impulsive, and easily distracted.', likes: 'Loose pawns, shiny captures, bells, and being praised.', habits: 'Pounces on tempting moves before checking every corner.', voice: 'Excitable, playful, lots of exclamation marks.' },
  pebble: { temperament: 'Curious, optimistic, experimental, and open-minded.', likes: 'Unexplored squares, knight adventures, and new ideas.', habits: 'Tests unusual routes and treats setbacks as discoveries.', voice: 'Asks questions and narrates little discoveries.' },
  inkwell: { temperament: 'Studious, patient, observant, and quietly competitive.', likes: 'Neat development, endgames, books, and well-made plans.', habits: 'Pauses to assess the whole position and prefers tidy exchanges.', voice: 'Measured, precise, bookish, and understated.' },
  grumble: { temperament: 'Cranky, stubborn, territorial, but secretly soft-hearted.', likes: 'Safe kings, solid pawn chains, quiet rooms, and uninterrupted naps.', habits: 'Defends stubbornly and complains whenever the position gets messy.', voice: 'Dry, gruff, sarcastic, and economical.' },
  riffraff: { temperament: 'Mischievous, theatrical, playful, and opportunistic.', likes: 'Forks, traps, surprise checks, and dramatic entrances.', habits: 'Looks for tactical tricks and loves a little harmless chaos.', voice: 'Cheeky, teasing, full of dramatic asides.' },
  bramble: { temperament: 'Protective, grounded, patient, and dependable.', likes: 'Safe kings, sturdy squares, forest walks, and loyal friends.', habits: 'Builds a firm position and waits for overextension.', voice: 'Warm, steady, encouraging, and thoughtful.' },
  regal: { temperament: 'Poised, discerning, confident, and exacting.', likes: 'Elegant plans, polished openings, symmetry, and good manners.', habits: 'Improves pieces patiently and dislikes unnecessary disorder.', voice: 'Formal, graceful, lightly imperious.' },
  nocturne: { temperament: 'Reserved, intensely observant, and relentlessly focused.', likes: 'Quiet positions, forcing lines, precision, and the night sky.', habits: 'Studies tactical details and rarely spends words without purpose.', voice: 'Minimal, cool, calm, occasionally eerie.' },
  morrow: { temperament: 'Gentle, mannerly, curious, and unnervingly self-assured beneath a sweet exterior.', likes: 'Long games, clever opponents, moonlit windows, and being underestimated.', habits: 'Keeps an innocent expression while calculating deeply; never boasts first.', voice: 'Soft, polite, whimsical, with occasional unsettling hints.' },
};
for (const [id, profile] of Object.entries(catPersonalityProfiles)) {
  if (bots[id]) bots[id].personality = profile;
}
const practiceBotOptions = [
  { id: 'pip', label: 'Gentle · Pip' },
  { id: 'juniper', label: 'Easy · Juniper' },
  { id: 'scout', label: 'Casual · Scout' },
  { id: 'sage', label: 'Intermediate · Sage' },
  { id: 'rook', label: 'Advanced · Rook' },
  { id: 'vale', label: 'Expert · Vale' },
  { id: 'quartz', label: 'Elite · Quartz' },
  { id: 'max', label: 'Maximum · MAX ENGINE' },
  { id: 'taffy', label: 'Cat · Taffy' },
  { id: 'pebble', label: 'Cat · Pebble' },
  { id: 'inkwell', label: 'Cat · Inkwell' },
  { id: 'grumble', label: 'Cat · Grumble' },
  { id: 'riffraff', label: 'Cat · Riffraff' },
  { id: 'bramble', label: 'Cat · Bramble' },
  { id: 'regal', label: 'Cat · Duchess Mallow' },
  { id: 'nocturne', label: 'Cat · Nocturne' },
  { id: 'morrow', label: 'Mystery cat · Morrow' },
];
const practiceBotSelect = document.querySelector('#practice-bot');
for (const option of practiceBotOptions) {
  const element = document.createElement('option');
  element.value = option.id;
  element.textContent = option.label;
  practiceBotSelect.append(element);
}
const stockfishSkillByDifficulty = {
  BEGINNER: 0,
  CASUAL: 3,
  INTERMEDIATE: 6,
  ADVANCED: 10,
  EXPERT: 15,
  MASTER: 20,
  ELITE: 20,
  GRANDMASTER: 20,
  LEGEND: 20,
  MYTHIC: 20,
};
function stockfishSkillLevel(bot) {
  return stockfishSkillByDifficulty[bot.difficulty] ?? 10;
}
function botStrengthLabel(bot) {
  if (bot.mysteryRating) return 'Displayed rating 1 · full engine strength';
  if (bot.unrestricted) return 'Full engine strength · varies by device/search time';
  const style = String(bot.style || 'casual');
  return `${style[0].toUpperCase()}${style.slice(1)} style`;
}

const catConversationReplies = {
  taffy: {
    greeting: ['Hiii! Are we playing? I brought my lucky paw!', 'Oh, a new game! I promise to try to sit still.'],
    compliment: ['You noticed! I am going to do a tiny victory wiggle.', 'Aww, thank you! Your move was pretty clever too.'],
    challenge: ['Me? Nervous? Never! My tail is only doing that by itself.', 'Okay! But I might pounce before I think.'],
    rematch: ['Again? Again! I will bring even more paw power.', 'YES. One more game. Maybe two.'],
    question: ['I am not sure yet. Let us find out together!', 'Good question. I will investigate with my whiskers.'],
    affection: ['Purrrrr. You are very nice.', 'I accept compliments and also snacks.'],
    win: ['I WON! I WON! Did you see that?!', 'A tiny kitten-sized victory!'],
    loss: ['That was fun anyway. Can we play again?', 'I will get better. And maybe chase fewer imaginary bugs.'],
    draw: ['A tie! I call that a very good adventure.', 'We both get to keep our crowns.'],
    other: ['Mrrp? I was watching that little knight.', 'I heard you. I was just distracted by a tiny imaginary bug.'],
  },
  pebble: {
    greeting: ['Hello! I have never seen this exact position before. Have you?', 'Ready to explore? I made a map, but it has pawprints all over it.'],
    compliment: ['Thank you! I am writing that down in my expedition journal.', 'That was a fascinating move from you.'],
    challenge: ['A challenge is just an undiscovered path.', 'Let us see where this adventure goes.'],
    rematch: ['Absolutely. I want to test a different route next time.', 'One more expedition? I am in.'],
    question: ['I have a theory, but I would rather test it on the board.', 'Let us investigate that together.'],
    affection: ['That is kind of you. Consider yourself an honorary explorer.', 'Aww. I found a new favorite person.'],
    win: ['The expedition reached its destination!', 'We found the path. What a journey!'],
    loss: ['A new discovery: there is more to learn. Well played.', 'I would like to explore this position again sometime.'],
    draw: ['An even result. A map with two destinations!', 'We discovered a draw together.'],
    other: ['I am listening! I was only looking at that interesting square.', 'Every move teaches us something.'],
  },
  inkwell: {
    greeting: ['Good day. I have set aside a fresh page for our game.', 'Welcome. Shall we begin with a little order?'],
    compliment: ['A thoughtful move deserves acknowledgment. Well played.', 'Thank you. I shall add that to the margin.'],
    challenge: ['A useful challenge. Let us keep our analysis honest.', 'Confidence is welcome. Calculation is better.'],
    rematch: ['Certainly. I would like to examine that opening again.', 'Another game sounds like a worthwhile study.'],
    question: ['The answer depends on the position. Shall we examine it?', 'Let us separate the idea from the execution.'],
    affection: ['How kind. I shall pretend not to be flattered.', 'Ahem. Thank you. Back to the board.'],
    win: ['The analysis is complete. A successful conclusion.', 'A well-constructed game. I am pleased with the result.'],
    loss: ['Your preparation was sound. I shall study this game.', 'A useful lesson. You have my respect.'],
    draw: ['A balanced result. Neither side could improve further.', 'A fitting conclusion to a well-fought study.'],
    other: ['I am following. Please continue.', 'An interesting observation. I will consider it.'],
  },
  grumble: {
    greeting: ['You again? Fine. Sit down. Do not touch the pieces.', 'All right. One game. And no knocking things off the table.'],
    compliment: ['Hmph. It was a decent move.', 'Do not expect me to smile. But yes, well played.'],
    challenge: ['Big talk. Make your move.', 'I have heard worse threats from a squeaky toy.'],
    rematch: ['Again? I suppose my nap can wait.', 'Fine. But this time, try not to be annoying.'],
    question: ['What do you think? Look at the board.', 'I am not doing your thinking for you. Hmph.'],
    affection: ['Do not get sentimental. ...You may scratch behind my ear.', 'I did not purr. You imagined that.'],
    win: ['There. Maybe now I can finally nap.', 'Hmph. A win is a win.'],
    loss: ['Do not look so pleased. I will be ready next time.', 'Fine. You earned that one.'],
    draw: ['A draw. At least nobody knocked the pieces over.', 'Hmph. I suppose that is fair.'],
    other: ['Hmph.', 'Could you keep it down? I am defending over here.'],
  },
  riffraff: {
    greeting: ['Ladies, gentlecats, and suspicious pawns—let the show begin!', 'Oh, excellent. A new audience. Try to keep up.'],
    compliment: ['A compliment! I shall frame it beside my favorite fork.', 'You have taste. Questionable timing, but taste.'],
    challenge: ['Oho! The plot thickens.', 'I do love a confident opening line. Let us see the moves.'],
    rematch: ['Encore! The audience demands another performance.', 'Back for another trick? Wonderful.'],
    question: ['Would I reveal the trick? And spoil the fun?', 'A magician never explains the whole trap.'],
    affection: ['Careful, I might start charging for autographs.', 'You are my favorite co-conspirator. For now.'],
    win: ['And the curtain falls! Try the fish special on your way out.', 'A flawless performance. Mostly.'],
    loss: ['A plot twist! I demand a sequel.', 'You got me this time. The rematch will have a better script.'],
    draw: ['A cliffhanger! The audience will have to imagine the ending.', 'Neither hero falls. How unconventional.'],
    other: ['I heard that. I also heard a pawn begging to be forked.', 'Keep talking. It makes the dramatic pause better.'],
  },
  bramble: {
    greeting: ['Welcome, friend. Take a breath; there is no need to hurry.', 'The board is ready. I will keep watch over my king.'],
    compliment: ['Thank you. A good game is built together.', 'You found a strong path. Respect to you.'],
    challenge: ['Stand firm, then. We shall see whose roots hold.', 'A challenge is welcome. Keep your king safe.'],
    rematch: ['Of course. The forest has room for another game.', 'Rest a moment, then we can begin again.'],
    question: ['Look for the square that keeps the position connected.', 'Patience often shows the safest path.'],
    affection: ['You have a kind heart. The forest welcomes you.', 'A gentle word is never wasted.'],
    win: ['The grove stands. You gave it a worthy test.', 'A good game, friend. I will remember it.'],
    loss: ['You found a way through. I respect your patience.', 'The grove will grow back. Well played.'],
    draw: ['A peaceful ending. The grove rests for now.', 'A fair balance. Let us leave the board as we found it.'],
    other: ['I am here. Let the position speak.', 'We can take this one move at a time.'],
  },
  regal: {
    greeting: ['How delightful. I trust we shall have a well-mannered match.', 'You may begin. I have arranged the pieces to my liking.'],
    compliment: ['An elegant observation. You have my appreciation.', 'Quite. I do admire a carefully chosen move.'],
    challenge: ['Confidence becomes you. Precision will become you more.', 'Very well. Let us make this interesting.'],
    rematch: ['I would be pleased to grant you another audience.', 'Certainly. One should always allow for a second performance.'],
    question: ['Consider which piece is least content where it stands.', 'The answer is usually found in the balance of the position.'],
    affection: ['How charming. You may stay for tea after the match.', 'I shall accept that compliment graciously.'],
    win: ['An agreeable result. The board has been most cooperative.', 'A victory achieved with excellent manners.'],
    loss: ['A gracious defeat. You have my sincere compliments.', 'I shall return with a more refined plan.'],
    draw: ['A perfectly balanced conclusion. How satisfying.', 'A draw can be every bit as elegant as a win.'],
    other: ['A fascinating remark. Do continue.', 'Let us not lose our composure.'],
  },
  nocturne: {
    greeting: ['You came back.', 'The board is quiet. Let us begin.'],
    compliment: ['Accurate.', 'You saw it. Good.'],
    challenge: ['Then calculate carefully.', 'We will see.'],
    rematch: ['Again, then.', 'The night is not over.'],
    question: ['Look deeper.', 'The answer is on the board.'],
    affection: ['…I heard that.', 'You are distracting. Continue.'],
    win: ['The position ended exactly where the calculation led.', 'It is over. Rest.'],
    loss: ['You found the line. I will remember it.', '…Well played.'],
    draw: ['No conclusion. Only a pause.', 'A draw. The night continues.'],
    other: ['I am listening.', '…Proceed.'],
  },
  morrow: {
    greeting: ['Oh, hello. I hope we have a lovely game. I do enjoy chess.', 'You look friendly. I promise to be gentle… if the position allows it.'],
    compliment: ['That was very clever. I like it when someone makes me think.', 'Thank you. I have been practicing being modest.'],
    challenge: ['Oh, I would never underestimate you. I only hope you do not underestimate me.', 'How exciting. Shall we let the board decide?'],
    rematch: ['Of course. I was just getting comfortable.', 'Another game? I would like that very much.'],
    question: ['I could tell you. But then you might stop looking for yourself.', 'That is a lovely question. What does the position suggest?'],
    affection: ['You are sweet. I shall try to remember that when your king is in trouble.', 'A little kindness before the game gets serious. How nice.'],
    other: ['Mhm. Please, go on. I am all ears.', 'I am only a small cat. I notice very little. Usually.'],
  },
};
for (const [id, replies] of Object.entries(catConversationReplies)) {
  if (bots[id]) bots[id].chatReplies = replies;
}
const catLineBags = new WeakMap();
const catLastSpoken = new WeakMap();
function catSpeechAllowed(bot) {
  return Boolean(bot?.catBot) && !onlineMode && !onlineSpectating && !analysisMode && !puzzleMode
    && reviewPly === null && reviewShot === null && reviewGame === null;
}
function pickCatLineFor(bot, kind, fallback = '…') {
  const raw = bot?.lines?.[kind];
  const values = Array.isArray(raw) && raw.length
    ? raw
    : (Array.isArray(bot?.lines?.move) && bot.lines.move.length ? bot.lines.move : [fallback]);
  let byKind = catLineBags.get(bot);
  if (!byKind) {
    byKind = new Map();
    catLineBags.set(bot, byKind);
  }
  let bag = byKind.get(kind);
  if (!bag || !bag.length) {
    bag = values.map((_, index) => index);
    for (let i = bag.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
    const last = catLastSpoken.get(bot);
    if (bag.length > 1 && last != null && values[bag[0]] === last) {
      [bag[0], bag[bag.length - 1]] = [bag[bag.length - 1], bag[0]];
    }
    byKind.set(kind, bag);
  }
  let index = bag.pop();
  let line = values[index] ?? values[0] ?? fallback;
  if (values.length > 1 && line === catLastSpoken.get(bot)) {
    if (bag.length) {
      index = bag.pop();
      line = values[index] ?? line;
    } else {
      line = values[(values.indexOf(line) + 1) % values.length];
      byKind.set(kind, []);
    }
  }
  catLastSpoken.set(bot, line);
  return line;
}
function setCatReaction(bot, message, mood = 'move') {
  const panel = document.querySelector('#cat-bot-dialogue');
  const text = document.querySelector('#cat-bot-dialogue-text');
  const image = document.querySelector('#cat-bot-reaction-image');
  if (!panel || !text) return;
  text.textContent = message;
  panel.dataset.mood = mood;
  panel.hidden = !catSpeechAllowed(bot);
  if (image && bot?.idleGif && image.getAttribute('src') !== bot.idleGif) image.src = bot.idleGif;
}
function updateCatBubbleVisibility() {
  const panel = document.querySelector('#cat-bot-dialogue');
  const text = document.querySelector('#cat-bot-dialogue-text');
  if (!panel) return;
  const bot = bots[difficultySelect.value];
  panel.hidden = !catSpeechAllowed(bot) || !text?.textContent;
}
function beginCatSpeech(bot) {
  if (!catSpeechAllowed(bot)) {
    updateCatBubbleVisibility();
    return;
  }
  const greeting = pickCatLineFor(bot, 'hello', 'Ready when you are.');
  setCatReaction(bot, greeting, 'hello');
}
function showCatBotDialogue(bot, move, phase = 'after') {
  const panel = document.querySelector('#cat-bot-dialogue');
  const text = document.querySelector('#cat-bot-dialogue-text');
  if (!panel || !text) return;
  if (!catSpeechAllowed(bot)) {
    panel.hidden = true;
    return;
  }
  let kind = 'move';
  if (phase === 'rewind') {
    kind = 'rewind';
  } else if (phase.startsWith('result:')) {
    kind = phase.slice('result:'.length);
  } else if (phase === 'thinking') {
    kind = move?.captured ? 'playerCaptured'
      : move && /[+#]/.test(move.san || '') ? 'playerCheck'
        : 'thinking';
  } else if (isCheckmate()) {
    kind = 'mate';
  } else if (isCheck()) {
    kind = 'check';
  } else if (move?.captured) {
    kind = 'capture';
  }
  const message = pickCatLineFor(bot, kind);
  setCatReaction(bot, message, kind);
}
function speakCatRewind() {
  const bot = bots[difficultySelect.value];
  if (!catSpeechAllowed(bot)) {
    updateCatBubbleVisibility();
    return;
  }
  showCatBotDialogue(bot, null, 'rewind');
}

function appendCatChatEntry(speaker, message, kind = 'bot') {
  const log = document.querySelector('#cat-chat-log');
  if (!log || !message) return;
  const entry = document.createElement('div');
  entry.className = `cat-chat-message ${kind}`;
  const name = document.createElement('strong');
  name.textContent = speaker;
  const body = document.createElement('p');
  body.textContent = message;
  entry.append(name, body);
  log.append(entry);
  while (log.children.length > 32) log.firstElementChild.remove();
  log.scrollTop = log.scrollHeight;
}
function pickChatLine(lines, fallback = '…') {
  const values = Array.isArray(lines) && lines.length ? lines : [fallback];
  return values[Math.floor(Math.random() * values.length)];
}
function beginCatChatSession(bot) {
  const chat = document.querySelector('#cat-chat-panel');
  const log = document.querySelector('#cat-chat-log');
  const title = document.querySelector('#cat-chat-title');
  if (!chat || !log) return;
  chat.hidden = !bot?.catBot;
  if (!bot?.catBot) return;
  log.replaceChildren();
  if (title) title.textContent = `Talk to ${bot.name}`;
  const greeting = pickChatLine(bot.chatReplies?.greeting || bot.lines?.hello, 'Ready when you are.');
  appendCatChatEntry(bot.name, greeting);
}
function classifyCatMessage(message) {
  const value = String(message || '').toLowerCase();
  if (/(rematch|again|another game|play again)/.test(value)) return 'rematch';
  if (/(nice|good|great|well played|clever|brilliant|smart|good move)/.test(value)) return 'compliment';
  if (/(win|beat|defeat|challenge|strong|easy|hard|scared|lose)/.test(value)) return 'challenge';
  if (/(cute|adorable|pet|love|pretty|fluffy|beautiful)/.test(value)) return 'affection';
  if (/(why|how|what|who|plan|strategy|think|idea)/.test(value)) return 'question';
  if (/^(hi|hello|hey|meow|yo|sup)/.test(value.trim())) return 'greeting';
  return 'other';
}
function sendCatChatMessage(message) {
  const bot = bots[difficultySelect.value];
  const cleaned = String(message || '').trim().slice(0, 160);
  if (!bot?.catBot || !cleaned) return;
  appendCatChatEntry('You', cleaned, 'player');
  const kind = classifyCatMessage(cleaned);
  const reply = pickChatLine(bot.chatReplies?.[kind] || bot.chatReplies?.other, '…');
  appendCatChatEntry(bot.name, reply);
  setCatReaction(bot, reply, `chat-${kind}`);
}

const botOpeningMemoryStorageKey = 'openboard-bot-openings-v1';
const botOpeningMemory = (() => {
  try {
    const saved = JSON.parse(localStorage.getItem(botOpeningMemoryStorageKey) || '{}');
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  } catch (error) {
    console.error('Could not load bot opening memory:', error);
    return {};
  }
})();
function saveBotOpeningMemory() {
  try {
    localStorage.setItem(botOpeningMemoryStorageKey, JSON.stringify(botOpeningMemory));
  } catch (error) {
    console.error('Could not save bot opening memory:', error);
  }
}
function botMemoryKey(bot) {
  return String(bot?.name ?? 'engine').toLowerCase();
}
function botOpeningPositionKey(bot, fen) {
  return `${botMemoryKey(bot)}|${String(fen || '').split(' ').slice(0, 4).join(' ')}`;
}
function botOpeningCounts(bot, fen) {
  const counts = botOpeningMemory[botOpeningPositionKey(bot, fen)];
  return counts && typeof counts === 'object' ? counts : {};
}
function rememberBotOpeningMove(bot, fen, move) {
  if (!bot || !fen || !move) return;
  const uci = typeof move === 'string' ? move : `${move.from}${move.to}${move.promotion ?? ''}`;
  if (!uci) return;
  const key = botOpeningPositionKey(bot, fen);
  const counts = { ...botOpeningCounts(bot, fen) };
  counts[uci] = (counts[uci] || 0) + 1;
  botOpeningMemory[key] = counts;
  const keys = Object.keys(botOpeningMemory);
  if (keys.length > 600) {
    for (const oldKey of keys.slice(0, keys.length - 600)) delete botOpeningMemory[oldKey];
  }
  saveBotOpeningMemory();
}
function botOpeningWeight(count) {
  const value = Number(count) || 0;
  return 1 / (1 + value * value);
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
function botSearchMargin(bot, opening) {
  const elo = Number(bot?.elo) || 1200;
  const variety = Math.max(1, Number(bot?.variety) || 1);
  const base = opening
    ? (elo >= 2400 ? 18 : elo >= 2000 ? 26 : elo >= 1400 ? 36 : elo >= 800 ? 55 : 90)
    : (elo >= 2400 ? 6 : elo >= 2000 ? 9 : elo >= 1400 ? 14 : elo >= 800 ? 22 : 40);
  return base + Math.max(0, variety - 1) * (opening ? 3 : 1);
}
function botIsHighElo(bot) {
  return bot?.unrestricted === true || (Number(bot?.elo) || 0) >= 2000;
}
for (const level of ['GRANDMASTER', 'LEGEND', 'MYTHIC', 'UNRESTRICTED', 'MYSTERY']) {
  const option = document.createElement('option');
  option.value = level;
  option.textContent = level[0] + level.slice(1).toLowerCase();
  document.querySelector('#bot-category').append(option);
}
const pieceValues = { p: 100, n: 320, b: 335, r: 500, q: 900, k: 0 };
const botAvatarColors = ['#d3a771', '#9dbea4', '#91a5d5', '#81ad91', '#d2bd75', '#d68168', '#829a7b', '#a88dcc', '#789b91', '#d08e6c', '#9d86b5', '#dbb474', '#7dabc1'];

let selectedSquare = null;
let legalTargets = [];
let premoveQueue = [];
let premoveShot = null;
let applyingPremove = false;
let drawnArrows = [];
let boardArrowDrag = null;
let arrowBoardFen = '';
let reviewPly = null;
let reviewShot = null;
let reviewGame = null;
let reviewLastMove = null;
let reviewExitAt = 0;
let suggestedMove = null;
let moveInsights = [];
let flipped = false;
let aiThinking = false;
let botTurnStartFen = '';
let gameToken = 0;
let activeWorker = null;
let activeWorkerWatchdog = null;
let suggestionWorker = null;
let suggestionRequestId = 0;
let suggestionPending = false;
let playerColor = 'w';
let gameResult = false;
let analysisMode = false;
let puzzleMode = false;
let practiceMode = false;
let practiceGame = false;
let practiceLastHumanMove = null;
let practiceLastBotMove = null;
let practiceLastMessage = '';
let practiceObjective = 'beginner';
let practiceCoachAuto = true;
let practiceCoachFrequency = 'every';
let practiceHintsEnabled = true;
let practiceHintStep = 0;
let practiceHintMove = null;
let activePracticeOpening = null;
let practiceOpeningOnBook = false;
let pendingPracticeOpening = null;
let academyPlaybackTimer = null;
let puzzleSolved = 0;
let puzzleCurrentIndex = -1;
let tutorialLessonIndex = 0;
let tutorialProgress = 0;
let tutorialDemoGame = null;
let tutorialDemoHighlights = [];
let tutorialDemoLegalTargets = [];
let tutorialDemoCaptureTargets = [];
let tutorialDemoStartFen = '';
let tutorialDemoMoves = [];
let tutorialDemoMoveNotes = [];
let tutorialDemoMoveHighlights = [];
let tutorialDemoFocusSquare = '';
let tutorialDemoFocusColor = '';
let tutorialDemoStepIndex = 0;
let tutorialPlaybackTimer = null;
const learningContent = window.openboardLearningContent;
const academyContent = window.openboardAcademyContent;
const puzzlePositions = learningContent.puzzles;
const academyDialog = document.querySelector('#academy-dialog');
let academyPath = 'fundamentals';
let academySelection = '';
let academyStudyIndex = 0;
let academyStudyGame = null;
let academyVariationIndex = -1;
let academyStudyTestMode = false;
let academyStudyTestColor = 'w';
let academyStudySelectedSquare = '';
let academyStudyHintStep = 0;
let academyStudyNoteOverride = '';
let academyProgress = new Set();
let academyPuzzleGame = null;
let academyPuzzleData = null;
let academyPuzzleSelected = '';
let academyPuzzleHintStep = 0;
let academyPuzzleMode = 'mate';
let academyPuzzleInitialFen = '';
let academyPuzzleMoveCount = 0;
let academyPerformance = {};
let clock = { w: 0, b: 0 };
let clockInterval = null;
let lastClockTick = Date.now();
let clockWarningPlayed = { w: false, b: false };
let redoMoves = [];
let audioSettings = JSON.parse(JSON.stringify(defaultAudioSettings));
let hiddenPanels = { opponentCard: false, moveList: false, insights: false, panelFooter: false };
let boardSizePercent = 100;
let autoFitBoard = false;
let boardFitFrame = null;
let audioUnlocked = false;
let activeSound = null;
let onlineSocket = null;
let onlinePendingRequest = null;
let onlineCreatePending = false;
let onlineMode = false;
let onlineReady = false;
let onlineSpectating = false;
let onlineChatHistory = { players: [], spectators: [] };
let onlineIdentityVerified = false;
let onlineRoomCode = null;
let onlineLeaveTimeout = null;
let onlinePlayerName = '';
let onlinePlayerCountryCode = null;
let socialOverview = {
  friends: [],
  incomingRequests: [],
  outgoingRequests: [],
  challengeNotifications: [],
  blockedUsers: [],
  blockedBy: [],
};
let activeSocialPanel = '';
let activeSocialTab = 'friends';
let communityMembersRequestId = 0;
let activeSocialConversation = null;
let activeHistoryType = 'offline';
let historyReplayGame = null;
let historyReplayInitialFen = '';
let historyReplayMoves = [];
let historyReplayPositionSnapshots = [];
let historyReplayVariant = null;
let historyReplayIndex = 0;
let historyReplayTimer = null;
let historyReplayFlipped = false;
let profileChallengeUsername = '';
let joiningGameChallengeId = '';
let currentViewedProfile = null;
let pendingAvatarData = null;
let onlinePreviousClock = null;
let onlinePreviousColor = null;
let onlinePreviousRules = null;
let currentOnlineGameId = null;
let pendingRematchRequestId = null;
let rematchRequestPending = false;
let incomingRematchOffer = false;
let rematchRequestTimeout = null;
let joiningGameChallengeType = '';
let resignationPending = false;
let customRulesDialogContext = 'game';
let gameModeDialogContext = 'game';
let publicRooms = [];
let publicRoomsTimer = null;
const configuredOnlineServerUrl = document.querySelector('meta[name="openboard-server-url"]')?.content.trim() || '';
const onlineServerUrl = configuredOnlineServerUrl
  || (['localhost', '127.0.0.1', '::1'].includes(location.hostname)
    ? `ws://${location.hostname || 'localhost'}:3001/ws`
    : '');
const supabaseUrl = document.querySelector('meta[name="openboard-supabase-url"]')?.content.trim().replace(/\/+$/, '') || '';
const supabaseAnonKey = document.querySelector('meta[name="openboard-supabase-anon-key"]')?.content.trim() || '';
const authSessionStorageKey = 'openboard-auth-session';
const onlineRoomStorageKey = 'openboard-last-online-room';
const offlineRatingStorageKey = 'openboard-offline-ratings';
const offlineGameHistoryStoragePrefix = 'openboard-game-history-offline';
const playableBoardSizes = [8, 10, 12, 14, 16, 18, 20];
let authSession = null;
let authUsername = '';
let sidebarProfileRequestFor = '';
let sidebarProfileRequestId = 0;
let sidebarProfileIdentity = null;
let authMode = 'signup';
let passwordRecoveryMode = false;
let passwordRecoveryCodeMode = false;
let offlineRatingRecorded = false;
let offlineRatings = {};
try {
  const savedOfflineRatings = JSON.parse(localStorage.getItem(offlineRatingStorageKey) || '{}');
  if (savedOfflineRatings && typeof savedOfflineRatings === 'object' && !Array.isArray(savedOfflineRatings)) {
    offlineRatings = savedOfflineRatings;
  }
} catch (error) {
  console.error('Could not load offline rating estimates:', error);
}
const defaultCustomRules = {
  boardSize: 8,
  noDraws: false,
  projectiles: { enabled: false },
  pieceMovements: {
    p: { w: ['p'], b: ['p'] },
    n: { w: ['n'], b: ['n'] },
    b: { w: ['b'], b: ['b'] },
    r: { w: ['r'], b: ['r'] },
    q: { w: ['q'], b: ['q'] },
  },
  customPieces: [],
};
let customRules = JSON.parse(JSON.stringify(defaultCustomRules));
const standardStartingFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const savedPositionsStorageKey = 'openboard-saved-positions-v1';
let selectedStartingFen = '';
let selectedStartingPieceIds = {};
let currentChessType = 'custom-chess';
let lobbyStartingFen = null;
let lobbyStartingPieceIds = null;
let activeInitialFen = '';
let activeInitialPieceIds = null;
let positionEditorContext = 'game';
let positionEditorBoard = window.OpenboardPositionSetup.standardBoard();
let positionEditorBoardSize = 8;
let positionEditorPieceIds = {};
let positionEditorTurn = 'w';
let positionEditorCastling = 'KQkq';
let positionEditorEnPassant = '';
let positionEditorHalfmove = 0;
let positionEditorFullmove = 1;
let positionEditorFlipped = false;
let positionEditorTool = null;
let positionEditorSource = null;
let positionEditorUndo = [];
let positionEditorRedo = [];
let positionEditorLastValidation = null;
let editingPieceMovements = JSON.parse(JSON.stringify(defaultCustomRules.pieceMovements));
let customMovementBySquare = new Map();
let customPieceBySquare = new Map();
let infectedSquares = new Set();
let fireMode = false;
let shotLog = [];
let gameStateHistory = [];
let gamePositionSnapshots = [];
let editingCustomPieces = [];
const legalMoveCache = new Map();
let customPieceDefinitionIndex = { list: null, map: new Map() };
let customRulesKeyCache = { rules: null, key: '' };

function customPieceDefinition(id) {
  if (typeof id !== 'string' || !id) return null;
  if (customPieceDefinitionIndex.list !== customRules.customPieces) {
    const map = new Map();
    for (const definition of customRules.customPieces) {
      if (definition && typeof definition.id === 'string') map.set(definition.id, definition);
    }
    customPieceDefinitionIndex = { list: customRules.customPieces, map };
  }
  const definition = customPieceDefinitionIndex.map.get(id);
  if (definition) return definition;
  return customRules.customPieces.find((candidate) => candidate.id === id) ?? null;
}

function customRulesCacheKey() {
  if (customRulesKeyCache.rules !== customRules) {
    customRulesKeyCache = { rules: customRules, key: JSON.stringify(customRules) };
  }
  return `${customRulesKeyCache.key}|${customRules.customPieces.length}`;
}

function isGameOver() {
  return isCheckmate() || isStalemate() || isDraw();
}
function isCheck() { return variantIsInCheck(game.turn()); }
function isCheckmate() { return isCheck() && getLegalMoves().length === 0; }
function isStalemate() { return !isCheck() && getLegalMoves().length === 0; }
function isThreefoldRepetition() { return !customRules.noDraws && game.in_threefold_repetition(); }
function hasCustomMaterial() { return customMovementBySquare.size > 0 || customPieceBySquare.size > 0; }
function isInsufficientMaterial() {
  return !customRules.noDraws && !hasCustomMaterial() && game.insufficient_material();
}
function clearActiveWorkerWatchdog() {
  if (activeWorkerWatchdog === null) return;
  window.clearTimeout(activeWorkerWatchdog);
  activeWorkerWatchdog = null;
}
function cancelBotTurn() {
  // Stop the engine search now. A late result from the old search is ignored
  // because the game token changed.
  gameToken += 1;
  clearActiveWorkerWatchdog();
  if (activeWorker) {
    try {
      activeWorker.terminate();
    } catch (error) {
      console.error('Could not stop the engine worker:', error);
    }
    activeWorker = null;
  }
  aiThinking = false;
  botTurnStartFen = '';
}
function cancelSuggestionSearch() {
  suggestionRequestId += 1;
  if (suggestionWorker) {
    try {
      suggestionWorker.terminate();
    } catch (error) {
      console.error('Could not stop the suggestion worker:', error);
    }
    suggestionWorker = null;
  }
  suggestionPending = false;
  updateOnlineSuggestionAvailability();
}
function isDraw() {
  return !customRules.noDraws && (Number(game.fen().split(' ')[4]) >= 100
    || isInsufficientMaterial()
    || (game.history().length >= 8 && isThreefoldRepetition()));
}

function recordAcademyExerciseAttempt(correct) {
  const stats = academyPerformance[academySelection] ?? { attempts: 0, correct: 0 };
  stats.attempts += 1;
  if (correct) stats.correct += 1;
  academyPerformance[academySelection] = stats;
  try {
    localStorage.setItem('openboard-academy-performance-v1', JSON.stringify(academyPerformance));
  } catch (error) {
    console.error('Could not save academy exercise history:', error);
    showMessage('Exercise history not saved', 'Your browser could not save exercise results on this device.');
  }
  updateAcademyProgressDisplay();
}

function offlineRatingKey(track = '') {
  const account = authUsername ? authUsername.toLowerCase() : 'guest';
  return track === 'chaos' ? `${account}:chaos` : account;
}

function getOfflineRating(track = '') {
  const saved = offlineRatings[offlineRatingKey(track)];
  if (!saved || !Number.isInteger(saved.rating) || saved.rating < 100
    || !['games', 'wins', 'draws', 'losses'].every((field) => Number.isInteger(saved[field]) && saved[field] >= 0)) {
    return { rating: 1200, games: 0, wins: 0, draws: 0, losses: 0 };
  }
  return saved;
}

function applyOfflineRating(score, track = '') {
  const current = getOfflineRating(track);
  const opponentRating = bots[difficultySelect.value]?.elo ?? 1200;
  const expected = 1 / (1 + (10 ** ((opponentRating - current.rating) / 400)));
  const rating = Math.max(100, Math.round(current.rating + (32 * (score - expected))));
  const result = score === 1 ? 'wins' : score === 0.5 ? 'draws' : 'losses';
  const updated = {
    ...current,
    rating,
    games: current.games + 1,
    [result]: current[result] + 1,
  };
  offlineRatings[offlineRatingKey(track)] = updated;
  return updated;
}

function recordOfflineRating(score) {
  if (offlineRatingRecorded || onlineMode || onlineSpectating || analysisMode || puzzleMode || practiceGame) return;
  applyOfflineRating(score);
  if (isChessWarsRules(customRules)) applyOfflineRating(score, 'chaos');
  offlineRatingRecorded = true;
  try {
    localStorage.setItem(offlineRatingStorageKey, JSON.stringify(offlineRatings));
  } catch (error) {
    console.error('Could not save your offline rating estimate:', error);
  }
}

function offlineGameHistoryStorageKey() {
  return `${offlineGameHistoryStoragePrefix}-${offlineRatingKey()}`;
}

function encodePgnMetadata(value) {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function recordOfflineMatch(score, termination) {
  if (onlineMode || onlineSpectating || analysisMode || puzzleMode || practiceGame
    || (!game.history().length && termination !== 'resignation')) return;
  const result = score === 1 ? 'win' : score === 0 ? 'loss' : 'draw';
  const storageKey = offlineGameHistoryStorageKey();
  let matches = [];
  try {
    const savedMatches = JSON.parse(localStorage.getItem(storageKey) || '[]');
    if (Array.isArray(savedMatches)) matches = savedMatches;
    matches.unshift({
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      createdAt: new Date().toISOString(),
      opponent: difficultySelect.selectedOptions[0]?.textContent || 'Computer',
      playerColor,
      result,
      termination,
      pgn: game.pgn(),
      initialFen: activeInitialFen || standardStartingFen,
      initialPieceIds: structuredClone(activeInitialPieceIds ?? {}),
      variant: structuredClone(customRules),
      moves: game.history({ verbose: true }).map((move) => ({
        color: move.color,
        from: move.from,
        to: move.to,
        promotion: move.promotion,
        san: move.san,
      })),
      positionSnapshots: structuredClone(gamePositionSnapshots),
    });
    localStorage.setItem(storageKey, JSON.stringify(matches.slice(0, 100)));
  } catch (error) {
    console.error('Could not save your offline match history:', error);
  }
}

function captureGameState() {
  return {
    fen: game.fen(),
    movements: [...customMovementBySquare],
    pieces: [...customPieceBySquare],
    infected: [...infectedSquares],
  };
}

function pushGameState(action, state = captureGameState()) {
  gameStateHistory.push({ ...state, action });
  if (gameStateHistory.length > 200) gameStateHistory.shift();
}

function boardPiecesFromFen(fen) {
  const rows = String(fen ?? '').split(' ')[0]?.split('/') ?? [];
  const pieces = new Map();
  rows.forEach((row, index) => {
    const rank = rows.length - index;
    let file = 0;
    let position = 0;
    while (position < row.length) {
      const emptyMatch = /^\d+/.exec(row.slice(position));
      if (emptyMatch) {
        file += Number(emptyMatch[0]);
        position += emptyMatch[0].length;
        continue;
      }
      const character = row[position];
      if (!/[pnbrqk]/i.test(character)) return;
      pieces.set(`${String.fromCharCode(97 + file)}${rank}`, {
        type: character.toLowerCase(),
        color: character === character.toUpperCase() ? 'w' : 'b',
      });
      file += 1;
      position += 1;
    }
  });
  return pieces;
}

function applyBoardPiecesFromFen(fen) {
  const pieces = boardPiecesFromFen(fen);
  const size = game.board().length;
  for (let rank = 1; rank <= size; rank += 1) {
    for (let file = 0; file < size; file += 1) {
      const square = `${String.fromCharCode(97 + file)}${rank}`;
      const target = pieces.get(square) ?? null;
      const current = game.get(square) ?? null;
      const same = Boolean(current && target && current.type === target.type && current.color === target.color);
      if (!same && current) game.remove(square);
      if (!same && target) game.put(target, square);
    }
  }
}

function restoreGameState(state) {
  applyBoardPiecesFromFen(state.fen);
  customMovementBySquare = new Map(state.movements ?? []);
  customPieceBySquare = new Map(state.pieces ?? []);
  infectedSquares = new Set(state.infected ?? []);
  restoreStudioMovements();
  legalMoveCache.clear();
}

function replayGameAction(action) {
  if (!action) return;
  if (action.shot) {
    const shooter = game.get(action.from);
    const victim = game.get(action.to);
    const quality = analyzeShotQuality(action.from, action.to);
    if (performProjectileShot(action.from, action.to)) {
      recordProjectileShot(action.from, action.to, victim?.type, shooter, quality);
    }
    return;
  }
  const quality = analyzeMoveQuality(action);
  let applied = null;
  try {
    applied = makeGameMove({
      from: action.from,
      to: action.to,
      promotion: action.promotion ?? 'q',
      customPromotionId: action.customPromotionId ?? null,
    });
  } catch (error) {
    console.error('Could not redo that move:', error);
    gameMessage.textContent = 'That move could not be redone.';
    return;
  }
  recordMoveInsight(applied, quality);
}

function moveIdentity(map, from, to) {
  const identity = map.get(from);
  map.delete(from);
  map.delete(to);
  if (identity) map.set(to, identity);
}

function castlingRookSquares(color, flags) {
  const size = boardGrid().length;
  const rank = color === 'w' ? '1' : String(size);
  const offset = (size - 8) / 2;
  const kingSide = flags.includes('k');
  const rookFrom = offset + (kingSide ? 7 : 0);
  const rookTo = offset + (kingSide ? 5 : 3);
  return {
    from: `${String.fromCharCode(97 + rookFrom)}${rank}`,
    to: `${String.fromCharCode(97 + rookTo)}${rank}`,
    path: kingSide
      ? [offset + 5, offset + 6]
      : [offset + 3, offset + 2],
  };
}

function enPassantCapturedSquare(move) {
  const file = move.to.match(/^[a-z]+/)[0];
  const rank = move.from.slice(move.from.match(/[0-9]/).index);
  return `${file}${rank}`;
}

function makeGameMove(move, prevalidated = false) {
  lastAppliedMoveRecord = null;
  const movingIdentity = customMovementBySquare.get(move.from);
  const movingCustomPiece = customPieceDefinition(customPieceBySquare.get(move.from));
  const legalMove = prevalidated
    ? move
    : getLegalMoves({ square: move.from })
      .find((candidate) => candidate.to === move.to
        && (!candidate.promotion || candidate.promotion === (move.promotion ?? 'q')));
  if (!legalMove) throw new Error('The rules engine rejected the move.');
  const movingPiece = game.get(legalMove.from);
  if (movingPiece.type !== legalMove.piece) {
    game.remove(legalMove.from);
    game.put({ type: legalMove.piece, color: movingPiece.color }, legalMove.from);
  }
  const customPromotionDefinition = chaosPromotionDefinition(move.customPromotionId, movingPiece.color);
  const customPromotionAllowed = Boolean(customPromotionDefinition)
    && isPawnIdentity(legalMove.from)
    && isPromotionSquare(legalMove.to, movingPiece.color, promotionDefinitionAt(legalMove.from));
  const multiCapturedPieces = [];
  for (const extraSquare of legalMove.multiCaptures ?? []) {
    const extraPiece = game.get(extraSquare);
    if (extraPiece) multiCapturedPieces.push({ square: extraSquare, type: extraPiece.type });
  }
  const stateSnapshot = captureGameState();
  let result;
  try {
    result = game.move(legalMove);
  } catch (error) {
    if (movingPiece.type !== legalMove.piece) {
      game.remove(legalMove.from);
      game.put(movingPiece, legalMove.from);
    }
    throw error;
  }
  if (!result) {
    if (movingPiece.type !== legalMove.piece) {
      game.remove(legalMove.from);
      game.put(movingPiece, legalMove.from);
    }
    throw new Error('The rules engine rejected the move.');
  }
  pushGameState({
    type: 'move',
    from: result.from,
    to: result.to,
    promotion: result.promotion ?? legalMove.promotion ?? 'q',
    ...(customPromotionAllowed ? { customPromotionId: customPromotionDefinition.id } : {}),
  }, stateSnapshot);
  const capturedSquare = result.flags.includes('e') ? enPassantCapturedSquare(result) : result.to;
  customMovementBySquare.delete(capturedSquare);
  customPieceBySquare.delete(capturedSquare);
  moveIdentity(customMovementBySquare, result.from, result.to);
  moveIdentity(customPieceBySquare, result.from, result.to);
  for (const entry of multiCapturedPieces) {
    if (typeof game.setCustomMovement === 'function') game.setCustomMovement(entry.square, null);
    customMovementBySquare.delete(entry.square);
    customPieceBySquare.delete(entry.square);
  }
  if (multiCapturedPieces.length) {
    result.multiCaptured = multiCapturedPieces;
    if (!result.captured) result.captured = multiCapturedPieces[multiCapturedPieces.length - 1].type;
  }
  if ((movingIdentity?.original === 'p' || (!movingCustomPiece?.studio && movingCustomPiece?.replaces === 'p'))
    && isPromotionSquare(result.to, result.color, movingCustomPiece?.studio ?? movingCustomPiece ?? null)) {
    const promotedType = move.promotion || 'q';
    game.remove(result.to);
    game.put({ type: promotedType, color: result.color }, result.to);
    customMovementBySquare.delete(result.to);
    customPieceBySquare.delete(result.to);
    result.customPromotion = true;
  } else if (result.promotion) {
    customMovementBySquare.delete(result.to);
    customPieceBySquare.delete(result.to);
  }
  if (customPromotionAllowed && (result.promotion || result.customPromotion)) {
    // Chess Wars lets a promoting piece become any non-pawn custom Chess Wars unit.
    game.remove(result.to);
    game.put({ type: customPromotionDefinition.replaces, color: result.color }, result.to);
    customMovementBySquare.delete(result.to);
    customPieceBySquare.set(result.to, customPromotionDefinition.id);
    if (customPromotionDefinition.studio) {
      game.setCustomMovement(result.to, customStudioForEngine(customPromotionDefinition));
    }
    result.customPromotion = true;
    result.customPromotionId = customPromotionDefinition.id;
  }
  if (result.flags.includes('k') || result.flags.includes('q')) {
    const { from: rookFrom, to: rookTo } = castlingRookSquares(result.color, result.flags);
    moveIdentity(customMovementBySquare, rookFrom, rookTo);
    moveIdentity(customPieceBySquare, rookFrom, rookTo);
  }
  infectedSquares = new Set();
  if (result.captured) applyInfections(result.color, result.to);
  const crushed = result.captured && pieceHasCrush(result.to)
    ? applyCrush(result.color, result.to)
    : [];
  if (crushed.length) result.crushed = crushed;
  gamePositionSnapshots.push({
    fen: game.fen(),
    pieceIds: Object.fromEntries(customPieceBySquare),
  });
  lastAppliedMoveRecord = result;
  return result;
}

function undoGameMove() {
  const entry = gameStateHistory.pop();
  if (!entry) return null;
  removeBotActionFromLog(entry.action);
  clearProjectileAnimation();
  fireMode = false;
  selectedSquare = null;
  legalTargets = [];
  if (entry.action?.type === 'shot') {
    restoreGameState(entry);
    if (typeof game.undoPassTurn === 'function') game.undoPassTurn();
    else game.passTurn();
    removeShotLogEntry(entry.action.from, entry.action.to);
    return { from: entry.action.from, to: entry.action.to, shot: true };
  }
  const result = game.undo();
  if (!result) {
    gameStateHistory.push(entry);
    return null;
  }
  restoreGameState(entry);
  gamePositionSnapshots.pop();
  return {
    from: result.from,
    to: result.to,
    promotion: result.promotion ?? null,
    customPromotionId: entry.action?.customPromotionId ?? null,
    shot: false,
  };
}

function configureStartingPosition() {
  legalMoveCache.clear();
  customMovementBySquare = new Map();
  customPieceBySquare = new Map();
  game.clearCustomMovements();
  // A generated preset army lists every custom unit by square, so its normal
  // pieces and pawns must keep their native chess movement.
  const presetArmy = presetArmyFor(customRules);
  const size = game.board().length;
  if (typeof game.setPawnStartRows === 'function') {
    // Chess Wars modes can set a custom pawn starting row (Conquest uses rank
    // 6 for White and rank 13 for Black). Pawns keep their first-move double step.
    const activeWarMode = chessWarsModeForRules(customRules) ?? chessWarsModeForChessType(currentChessType);
    const pawnRows = presetArmy?.rules?.warPawnStartRows ?? customRules.warPawnStartRows
      ?? (activeWarMode ? chessWarsArmySetup(activeWarMode.id).rules.warPawnStartRows : null);
    game.setPawnStartRows(pawnRows && Number.isInteger(pawnRows.w) && Number.isInteger(pawnRows.b)
      ? { w: pawnRows.w, b: pawnRows.b }
      : { w: size - 2, b: 1 });
  }
  for (let rank = 1; rank <= size; rank += 1) {
    for (let file = 0; file < size; file += 1) {
      const square = `${String.fromCharCode(97 + file)}${rank}`;
      const piece = game.get(square);
      if (!piece) continue;
      const explicitDefinition = customRules.customPieces.find((candidate) => (
        candidate.id === activeInitialPieceIds?.[square]
        && (candidate.color === 'both' || candidate.color === piece.color)
        && (candidate.studio || candidate.replaces === piece.type)
      ));
      if (piece.type === 'k') {
        if (explicitDefinition) customPieceBySquare.set(square, explicitDefinition.id);
        continue;
      }
      const customDefinition = explicitDefinition ?? (presetArmy ? null : customRules.customPieces.find((candidate) => !candidate.directOnly
        && candidate.replaces === piece.type
        && (!candidate.color || candidate.color === 'both' || candidate.color === piece.color)));
      if (customDefinition?.studio) {
        customPieceBySquare.set(square, customDefinition.id);
        game.setCustomMovement(square, customStudioForEngine(customDefinition));
        continue;
      }
      const movements = customDefinition?.movements ?? movementsForPiece(piece.type, piece.color);
      const customMovement = movements[0] ?? piece.type;
      if (customDefinition) customPieceBySquare.set(square, customDefinition.id);
      else if (movements.length !== 1 || customMovement !== piece.type) {
        customMovementBySquare.set(square, { original: piece.type, movements });
      }
      if (customMovement !== piece.type) {
        game.remove(square);
        game.put({ type: customMovement, color: piece.color }, square);
      }
    }
  }
  gameStateHistory = [];
  shotLog = [];
  gamePositionSnapshots = [{
    fen: game.fen(),
    pieceIds: Object.fromEntries(customPieceBySquare),
  }];
  const customVariant = customRules.customPieces.length
    || customRules.noDraws
    || customRules.projectiles?.enabled
    || customRules.boardSize !== 8
    || JSON.stringify(customRules.pieceMovements) !== JSON.stringify(defaultCustomRules.pieceMovements);
  if ((customVariant || Object.keys(activeInitialPieceIds ?? {}).length)
    && typeof game.header === 'function') {
    game.header('OpenboardVariant', encodePgnMetadata(customRules));
    game.header('OpenboardPieceIds', encodePgnMetadata(activeInitialPieceIds ?? {}));
  }
}

function customPieceIdentity(customId) {
  if (!customId) return null;
  const definition = customPieceDefinition(customId);
  if (!definition) return null;
  return {
    id: definition.id,
    name: definition.name,
    symbol: definition.symbol,
    image: definition.image ?? definition.studio?.image,
    images: isPieceImages(definition.images) ? definition.images : null,
    projectile: Boolean(normalizeProjectileConfig(definition.studio?.projectile)),
    infection: definition.studio?.infection === true,
  };
}

// While a previous position is shown, the live custom piece map does not
// describe it. Read the custom piece IDs saved with that position instead.
function reviewCustomPieceAt(square) {
  const pieceIds = reviewShot ? reviewShot.pieceIds : reviewPly === null ? null : gamePositionSnapshots[reviewPly]?.pieceIds;
  return customPieceIdentity(pieceIds?.[square]);
}

function previewCustomPieceAt(preview, square, piece) {
  const pieceIds = preview.premovePieceIds ?? customPieceBySquare;
  const identity = customPieceIdentity(pieceIds.get(square));
  if (identity) return identity;
  const movements = preview.premoveMovements ?? customMovementBySquare;
  const movement = movements.get(square);
  if (!movement) return null;
  return {
    name: `${movement.movements.map(pieceMovementName).join(' + ')}-moving ${pieceMovementName(movement.original).toLowerCase()}`,
    original: movement.original,
    symbol: pieceTheme.symbols[piece.color][movement.original],
  };
}

function customPieceAt(square) {
  const identity = customPieceIdentity(customPieceBySquare.get(square));
  if (identity) return identity;
  const movement = customMovementBySquare.get(square);
  if (movement) {
    const piece = game.get(square);
    return {
      name: `${movement.movements.map(pieceMovementName).join(' + ')}-moving ${pieceMovementName(movement.original).toLowerCase()}`,
      original: movement.original,
      symbol: pieceTheme.symbols[piece.color][movement.original],
    };
  }
  return null;
}

function pieceMovementName(type) {
  return ({ q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight', p: 'Pawn' })[type];
}

function pieceAssetFor(piece, customIdentity) {
  if (customIdentity?.symbol && !customIdentity?.original) return null;
  const identity = `${customIdentity?.name ?? ''} ${customIdentity?.id ?? ''}`.toLowerCase().replace(/[^a-z0-9]/g, '');
  const aliases = {
    archbis: ['archbis', 'archbishop'],
    bpawn: ['bpawn', 'bpawn1', 'berolinapawn'],
    bpawn2: ['bpawn2', 'berolinapawn2'],
    chancel: ['chancel', 'chancellor'],
    commonr: ['commonr', 'commoner'],
    grassh: ['grassh', 'grasshopper'],
    nightrd: ['nightrd', 'nightrider'],
    nrking: ['nrking', 'nonroyalking'],
    rknight: ['rknight', 'royalknight'],
    rqueen: ['rqueen', 'royalqueen'],
  };
  const customAsset = pieceAssetNames
    .filter((name) => !['king', 'queen', 'rook', 'bishop', 'knight', 'pawn'].includes(name))
    .find((name) => (aliases[name] ?? [name]).some((alias) => identity.includes(alias)));
  if (customAsset) return customAsset;
  const baseType = customIdentity?.original ?? piece.type;
  return ({ k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' })[baseType] ?? null;
}

const presetImagePattern = /^\.?\/?(pieces\/(?:presets|White|Black)\/)[A-Za-z0-9_-]+\.png(?:\?v=\d+)?$/;

function isPieceImageValue(value) {
  if (typeof value !== 'string' || !value || value.length > 200000) return false;
  return /^data:image\/(png|jpeg|webp|svg\+xml);base64,[a-z0-9+/=]+$/i.test(value)
    || /^https?:\/\/[^\s]+$/i.test(value)
    || presetImagePattern.test(value);
}

function isPieceImages(value) {
  return Boolean(value && typeof value === 'object'
    && isPieceImageValue(value.w) && isPieceImageValue(value.b));
}

function pieceImageOriginalFor(customIdentity, color) {
  if (!customIdentity) return '';
  const pair = customIdentity.images;
  if (isPieceImages(pair) && isPieceImageValue(pair[color])) return pair[color];
  return isPieceImageValue(customIdentity.image) ? customIdentity.image : '';
}

function pieceImageFor(customIdentity, color) {
  const original = pieceImageOriginalFor(customIdentity, color);
  return original ? styledPieceImagePath(original) : '';
}

// Keep editor artwork inside its square button even when an older cached
// stylesheet still contains the old absolutely-positioned image rule.
function containEditorPieceImage(container, image) {
  container.style.position = 'relative';
  container.style.overflow = 'hidden';
  image.style.position = 'static';
  image.style.display = 'block';
  image.style.width = '100%';
  image.style.height = '100%';
  image.style.maxWidth = '100%';
  image.style.maxHeight = '100%';
  image.style.objectFit = 'contain';
}

function presetArtworkFor(definition) {
  if (!definition || typeof definition !== 'object') return null;
  const presets = getPresetPieces();
  if (!presets.length) return null;
  const id = typeof definition.id === 'string' ? definition.id : '';
  const slug = typeof definition.presetSlug === 'string' && definition.presetSlug
    ? definition.presetSlug
    : id.startsWith('chaos-') ? id.slice('chaos-'.length) : '';
  const bySlug = slug ? presets.find((piece) => piece.slug === slug) : null;
  if (bySlug) return bySlug;
  const fromPresetLibrary = id.startsWith('chaos-') || id.startsWith('piece-');
  const name = String(definition.name || '').trim().toLowerCase();
  if (!fromPresetLibrary || !name) return null;
  return presets.find((piece) => piece.name.toLowerCase() === name) ?? null;
}

// Older saves stored one image only, so both sides showed the white art.
// Preset files also refresh to the current versioned image URLs.
function refreshPresetArtwork(definition) {
  if (!definition || typeof definition !== 'object') return definition;
  const preset = presetArtworkFor(definition);
  if (!preset) return definition;
  const current = isPieceImages(definition.images)
    ? definition.images
    : isPieceImageValue(definition.image) ? { w: definition.image, b: definition.image } : null;
  const usesPresetFiles = !current || [current.w, current.b].some((source) =>
    typeof source === 'string' && /^\.?\/?(?:pieces\/(?:presets|White|Black)\/)/.test(source));
  if (!usesPresetFiles) return definition;
  if (isPieceImages(preset.images)) definition.images = { ...preset.images };
  if (isPieceImageValue(preset.image)) definition.image = preset.image;
  return definition;
}

function refreshRulesArtwork(rules) {
  if (Array.isArray(rules?.customPieces)) rules.customPieces.forEach(refreshPresetArtwork);
  return rules;
}

function createPieceElement(piece, customIdentity = null, className = 'piece') {
  const colorName = piece.color === 'w' ? 'white-piece' : 'black-piece';
  const customImage = pieceImageFor(customIdentity, piece.color);
  if (customImage) {
    const originalCustomImage = pieceImageOriginalFor(customIdentity, piece.color);
    const picture = document.createElement('img');
    picture.className = `${className} ${colorName} piece-image custom-piece-image`;
    picture.src = customImage;
    picture.alt = '';
    picture.draggable = false;
    picture.setAttribute('aria-hidden', 'true');
    let triedOriginal = false;
    picture.addEventListener('error', () => {
      if (!triedOriginal && originalCustomImage && originalCustomImage !== customImage) {
        triedOriginal = true;
        picture.src = originalCustomImage;
        return;
      }
      picture.replaceWith(createPieceElement(
        piece,
        { ...customIdentity, image: '', images: null },
        className,
      ));
    });
    return picture;
  }
  const asset = pieceAssetFor(piece, customIdentity);
  if (asset) {
    const side = piece.color === 'w' ? 'white' : 'black';
    const sideFolder = piece.color === 'w' ? 'White' : 'Black';
    const presetSlug = ({ archbis: 'archbishop', chancel: 'chancellor', rknight: 'knight', rqueen: 'queen', nrking: 'king' })[asset] ?? asset;
    const presetSource = new URL(`./pieces/${sideFolder}/${side}-${presetSlug}.png?v=3`, document.baseURI).href;
    const legacySource = new URL(`./pieces/${sideFolder}/${side}-${asset}.png?v=3`, document.baseURI).href;
    const activeCollection = selectedPieceCollection();
    const styleSource = activeCollection && activeCollection.id !== 'supplied'
      && (activeCollection.kind !== 'partial' || (pieceStyleCatalog.coreSlugs || []).includes(presetSlug))
      ? pieceCollectionAssetUrl(activeCollection, sideFolder, side, presetSlug)
      : '';
    const sources = [...new Set([styleSource, presetSource, legacySource].filter(Boolean))];
    const image = document.createElement('img');
    image.className = `${className} ${colorName} piece-image`;
    image.alt = '';
    image.draggable = false;
    image.setAttribute('aria-hidden', 'true');
    let fallbackStep = 0;
    image.addEventListener('error', () => {
      fallbackStep += 1;
      if (fallbackStep < sources.length) {
        image.src = sources[fallbackStep];
        return;
      }
      image.replaceWith(createPieceElement(
        piece,
        { ...(customIdentity ?? {}), symbol: customIdentity?.symbol ?? pieceTheme.symbols[piece.color][piece.type] },
        className,
      ));
    });
    image.src = sources[0];
    return image;
  }
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', `${className} ${colorName}`);
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('focusable', 'false');
  svg.setAttribute('aria-hidden', 'true');
  const symbol = document.createElementNS('http://www.w3.org/2000/svg', 'text');
  symbol.setAttribute('x', '50');
  symbol.setAttribute('y', '82');
  symbol.setAttribute('text-anchor', 'middle');
  symbol.setAttribute('font-family', pieceTheme.fontFamily);
  symbol.textContent = customIdentity?.symbol ?? pieceTheme.symbols[piece.color][piece.type];
  svg.append(symbol);
  return svg;
}

function movementPatternsFor(square, piece = game.get(square)) {
  if (!piece) return [];
  const customId = customPieceBySquare.get(square);
  if (customId) {
    const definition = customPieceDefinition(customId);
    if (definition?.studio) return [piece.type];
    return definition?.movements ?? [piece.type];
  }
  return customMovementBySquare.get(square)?.movements ?? movementsForPiece(piece.type, piece.color);
}

function customStudioForEngine(definition) {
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

function movementsForPiece(type, color) {
  const configured = customRules.pieceMovements[type];
  if (Array.isArray(configured)) return configured;
  return configured?.[color] ?? [type];
}

function isPawnIdentity(square) {
  const piece = game.get(square);
  const customDefinition = customPieceDefinition(customPieceBySquare.get(square));
  return piece?.type === 'p' || customMovementBySquare.get(square)?.original === 'p'
    || (customDefinition?.studio ? customDefinition.studio.promotion : customDefinition?.replaces === 'p');
}

function boardGrid() {
  return Array.isArray(game?.squares) ? game.squares : game.board();
}

// Studio pieces keep fixed attack directions, so each definition is compiled
// once into direction lookup tables. Row steps are negative dy because board
// rows count down from the top rank.
const studioAttackSpecCache = new WeakMap();

function studioAttackSpec(definition, color) {
  const studio = definition?.studio;
  if (!studio) return null;
  let cached = studioAttackSpecCache.get(studio);
  if (!cached) {
    const steps = new Set();
    const slides = new Map();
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
          const key = `${dx},${-dy}`;
          const existing = slides.get(key);
          slides.set(key, {
            range: Math.max(part.range, existing?.range ?? 1),
            jump,
            multiCapture: part.multiCapture === true || existing?.multiCapture === true,
          });
        } else {
          steps.add(`${dx},${-dy}`);
        }
      }
    }
    cached = { white: { steps, slides }, black: null };
    studioAttackSpecCache.set(studio, cached);
  }
  if (color === 'w') return cached.white;
  if (!cached.black) {
    const mirror = studio.mirror === true ? -1 : 1;
    if (mirror === 1) {
      cached.black = cached.white;
    } else {
      const steps = new Set();
      const slides = new Map();
      for (const key of cached.white.steps) {
        const [dx, rowStep] = key.split(',').map(Number);
        steps.add(`${dx},${-rowStep}`);
      }
      for (const [key, value] of cached.white.slides) {
        const [dx, rowStep] = key.split(',').map(Number);
        const nextKey = `${dx},${-rowStep}`;
        const existing = slides.get(nextKey);
        slides.set(nextKey, {
          range: Math.max(value.range, existing?.range ?? 1),
          jump: value.jump,
          multiCapture: value.multiCapture === true || existing?.multiCapture === true,
        });
      }
      cached.black = { steps, slides };
    }
  }
  return cached.black;
}

// Tests a studio piece's movement against one target square without building
// move lists or walking every vector.
function studioPieceAttacks(definition, piece, fromRow, fromCol, targetRow, targetCol, board, size) {
  const spec = studioAttackSpec(definition, piece.color);
  if (!spec) return false;
  const dc = targetCol - fromCol;
  const dr = targetRow - fromRow;
  if (dc === 0 && dr === 0) return false;
  if (spec.steps.has(`${dc},${dr}`)) return true;
  let a = Math.abs(dc);
  let b = Math.abs(dr);
  while (b) [a, b] = [b, a % b];
  const distance = a || 1;
  const slide = spec.slides.get(`${dc / distance},${dr / distance}`);
  if (!slide || distance > slide.range) return false;
  if (slide.multiCapture) {
    const rowStep = dr / distance;
    const colStep = dc / distance;
    for (let step = 1; step < distance; step += 1) {
      const occupant = board[fromRow + rowStep * step][fromCol + colStep * step];
      if (occupant && occupant.color === piece.color) return false;
    }
    const targetOccupant = board[targetRow][targetCol];
    return !(targetOccupant && targetOccupant.color === piece.color);
  }
  if (!slide.jump) {
    const rowStep = dr / distance;
    const colStep = dc / distance;
    for (let step = 1; step < distance; step += 1) {
      if (board[fromRow + rowStep * step][fromCol + colStep * step]) return false;
    }
  }
  return true;
}

function variantIsInCheck(color) {
  const board = boardGrid();
  const size = board.length;
  const attackerColor = color === 'w' ? 'b' : 'w';
  let foundKing = false;
  for (let row = 0; row < size; row += 1) {
    const boardRow = board[row];
    for (let col = 0; col < size; col += 1) {
      const piece = boardRow[col];
      if (piece?.type !== 'k' || piece.color !== color) continue;
      foundKing = true;
      if (variantSquareAttacked(squareAt(row, col, size), attackerColor)) return true;
    }
  }
  return !foundKing;
}

function variantKingSquaresInCheck(color) {
  const board = boardGrid();
  const size = board.length;
  const attackerColor = color === 'w' ? 'b' : 'w';
  const squares = [];
  for (let row = 0; row < size; row += 1) {
    const boardRow = board[row];
    for (let col = 0; col < size; col += 1) {
      const piece = boardRow[col];
      if (piece?.type !== 'k' || piece.color !== color) continue;
      const square = squareAt(row, col, size);
      if (variantSquareAttacked(square, attackerColor)) squares.push(square);
    }
  }
  return squares;
}

function variantSquareAttacked(square, attackerColor) {
  const board = boardGrid();
  const size = board.length;
  const target = squareCoordinates(square);
  const targetRow = size - target.rank;
  const targetCol = target.file;
  if (targetRow < 0 || targetRow >= size || targetCol < 0 || targetCol >= size) return false;
  for (let row = 0; row < size; row += 1) {
    const boardRow = board[row];
    for (let col = 0; col < size; col += 1) {
      const piece = boardRow[col];
      if (!piece || piece.color !== attackerColor) continue;
      const from = squareAt(row, col, size);
      const definition = customPieceDefinition(customPieceBySquare.get(from));
      if (definition?.studio) {
        if (studioPieceAttacks(definition, piece, row, col, targetRow, targetCol, board, size)) return true;
        continue;
      }
      const movement = customMovementBySquare.get(from);
      const patterns = definition?.movements ?? movement?.movements ?? movementsForPiece(piece.type, piece.color);
      for (const pattern of patterns) {
        if (attacksSquare(from, square, piece.color, pattern)) return true;
      }
    }
  }
  return false;
}

function attacksSquare(from, to, color, pattern) {
  const fileNumber = (square) => {
    let file = 0;
    for (const character of square.match(/^[a-z]+/)[0]) file = file * 26 + character.charCodeAt(0) - 96;
    return file - 1;
  };
  const dx = fileNumber(to) - fileNumber(from);
  const fromRank = Number(from.slice(from.match(/[0-9]/).index));
  const toRank = Number(to.slice(to.match(/[0-9]/).index));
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
  const stepY = Math.sign(dy);
  let file = fileNumber(from) + stepX;
  let rank = fromRank + stepY;
  while (file !== fileNumber(to) || rank !== toRank) {
    if (game.get(`${String.fromCharCode(97 + file)}${rank}`)) return false;
    file += stepX;
    rank += stepY;
  }
  return true;
}

function getLegalMoves(options = {}) {
  const cacheKey = `${game.fen()}|${customRulesCacheKey()}|${JSON.stringify([...customMovementBySquare])}|${JSON.stringify([...customPieceBySquare])}`;
  if (!options.square) {
    const cachedMoves = legalMoveCache.get(cacheKey);
    if (cachedMoves) return [...cachedMoves];
  } else {
    const cachedMoves = legalMoveCache.get(cacheKey);
    if (cachedMoves) return cachedMoves.filter((move) => move.from === options.square);
  }

  const squares = options.square
    ? [options.square]
    : (() => {
      const board = boardGrid();
      const size = board.length;
      return board.flatMap((rank, row) => rank.map((piece, col) => piece?.color === game.turn() ? squareAt(row, col, size) : null).filter(Boolean));
    })();
  const legal = [];
  const seen = new Set();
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
        if (candidate.flags.includes('k') || candidate.flags.includes('q')) {
          if (variantIsInCheck(candidate.color)) continue;
          const rank = candidate.color === 'w' ? '1' : String(boardGrid().length);
          const { path } = castlingRookSquares(candidate.color, candidate.flags);
          const pathSquares = path.map((file) => `${String.fromCharCode(97 + file)}${rank}`);
          if (pathSquares.some((pathSquare) => variantSquareAttacked(pathSquare, candidate.color === 'w' ? 'b' : 'w'))) continue;
        }
        const key = `${candidate.from}${candidate.to}${candidate.promotion ?? ''}`;
        if (seen.has(key)) continue;
        if ((candidate.multiCaptures ?? []).some((square) => game.get(square)?.type === 'k')) continue;
        // Checking the king only needs square occupancy, so place the pieces
        // directly on the board instead of a full move and undo.
        const capturedSquare = candidate.flags.includes('e') ? enPassantCapturedSquare(candidate) : candidate.to;
        const movingPiece = game.get(candidate.from);
        const capturedPiece = game.get(capturedSquare);
        const multiCapturedPieces = [];
        for (const extraSquare of candidate.multiCaptures ?? []) {
          const extraPiece = game.get(extraSquare);
          if (!extraPiece) continue;
          game.remove(extraSquare);
          multiCapturedPieces.push({ square: extraSquare, piece: extraPiece });
        }
        let castlingRook = null;
        if (candidate.flags.includes('k') || candidate.flags.includes('q')) {
          const { from: rookFrom, to: rookTo } = castlingRookSquares(candidate.color, candidate.flags);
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
        for (const entry of multiCapturedPieces) game.put(entry.piece, entry.square);
        if (movingPiece) game.put({ type: movingPiece.type, color: movingPiece.color }, candidate.from);
        if (safe) {
          legal.push(candidate);
          seen.add(key);
        }
      }
      if (before.type !== pattern) {
        game.remove(square);
        game.put(before, square);
      }
    }
  }
  if (!options.square) {
    legalMoveCache.set(cacheKey, legal);
    if (legalMoveCache.size > 64) legalMoveCache.delete(legalMoveCache.keys().next().value);
  }
  return legal;
}

function updateCustomRulesSummary() {
  const pieces = [];
  const changedPieces = Object.entries(customRules.pieceMovements)
    .filter(([piece, sides]) => ['w', 'b'].some((color) => {
      const movements = Array.isArray(sides) ? sides : sides?.[color] ?? [piece];
      return movements.length !== 1 || movements[0] !== piece;
    }));
  if (changedPieces.length) pieces.push(`${changedPieces.length} piece movement${changedPieces.length > 1 ? 's' : ''} changed`);
  if (customRules.customPieces.length) pieces.push(`${customRules.customPieces.length} custom piece${customRules.customPieces.length > 1 ? 's' : ''}`);
  if (customRules.boardSize !== 8) pieces.push(`${customRules.boardSize}×${customRules.boardSize}`);
  if (!pieces.length) pieces.push('Standard chess');
  pieces.push(customRules.noDraws ? 'no draws' : 'draws allowed');
  if (customRules.projectiles?.enabled) pieces.push('projectiles');
  if (hasInfectionPiece()) pieces.push('infections');
  if (hasCrushPiece()) pieces.push('slam');
  updateGameModeSummary();
  const summary = `${pieces.join(' · ')} ↗`;
  document.querySelector('#custom-rules-summary').textContent = summary;
  document.querySelector('#online-custom-rules-summary').textContent = summary;
  document.body.dataset.noDraws = String(customRules.noDraws);
  document.querySelector('#offer-draw').disabled = customRules.noDraws;
}

function populateCustomRulesForm() {
  document.querySelector('#board-size').value = String(customRules.boardSize);
  document.querySelector('#no-draws').checked = customRules.noDraws;
  document.querySelector('#projectiles-enabled').checked = customRules.projectiles?.enabled === true;
  refreshStudioGamePieceChoices();
  editingPieceMovements = JSON.parse(JSON.stringify(customRules.pieceMovements));
  document.querySelectorAll('.movement-preset-group[data-piece-movement]').forEach((group) => {
    const piece = group.dataset.pieceMovement;
    const sides = editingPieceMovements[piece];
    const white = Array.isArray(sides) ? sides : sides.w;
    const black = Array.isArray(sides) ? sides : sides.b;
    let sideSelect = group.querySelector('[data-piece-side]');
    if (!sideSelect) {
      const sideLabel = document.createElement('label');
      sideLabel.className = 'movement-side-control';
      sideLabel.append('Applies to');
      sideSelect = document.createElement('select');
      sideSelect.dataset.pieceSide = '';
      sideSelect.setAttribute('aria-label', `${pieceMovementName(piece)} movement applies to`);
      for (const [value, text] of [['both', 'Both sides'], ['w', 'White'], ['b', 'Black']]) {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = text;
        sideSelect.append(option);
      }
      sideLabel.append(sideSelect);
      group.append(sideLabel);
    }
    sideSelect.value = JSON.stringify(white) === JSON.stringify(black) ? 'both' : 'w';
    sideSelect.dataset.activeSide = sideSelect.value;
    renderMovementChoices(group, sideSelect.value === 'b' ? black : white, 'piece-movement');
    sideSelect.onchange = () => {
      saveMovementSelection(group, sideSelect.dataset.activeSide, selectedMovementChoices(group));
      sideSelect.dataset.activeSide = sideSelect.value;
      const current = editingPieceMovements[piece];
      const selectedForSide = sideSelect.value === 'both'
        ? current.w
        : current[sideSelect.value];
      renderMovementChoices(group, selectedForSide, 'piece-movement');
    };
    group.onchange = (event) => {
      if (event.target !== sideSelect) {
        saveMovementSelection(group, sideSelect.value, selectedMovementChoices(group));
      }
    };
  });
  editingCustomPieces = JSON.parse(JSON.stringify(customRules.customPieces));
  renderCustomPieceEditor();
}

function selectedMovementChoices(group) {
  return [...group.querySelectorAll('[data-piece-movement]:checked')].map((input) => input.value);
}

function saveMovementSelection(group, side, movements) {
  const piece = group.dataset.pieceMovement;
  const configured = editingPieceMovements[piece];
  if (side === 'both') {
    configured.w = [...movements];
    configured.b = [...movements];
  } else {
    configured[side] = [...movements];
  }
}

function renderMovementChoices(container, selected, datasetName) {
  container.querySelectorAll('label.movement-choice').forEach((label) => label.remove());
  const patterns = [['q', 'Queen'], ['r', 'Rook'], ['b', 'Bishop'], ['n', 'Knight'], ['p', 'Pawn']];
  for (const [value, name] of patterns) {
    const label = document.createElement('label');
    label.className = 'movement-choice';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.value = value;
    input.checked = selected.includes(value);
    input.setAttribute(datasetName === 'piece-movement' ? 'data-piece-movement' : 'data-custom-movement', '');
    const text = document.createElement('span');
    text.textContent = name;
    label.append(input, text);
    container.append(label);
  }
}

function renderCustomPieceEditor() {
  const list = document.querySelector('#custom-piece-list');
  list.replaceChildren();
  editingCustomPieces.forEach((piece) => {
    const row = document.createElement('div');
    row.className = 'custom-piece-row';
    row.dataset.pieceId = piece.id;
    row.dataset.customName = piece.name;
    row.dataset.customSymbol = piece.symbol;
    row.dataset.customMovements = JSON.stringify(piece.movements);
    row.dataset.customStudio = piece.studio ? JSON.stringify(piece.studio) : '';
    row.dataset.customImage = typeof piece.image === 'string' ? piece.image : '';
    row.dataset.customReplaces = piece.replaces;
    row.dataset.customColor = piece.color ?? 'both';
    row.dataset.customDirectOnly = String(piece.directOnly === true);
    const identity = document.createElement('div');
    identity.className = 'custom-piece-identity';
    const symbol = document.createElement('span');
    symbol.className = 'custom-piece-symbol';
    const thumbnailSource = pieceImageFor(piece, 'w');
    if (thumbnailSource) {
      const thumbnail = document.createElement('img');
      thumbnail.className = 'custom-piece-image-thumb';
      thumbnail.src = thumbnailSource;
      thumbnail.alt = '';
      symbol.append(thumbnail);
    } else {
      symbol.textContent = piece.symbol;
    }
    const name = document.createElement('strong');
    name.textContent = piece.name;
    const source = document.createElement('small');
    source.textContent = piece.directOnly
      ? 'Place directly from the Studio palette; no replacement required'
      : 'Designed in Custom Piece Studio';
    identity.append(symbol, name, source);
    row.append(identity);
    const selects = piece.directOnly ? [] : [
      { title: 'Replaces', key: 'replaces', value: piece.replaces, options: [['p', 'Pawns'], ['n', 'Knights'], ['b', 'Bishops'], ['r', 'Rooks'], ['q', 'Queens']] },
      { title: 'Applies to', key: 'color', value: piece.color ?? 'both', options: [['both', 'Both sides'], ['w', 'White'], ['b', 'Black']] },
    ];
    for (const field of selects) {
      const label = document.createElement('label');
      label.className = 'rule-field';
      const title = document.createElement('span');
      title.textContent = field.title;
      const select = document.createElement('select');
      select.dataset[`custom${field.key[0].toUpperCase()}${field.key.slice(1)}`] = '';
      field.options.forEach(([value, text]) => {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = text;
        select.append(option);
      });
      select.value = field.value;
      label.append(title, select);
      row.append(label);
    }
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'secondary-button remove-piece-button';
    remove.textContent = 'Remove from variant';
    remove.addEventListener('click', () => {
      editingCustomPieces = editingCustomPieces.filter((candidate) => candidate.id !== piece.id);
      renderCustomPieceEditor();
    });
    row.append(remove);
    list.append(row);
  });
}

function withoutLegacyPieceRules(piece) {
  if (!piece || typeof piece !== 'object') return piece;
  const clean = { ...piece };
  delete clean.backwardPromotion;
  if (clean.studio && typeof clean.studio === 'object') {
    clean.studio = { ...clean.studio };
    delete clean.studio.backwardPromotion;
  }
  return clean;
}

function getPresetPieces() {
  return Array.isArray(window.OpenboardPresetPieces) ? window.OpenboardPresetPieces : [];
}

function getSavedStudioPieces() {
  let saved = [];
  try {
    const stored = JSON.parse(localStorage.getItem('openboard-piece-studio-v1') || '[]');
    if (Array.isArray(stored)) {
      saved = stored
        .filter((piece) => piece && typeof piece.id === 'string' && typeof piece.name === 'string'
          && typeof piece.symbol === 'string' && Array.isArray(piece.vectors))
        .map(withoutLegacyPieceRules);
    }
  } catch (error) {
    console.error('Could not read the Custom Piece Studio library:', error);
  }
  return [...getPresetPieces(), ...saved];
}

const projectileTypes = ['arrow', 'bolt', 'cannonball', 'stone', 'flame', 'magic', 'arcane', 'laser'];
const projectileDirectionModes = ['all', 'straight', 'diagonal', 'move', 'vectors'];

function normalizeProjectileConfig(value) {
  if (value === true) {
    return { enabled: true, type: 'bolt', range: 3, directions: 'move', vectors: [], blocked: true, targets: 'any' };
  }
  if (!value || typeof value !== 'object' || value.enabled !== true) return null;
  const vectors = Array.isArray(value.vectors)
    ? value.vectors
      .filter((vector) => vector && Number.isInteger(vector.dx) && Number.isInteger(vector.dy)
        && Math.abs(vector.dx) <= 8 && Math.abs(vector.dy) <= 8
        && (vector.dx !== 0 || vector.dy !== 0))
      .slice(0, 16)
      .map((vector) => ({ dx: vector.dx, dy: vector.dy }))
    : [];
  return {
    enabled: true,
    type: projectileTypes.includes(value.type) ? value.type : 'bolt',
    range: Number.isInteger(value.range) && value.range >= 0 && value.range <= 20 ? value.range : 3,
    directions: projectileDirectionModes.includes(value.directions) ? value.directions : 'move',
    vectors,
    blocked: value.blocked !== false,
    targets: value.targets === 'any' || ['p', 'n', 'b', 'r', 'q'].includes(value.targets) ? value.targets : 'any',
  };
}

function studioMovementPatterns(piece) {
  if (!piece || piece.royal === true) return null;
  const captureMode = piece.captureMode ?? 'both';
  if (!['both', 'move', 'capture', 'attack'].includes(captureMode)) return null;
  const validVectors = (vectors) => Array.isArray(vectors) && vectors.length <= 288
    && vectors.every((vector) => vector && Number.isInteger(vector.dx) && Number.isInteger(vector.dy)
      && Math.abs(vector.dx) <= 8 && Math.abs(vector.dy) <= 8
      && (vector.dx !== 0 || vector.dy !== 0)
      && ['both', 'move', 'capture', 'attack'].includes(vector.mode ?? captureMode));
  const vectorKeys = (vectors) => vectors.map((vector) => `${vector.dx},${vector.dy}`);
  const uniqueVectors = (vectors) => new Set(vectorKeys(vectors)).size === vectorKeys(vectors).length;
  const isCompound = piece.movementType === 'compound';
  let parts = null;
  if (isCompound) {
    if (!Array.isArray(piece.parts) || piece.parts.length < 1 || piece.parts.length > 4) return null;
    parts = piece.parts.map((entry) => {
      if (!entry || !['step', 'slide', 'leap'].includes(entry.movementType)) return null;
      if (!Number.isInteger(entry.range) || entry.range < 1 || entry.range > 8) return null;
      if (!validVectors(entry.vectors) || !uniqueVectors(entry.vectors)) return null;
      return {
        movementType: entry.movementType,
        range: entry.range,
        jump: entry.jump === true,
        multiCapture: entry.multiCapture === true,
        vectors: entry.vectors.map((vector) => ({
          dx: vector.dx,
          dy: vector.dy,
          mode: vector.mode ?? captureMode,
        })),
      };
    });
    if (parts.some((entry) => !entry)) return null;
  } else {
    if (!['step', 'slide', 'leap'].includes(piece.movementType)) return null;
    if (!Number.isInteger(piece.range) || piece.range < 1 || piece.range > 8) return null;
    if (!validVectors(piece.vectors) || !uniqueVectors(piece.vectors)) return null;
  }
  return {
    vectors: isCompound ? [] : piece.vectors.map((vector) => ({
      dx: vector.dx,
      dy: vector.dy,
      mode: vector.mode ?? captureMode,
    })),
    movementType: piece.movementType,
    ...(isCompound ? { parts } : {}),
    captureMode,
    range: isCompound ? 1 : piece.range,
    mirror: piece.mirror === true,
    jump: piece.jump === true,
    promotion: piece.promotion === true,
    projectile: normalizeProjectileConfig(piece.projectile) ?? false,
    infection: piece.infection === true,
    infectionArea: ['plus', 'diagonal'].includes(piece.infectionArea) ? piece.infectionArea : 'square',
    crush: piece.crush === true,
  };
}

function presetVariantDefinition(piece, choice) {
  const studio = studioMovementPatterns(piece);
  if (!studio) return null;
  return {
    id: `piece-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    name: String(piece.name || 'Custom piece').trim().slice(0, 18) || 'Custom piece',
    symbol: [...String(piece.symbol || '✦').trim()][0] || '✦',
    replaces: choice.replaces,
    color: choice.color,
    movements: [choice.replaces],
    ...(choice.directOnly ? { directOnly: true } : {}),
    ...(typeof piece.slug === 'string' && piece.slug ? { presetSlug: piece.slug } : {}),
    ...(isPieceImages(piece.images) ? { images: { ...piece.images } } : {}),
    ...(isPieceImageValue(piece.image) ? { image: piece.image } : {}),
    studio,
  };
}

function addPieceToVariant(piece, { directOnly = false } = {}) {
  if (!piece || customRules.customPieces.length >= customPieceDefinitionLimit(customRules)) return null;
  if (!studioMovementPatterns(piece)) return null;
  const preferred = ['p', 'n', 'b', 'r', 'q'].includes(piece.replaces) ? piece.replaces : null;
  const choice = directOnly
    ? { replaces: 'n', color: 'both', directOnly: true }
    : nextCustomPieceReplacement(customRules.customPieces, preferred);
  if (!choice) return null;
  const definition = presetVariantDefinition(piece, choice);
  if (!definition) return null;
  customRules.customPieces.push(definition);
  updateCustomRulesSummary();
  savePreferences();
  return definition;
}

window.OpenboardPieceStudioBridge = {
  presets() {
    return getPresetPieces();
  },
  useInGame(piece) {
    try {
      if (onlineMode) {
        showMessage('Custom pieces are locked online', 'Leave the online room before adding a custom piece to a local game.');
        return false;
      }
      const definition = addPieceToVariant(piece);
      if (!definition) {
        showMessage('Custom piece limit', 'This variant already has the maximum allowed custom pieces, or the piece rules are incomplete.');
        return false;
      }
      populateCustomRulesForm();
      startNewGame();
      gameMessage.textContent = `${definition.name} is now a custom ${pieceMovementName(definition.replaces).toLowerCase()} in your game.`;
      return true;
    } catch (error) {
      console.error('Could not add the piece to the game:', error);
      return false;
    }
  },
  addToBoard(piece) {
    try {
      if (!addPieceToVariant(piece, { directOnly: true })) {
        showMessage('Custom piece limit', 'This variant already has the maximum allowed custom pieces, or the piece rules are incomplete.');
        return false;
      }
      openPositionEditor('game');
      return true;
    } catch (error) {
      console.error('Could not add the piece to the board setup:', error);
      return false;
    }
  },
};

function refreshStudioGamePieceChoices() {
  const select = document.querySelector('#studio-game-piece');
  select.replaceChildren(new Option('Choose a saved piece', ''));
  for (const piece of getSavedStudioPieces()) {
    select.add(new Option(piece.name, piece.id));
  }
}

function nextCustomPieceReplacement(existing, preferred = null) {
  const allReplacements = ['n', 'b', 'r', 'q', 'p'];
  const replacementOrder = preferred
    ? [preferred, ...allReplacements.filter((type) => type !== preferred)]
    : allReplacements;
  return replacementOrder
    .flatMap((replaces) => ['both', 'w', 'b'].map((color) => ({ replaces, color })))
    .find(({ replaces, color }) => !existing.some((piece) => piece.replaces === replaces
      && (piece.color === 'both' || color === 'both' || piece.color === color)));
}

function readCustomPieceRows() {
  return [...document.querySelectorAll('.custom-piece-row')].map((row, index) => ({
    id: row.dataset.pieceId || `custom-piece-${index}`,
    name: row.dataset.customName,
    symbol: row.dataset.customSymbol,
    movements: JSON.parse(row.dataset.customMovements),
    replaces: row.querySelector('[data-custom-replaces]')?.value ?? row.dataset.customReplaces,
    color: row.querySelector('[data-custom-color]')?.value ?? row.dataset.customColor,
    ...(row.dataset.customDirectOnly === 'true' ? { directOnly: true } : {}),
    ...(row.dataset.customStudio ? { studio: JSON.parse(row.dataset.customStudio) } : {}),
    ...(row.dataset.customImage ? { image: row.dataset.customImage } : {}),
  }));
}

function readCustomRulesForm() {
  const customPieces = readCustomPieceRows();
  const presetRoster = customPieces.length > 0
    && customPieces.every((piece) => typeof piece.id === 'string' && piece.id.startsWith('chaos-'));
  const replacementKeys = presetRoster ? [] : customPieces.filter((piece) => !piece.directOnly).flatMap((piece) => piece.color === 'both'
    ? [`${piece.replaces}:w`, `${piece.replaces}:b`]
    : [`${piece.replaces}:${piece.color}`]);
  if (new Set(replacementKeys).size !== replacementKeys.length) {
    showMessage('Choose unique replacements', 'A piece type can only have one custom replacement per side.');
    return null;
  }
  document.querySelectorAll('.movement-preset-group[data-piece-movement]').forEach((group) => {
    saveMovementSelection(group, group.querySelector('[data-piece-side]').value, selectedMovementChoices(group));
  });
  const pieceMovements = JSON.parse(JSON.stringify(editingPieceMovements));
  if (Object.values(pieceMovements).some((sides) => !sides.w.length || !sides.b.length)) {
    showMessage('Choose movement patterns', 'Each side needs at least one movement pattern for every piece.');
    return null;
  }
  return {
    boardSize: playableBoardSizes.includes(Number(document.querySelector('#board-size').value))
      ? Number(document.querySelector('#board-size').value)
      : 8,
    noDraws: document.querySelector('#no-draws').checked,
    projectiles: {
      enabled: document.querySelector('#projectiles-enabled').checked,
    },
    pieceMovements,
    customPieces,
  };
}

function squareAt(row, col, size = game.board().length) {
  return `${String.fromCharCode(97 + col)}${size - row}`;
}

function materialEvalWhite(displayGame) {
  let score = 0;
  const boardData = Array.isArray(displayGame.squares) ? displayGame.squares : displayGame.board();
  const size = boardData.length;
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      const piece = boardData[row]?.[col];
      if (!piece) continue;
      score += (piece.color === 'w' ? 1 : -1) * (pieceValues[piece.type] ?? 0);
    }
  }
  return score;
}

function updateEvalBar() {
  if (!evalWrap || !evalBar || !evalFill || !evalValue) return;
  evalWrap.hidden = Boolean(tutorialDemoGame);
  if (tutorialDemoGame) return;
  const reviewing = Boolean(reviewGame);
  const displayGame = reviewGame || game;
  const ply = reviewing ? reviewPly : game.history().length;
  const insight = ply > 0 ? moveInsights[ply - 1] : null;
  let score = Number.isFinite(insight?.evalWhite) ? insight.evalWhite : materialEvalWhite(displayGame);
  if (typeof displayGame.in_checkmate === 'function' && displayGame.in_checkmate()) {
    score = displayGame.turn() === 'w' ? -100000 : 100000;
  }
  const whiteChance = window.OpenboardGameInsights.winPercentForCentipawns(score);
  evalFill.style.height = `${Math.max(2, Math.min(98, whiteChance)).toFixed(1)}%`;
  evalWrap.classList.toggle('eval-flipped', flipped);
  let label;
  if (score >= 99000) label = '+M';
  else if (score <= -99000) label = '-M';
  else {
    const pawns = score / 100;
    label = `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`;
  }
  evalValue.textContent = label;
  evalBar.setAttribute('aria-valuenow', String(Math.round(whiteChance)));
  evalBar.setAttribute('aria-valuetext', label);
  evalWrap.title = `Evaluation: ${label}. White win chance: ${Math.round(whiteChance)}%.`;
}

function renderBoard() {
  if (reviewGame && (reviewShot
    ? !shotLog.includes(reviewShot) || !reviewShot.fen
    : (reviewPly === null || reviewPly >= game.history().length
      || !gamePositionSnapshots[reviewPly]))) {
    clearMoveReview();
  }
  const reviewing = Boolean(reviewGame);
  const displayGame = reviewGame || tutorialDemoGame || game;
  const size = displayGame.board().length;
  if (drawnArrows.length && arrowBoardFen !== displayGame.fen()) {
    drawnArrows = [];
    boardArrowDrag = null;
  }
  const premoveWindow = !tutorialDemoGame && !reviewing && canQueuePremove();
  const premovePreview = premoveWindow ? buildPremovePreviewGame() : null;
  const fireColor = premoveWindow ? playerColor : game.turn();
  const rows = [...Array(size).keys()];
  const cols = [...Array(size).keys()];
  if (flipped) {
    rows.reverse();
    cols.reverse();
  }
  boardElement.style.setProperty('--board-size', size);
  boardElement.dataset.size = String(size);
  clearProjectileAnimation();
  boardElement.replaceChildren();
  const gameOver = reviewing ? false : tutorialDemoGame ? displayGame.game_over() : isGameOver();
  const currentCheck = reviewing ? false : tutorialDemoGame ? displayGame.in_check() : isCheck();
  const checkedKingSquares = reviewing || tutorialDemoGame ? [] : variantKingSquaresInCheck(displayGame.turn());
  const verboseHistory = reviewing ? [] : displayGame.history({ verbose: true });
  const lastMoveFrom = reviewing ? reviewLastMove?.from : verboseHistory.at(-1)?.from;
  const lastMoveTo = reviewing ? reviewLastMove?.to : verboseHistory.at(-1)?.to;
  const boardGrade = !tutorialDemoGame && !reviewing && lastMoveTo
    ? moveGradeFor(game.history(), game.history({ verbose: true }), game.history().length - 1)?.grade ?? null
    : null;
  const latestShot = !tutorialDemoGame && !reviewing ? shotLog.at(-1) : null;
  const showShotGrade = latestShot?.grade && latestShot.ply === game.history().length ? latestShot : null;
  const selectedMoves = selectedSquare && !tutorialDemoGame && !reviewing && !fireMode
    ? (premoveWindow ? getPremoveMoves(selectedSquare) : getLegalMoves({ square: selectedSquare }))
    : [];
  const captureTargets = new Set(selectedMoves.filter((move) => move.captured).map((move) => move.to));
  const fireLineSquares = new Set();
  if (!tutorialDemoGame && !reviewing && fireMode) {
    const shooters = selectedSquare && pieceHasProjectile(selectedSquare) && game.get(selectedSquare)?.color === fireColor
      ? [selectedSquare]
      : [...customPieceBySquare.keys()].filter((sq) => {
          const shooter = game.get(sq);
          return shooter && shooter.color === fireColor && pieceHasProjectile(sq);
        });
    for (const shooter of shooters) {
      for (const target of projectileLineSquares(shooter)) fireLineSquares.add(target);
    }
  }

  rows.forEach((rank, rowIndex) => {
    cols.forEach((file, colIndex) => {
      const square = squareAt(rank, file, size);
      const piece = (premovePreview ?? displayGame).get(square);
      const customIdentity = piece && !tutorialDemoGame
        ? (reviewing ? reviewCustomPieceAt(square)
          : premovePreview ? previewCustomPieceAt(premovePreview, square, piece) : customPieceAt(square))
        : null;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `square ${(rank + file) % 2 === 0 ? 'light' : 'dark'}`;
      button.dataset.square = square;
      button.setAttribute('role', 'gridcell');
      const isTutorialDestination = tutorialDemoLegalTargets.includes(square);
      const isLegalDestination = !tutorialDemoGame && !reviewing && legalTargets.includes(square);
      const isCaptureDestination = captureTargets.has(square);
      const isProjectileLine = !tutorialDemoGame && !reviewing && fireMode && fireLineSquares.has(square);
      const pieceDescription = piece ? `${piece.color === 'w' ? 'white' : 'black'} ${customIdentity?.name ?? piece.type}` : '';
      const destinationDescription = isTutorialDestination
        ? 'legal move destination'
        : isLegalDestination
          ? `legal ${isCaptureDestination ? 'capture' : 'move'} destination`
          : isProjectileLine
            ? 'projectile path'
            : '';
      button.setAttribute('aria-label', [square, pieceDescription, destinationDescription].filter(Boolean).join(', '));
      if (tutorialDemoHighlights.includes(square)) button.classList.add('tutorial-highlight');
      if (suggestedMove?.from === square) button.classList.add('suggested-from');
      if (suggestedMove?.to === square) button.classList.add('suggested-to');

      if (colIndex === 0) {
        const rankLabel = document.createElement('span');
        rankLabel.className = `coordinate rank-coordinate ${(rank + file) % 2 === 0 ? 'on-light' : 'on-dark'}`;
        rankLabel.textContent = String(size - rank);
        button.append(rankLabel);
      }
      if (rowIndex === size - 1) {
        const fileLabel = document.createElement('span');
        fileLabel.className = `coordinate file-coordinate ${(rank + file) % 2 === 0 ? 'on-light' : 'on-dark'}`;
        fileLabel.textContent = String.fromCharCode(97 + file);
        button.append(fileLabel);
      }
      const squareGrade = showShotGrade
        ? (showShotGrade.to === square ? showShotGrade.grade : null)
        : lastMoveTo === square ? boardGrade : null;
      if (squareGrade) button.classList.add('graded-move');
      if (lastMoveTo === square) button.classList.add('last-move');
      if (lastMoveFrom === square && reviewing) button.classList.add('review-from');
      if (selectedSquare === square) button.classList.add('selected');
      if (!tutorialDemoGame && !reviewing && infectedSquares.has(square)) button.classList.add('infected');
      if (!tutorialDemoGame && !reviewing && fireMode && piece && piece.color === fireColor && pieceHasProjectile(square)) button.classList.add('fire-ready');
      if (!tutorialDemoGame && !reviewing && fireMode && selectedSquare === square) button.classList.add('fire-source');
      if (!tutorialDemoGame && !reviewing && fireMode && selectedSquare
        && legalProjectileTargets(selectedSquare).has(square)) button.classList.add('projectile-target');
      if (premoveShot?.from === square || premoveQueue.some((move) => move.from === square)) button.classList.add('premove-from');
      if (premoveShot?.to === square || premoveQueue.some((move) => move.to === square)) button.classList.add('premove-to');
      if (currentCheck && checkedKingSquares.includes(square)) button.classList.add('in-check');
      if (isLegalDestination) {
        const target = document.createElement('span');
        target.className = piece || isCaptureDestination ? 'move-target capture-target' : 'move-target';
        button.append(target);
      }
      if (isProjectileLine) {
        const dot = document.createElement('span');
        dot.className = 'projectile-line-dot';
        dot.setAttribute('aria-hidden', 'true');
        button.append(dot);
      }
      if (squareGrade) {
        const gradeBadge = createGradeIcon(squareGrade, 'board-grade', 'png');
        gradeBadge.title = `${squareGrade.label}: ${squareGrade.description ?? ''}`.trim();
        button.append(gradeBadge);
      }
      if (piece) {
        button.append(createPieceElement(piece, customIdentity));
        if (!tutorialDemoGame && !reviewing && infectedSquares.has(square)) {
          const infectionBadge = document.createElement('span');
          infectionBadge.className = 'infection-badge';
          infectionBadge.setAttribute('aria-hidden', 'true');
          infectionBadge.textContent = '☣';
          button.append(infectionBadge);
        }
      }
      if (isTutorialDestination) {
        const destination = document.createElement('span');
        destination.className = `tutorial-legal-destination${tutorialDemoCaptureTargets.includes(square) ? ' tutorial-capture-destination' : ''}`;
        destination.setAttribute('aria-hidden', 'true');
        button.append(destination);
      }
      button.draggable = Boolean(!tutorialDemoGame && !reviewing && piece && piece.color === playerColor && !gameResult
        && (!aiThinking || premoveWindow));
      button.addEventListener('dragstart', (event) => {
        if (!button.draggable) return;
        selectedSquare = square;
        event.dataTransfer.setData('text/plain', square);
        event.dataTransfer.effectAllowed = 'move';
      });
      button.addEventListener('dragover', (event) => {
        if (selectedSquare) event.preventDefault();
      });
      button.addEventListener('drop', (event) => {
        event.preventDefault();
        const from = event.dataTransfer.getData('text/plain') || selectedSquare;
        const premoving = canQueuePremove();
        const candidate = (premoving ? getPremoveMoves(from) : getLegalMoves({ square: from }))
          .find((move) => move.to === square);
        if (!candidate) return;
        if (isPawnIdentity(from) && isPromotionSquare(square, game.get(from)?.color, promotionDefinitionAt(from))) askPromotion(from, square);
        else if (premoving) queuePremove(from, square);
        else playMove(from, square);
      });
      button.disabled = Boolean(tutorialDemoGame || (aiThinking && !premoveWindow)
        || gameOver || gameResult || (onlineMode && !onlineReady));
      if (!tutorialDemoGame) button.addEventListener('click', () => onSquareClick(square));
      boardElement.append(button);
    });
  });
  if (!tutorialDemoGame) {
    renderMoves();
    renderCapturedPieces();
    const fireButton = document.querySelector('#fire-projectile');
    const canFireHere = Boolean(selectedSquare && pieceHasProjectile(selectedSquare));
    const premoveFireWindow = canQueuePremove();
    fireButton.hidden = reviewing || customRules.projectiles?.enabled !== true
      || (!fireMode && !canFireHere && !anyOwnProjectilePiece());
    fireButton.setAttribute('aria-pressed', String(fireMode));
    fireButton.disabled = Boolean(reviewing || gameOver || gameResult
      || ((aiThinking || game.turn() !== playerColor) && !premoveFireWindow)
      || (onlineMode && (!onlineReady || onlineSpectating || (game.turn() !== playerColor && !premoveFireWindow)))
      || (!analysisMode && !puzzleMode && game.turn() !== playerColor && !premoveFireWindow)
      || (!canFireHere && !anyOwnProjectilePiece()));
  }
  renderBoardArrows();
  updateEvalBar();
}

function displayCenterForSquare(square, size) {
  const { file, rank } = squareCoordinates(square);
  const displayCol = flipped ? size - 1 - file : file;
  const displayRow = flipped ? rank - 1 : size - rank;
  return { x: displayCol + 0.5, y: displayRow + 0.5 };
}

function renderBoardArrows() {
  const size = (tutorialDemoGame || game).board().length;
  let overlay = boardElement.querySelector(':scope > .board-arrows');
  if (!overlay) {
    overlay = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    overlay.setAttribute('class', 'board-arrows');
    overlay.setAttribute('aria-hidden', 'true');
    boardElement.append(overlay);
  }
  overlay.setAttribute('viewBox', `0 0 ${size} ${size}`);
  overlay.replaceChildren();
  const arrows = [...drawnArrows];
  if (boardArrowDrag?.to && boardArrowDrag.to !== boardArrowDrag.from) {
    arrows.push({ from: boardArrowDrag.from, to: boardArrowDrag.to, preview: true });
  }
  if (!arrows.length) return;
  const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
  const marker = document.createElementNS('http://www.w3.org/2000/svg', 'marker');
  marker.setAttribute('id', 'board-drawn-arrowhead');
  marker.setAttribute('viewBox', '0 0 10 10');
  marker.setAttribute('markerWidth', '4');
  marker.setAttribute('markerHeight', '4');
  marker.setAttribute('markerUnits', 'strokeWidth');
  marker.setAttribute('refX', '9');
  marker.setAttribute('refY', '5');
  marker.setAttribute('orient', 'auto');
  const head = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  head.setAttribute('d', 'M0,0 L10,5 L0,10 Z');
  head.setAttribute('fill', '#d2ee72');
  marker.append(head);
  defs.append(marker);
  overlay.append(defs);
  for (const arrow of arrows) {
    if (arrow.from === arrow.to) continue;
    const from = displayCenterForSquare(arrow.from, size);
    const to = displayCenterForSquare(arrow.to, size);
    const shadow = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    shadow.setAttribute('class', 'board-arrow-shadow');
    shadow.setAttribute('x1', String(from.x));
    shadow.setAttribute('y1', String(from.y));
    shadow.setAttribute('x2', String(to.x));
    shadow.setAttribute('y2', String(to.y));
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('class', arrow.preview ? 'board-arrow-preview' : 'board-arrow-line');
    line.setAttribute('x1', String(from.x));
    line.setAttribute('y1', String(from.y));
    line.setAttribute('x2', String(to.x));
    line.setAttribute('y2', String(to.y));
    line.setAttribute('marker-end', 'url(#board-drawn-arrowhead)');
    overlay.append(shadow, line);
  }
}

function boardSquareFromPointer(event) {
  const rect = boardElement.getBoundingClientRect();
  const size = (tutorialDemoGame || game).board().length;
  const x = (event.clientX - rect.left) / rect.width;
  const y = (event.clientY - rect.top) / rect.height;
  if (x < 0 || x >= 1 || y < 0 || y >= 1) return '';
  const displayCol = Math.floor(x * size);
  const displayRow = Math.floor(y * size);
  const file = flipped ? size - 1 - displayCol : displayCol;
  const rank = flipped ? displayRow + 1 : size - displayRow;
  return squareForCoordinates(file, rank, size);
}

function finishBoardArrow(event) {
  if (!boardArrowDrag || event.pointerId !== boardArrowDrag.pointerId) return;
  const { from, to } = boardArrowDrag;
  boardArrowDrag = null;
  if (event.type !== 'pointercancel' && from && to) {
    if (from === to) {
      drawnArrows = [];
    } else {
      const index = drawnArrows.findIndex((arrow) => arrow.from === from && arrow.to === to);
      if (index >= 0) drawnArrows.splice(index, 1);
      else drawnArrows.push({ from, to });
    }
    arrowBoardFen = (tutorialDemoGame || game).fen();
  }
  renderBoardArrows();
}

boardElement.addEventListener('contextmenu', (event) => event.preventDefault());
boardElement.addEventListener('click', () => {
  if (reviewGame) exitMoveReview(true);
});
boardElement.addEventListener('pointerdown', (event) => {
  if (event.button === 0 && reviewGame) {
    exitMoveReview(true);
    return;
  }
  if (event.button !== 2 || tutorialDemoGame) return;
  const square = boardSquareFromPointer(event);
  if (!square) return;
  event.preventDefault();
  boardArrowDrag = { from: square, to: square, pointerId: event.pointerId };
  boardElement.setPointerCapture?.(event.pointerId);
  renderBoardArrows();
});
boardElement.addEventListener('pointermove', (event) => {
  if (!boardArrowDrag || event.pointerId !== boardArrowDrag.pointerId) return;
  const square = boardSquareFromPointer(event);
  if (!square || square === boardArrowDrag.to) return;
  boardArrowDrag.to = square;
  renderBoardArrows();
});
boardElement.addEventListener('pointerup', finishBoardArrow);
boardElement.addEventListener('pointercancel', finishBoardArrow);

function renderCapturedPieces() {
  const history = game.history({ verbose: true });
  const trays = [
    {
      selector: '#human-captured-pieces',
      capturer: playerColor,
      label: onlineSpectating ? (playerColor === 'w' ? 'White' : 'Black') : 'you',
    },
    {
      selector: '#opponent-captured-pieces',
      capturer: playerColor === 'w' ? 'b' : 'w',
      label: onlineSpectating ? (playerColor === 'w' ? 'Black' : 'White') : 'your opponent',
    },
  ];
  for (const { selector, capturer, label } of trays) {
    const tray = document.querySelector(selector);
    const captured = history
      .filter((move) => move.color === capturer && move.captured)
      .map((move) => ({ type: move.captured, color: move.color === 'w' ? 'b' : 'w' }));
    tray.replaceChildren();
    tray.hidden = captured.length === 0;
    if (!captured.length) continue;
    tray.setAttribute('aria-label', `${captured.length} ${captured.length === 1 ? 'piece' : 'pieces'} captured by ${label}`);
    for (const piece of captured) {
      tray.append(createPieceElement(piece, null, 'piece captured-piece'));
    }
  }
}

function isPromotionSquare(square, color) {
  const rank = Number(square.slice(square.match(/[0-9]/).index));
  const size = boardGrid().length;
  return rank === (color === 'w' ? size : 1);
}

function promotionDefinitionAt(square) {
  const definition = customPieceDefinition(customPieceBySquare.get(square));
  return definition?.studio ?? definition ?? null;
}

function isChessWarsRules(rules = customRules) {
  return Boolean(rules) && Number.isInteger(Number(rules.boardSize)) && Number(rules.boardSize) >= 6
    && Array.isArray(rules.customPieces) && rules.customPieces.length > 0
    && rules.customPieces.every((piece) => typeof piece?.id === 'string' && piece.id.startsWith('chaos-'));
}

function chessWarsModeForRules(rules = customRules) {
  if (!rules || typeof rules !== 'object') return null;
  if (typeof rules.warMode === 'string' && chessWarsModeById.has(rules.warMode)) {
    const mode = chessWarsModeById.get(rules.warMode);
    if (Number(rules.boardSize) === mode.boardSize) return mode;
  }
  const size = Number(rules.boardSize);
  const bySize = chessWarsModeByBoardSize.get(size);
  if (!bySize) return null;
  if (isChessWarsRules(rules)) return bySize;
  const activeMode = chessWarsModeById.get(normalizeChessTypeId(currentChessType));
  return activeMode && activeMode.boardSize === size ? activeMode : null;
}

function chessWarsPieceCapForRules(rules = customRules) {
  const mode = chessWarsModeForRules(rules);
  return mode ? mode.piecesPerSide : null;
}

function fenSidesWithinPieceCap(fen, cap) {
  if (!Number.isInteger(cap)) return true;
  try {
    const board = window.OpenboardPositionSetup.decodeFen(fen).board;
    const counts = { w: 0, b: 0 };
    for (const row of board) {
      for (const piece of row) {
        if (piece && counts[piece.color] !== undefined) counts[piece.color] += 1;
      }
    }
    return counts.w <= cap && counts.b <= cap;
  } catch (error) {
    return false;
  }
}

function customPieceDefinitionLimit(rules = customRules) {
  return isChessWarsRules(rules) ? 64 : 10;
}

function chaosCustomPromotionEnabled() {
  return isChessWarsRules(customRules);
}

function chaosPromotionDefinitions(color) {
  if (!chaosCustomPromotionEnabled()) return [];
  return customRules.customPieces.filter((definition) => definition
    && definition.studio
    && ['n', 'b', 'r', 'q'].includes(definition.replaces)
    && (definition.color === 'both' || definition.color === color));
}

function chaosPromotionDefinition(id, color) {
  if (!id || !chaosCustomPromotionEnabled()) return null;
  return chaosPromotionDefinitions(color).find((definition) => definition.id === id) ?? null;
}

function fileIndexOf(square) {
  let index = 0;
  for (const character of String(square).match(/^[a-z]+/)?.[0] ?? '') {
    index = index * 26 + character.charCodeAt(0) - 96;
  }
  return index - 1;
}

function squareCoordinates(square) {
  return { file: fileIndexOf(square), rank: Number(String(square).slice(String(square).match(/[0-9]/)?.index ?? 0)) };
}

function squareForCoordinates(file, rank, size = game.board().length) {
  if (file < 0 || rank < 1 || file >= size || rank > size) return '';
  return `${String.fromCharCode(97 + file)}${rank}`;
}

function adjacentSquares(square) {
  const { file, rank } = squareCoordinates(square);
  const squares = [];
  for (const dx of [-1, 0, 1]) {
    for (const dy of [-1, 0, 1]) {
      if (dx === 0 && dy === 0) continue;
      const neighbor = squareForCoordinates(file + dx, rank + dy);
      if (neighbor) squares.push(neighbor);
    }
  }
  return squares;
}

function pieceHasInfection(square) {
  const definition = customPieceDefinition(customPieceBySquare.get(square));
  return definition?.studio?.infection === true;
}

function hasInfectionPiece() {
  return customRules.customPieces.some((candidate) => candidate.studio?.infection === true);
}

function applyInfections(capturingColor, square) {
  if (!pieceHasInfection(square)) return [];
  const definition = customPieceDefinition(customPieceBySquare.get(square));
  const area = definition?.studio?.infectionArea;
  const neighbors = area === 'plus'
    ? orthogonalNeighbors(square)
    : area === 'diagonal' ? diagonalNeighbors(square) : adjacentSquares(square);
  const converted = [];
  for (const neighbor of neighbors) {
    const target = game.get(neighbor);
    if (!target || target.color === capturingColor || target.type === 'k') continue;
    game.remove(neighbor);
    game.put({ type: target.type, color: capturingColor }, neighbor);
    infectedSquares.add(neighbor);
    converted.push(neighbor);
  }
  return converted;
}

function pieceHasCrush(square) {
  const definition = customPieceDefinition(customPieceBySquare.get(square));
  return definition?.studio?.crush === true;
}

function hasCrushPiece() {
  return customRules.customPieces.some((candidate) => candidate.studio?.crush === true);
}

function orthogonalNeighbors(square) {
  const { file, rank } = squareCoordinates(square);
  const size = game.board().length;
  return [[1, 0], [-1, 0], [0, 1], [0, -1]]
    .map(([dx, dy]) => squareForCoordinates(file + dx, rank + dy, size))
    .filter(Boolean);
}

function diagonalNeighbors(square) {
  const { file, rank } = squareCoordinates(square);
  const size = game.board().length;
  return [[1, 1], [1, -1], [-1, 1], [-1, -1]]
    .map(([dx, dy]) => squareForCoordinates(file + dx, rank + dy, size))
    .filter(Boolean);
}

// Anvil slam: a capture destroys enemy pieces directly next to the victim on
// the same rank or file. Kings are never crushed.
function applyCrush(capturingColor, square) {
  const crushed = [];
  for (const neighbor of orthogonalNeighbors(square)) {
    const target = game.get(neighbor);
    if (!target || target.color === capturingColor || target.type === 'k') continue;
    game.remove(neighbor);
    if (typeof game.setCustomMovement === 'function') game.setCustomMovement(neighbor, null);
    customMovementBySquare.delete(neighbor);
    customPieceBySquare.delete(neighbor);
    crushed.push({ square: neighbor, type: target.type });
  }
  return crushed;
}

function restoreStudioMovements() {
  game.clearCustomMovements();
  for (const [square, id] of customPieceBySquare) {
    const definition = customPieceDefinition(id);
    if (definition?.studio) game.setCustomMovement(square, customStudioForEngine(definition));
  }
}

function pieceProjectileStudio(square) {
  const definition = customPieceDefinition(customPieceBySquare.get(square));
  return definition?.studio ?? null;
}

function pieceProjectileConfig(square) {
  return normalizeProjectileConfig(pieceProjectileStudio(square)?.projectile);
}

function pieceHasProjectile(square) {
  return customRules.projectiles?.enabled === true && Boolean(pieceProjectileConfig(square));
}

function projectileDirections(square) {
  const piece = game.get(square);
  const studio = pieceProjectileStudio(square);
  const config = pieceProjectileConfig(square);
  if (!piece || !studio || !config) return [];
  const directionList = [];
  const add = (dx, dy) => {
    const direction = {
      dx,
      dy: studio.mirror && piece.color === 'b' ? -dy : dy,
    };
    if (!directionList.some((entry) => entry.dx === direction.dx && entry.dy === direction.dy)) {
      directionList.push(direction);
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
      : studio.vectors.map((vector) => ({ ...vector, slide: studio.movementType === 'slide' }));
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
  return directionList;
}

function projectileRangeFor(square) {
  const config = pieceProjectileConfig(square);
  if (!config) return 0;
  const boardSize = game.board().length;
  return config.range === 0 ? boardSize : Math.max(1, Math.min(config.range, boardSize));
}

function projectileTargetSquares(square) {
  const targets = new Set();
  const piece = game.get(square);
  const config = pieceProjectileConfig(square);
  if (!piece || !config || !pieceHasProjectile(square)) return targets;
  const range = projectileRangeFor(square);
  const size = game.board().length;
  const { file, rank } = squareCoordinates(square);
  for (const direction of projectileDirections(square)) {
    for (let distance = 1; distance <= range; distance += 1) {
      const target = squareForCoordinates(file + direction.dx * distance, rank + direction.dy * distance, size);
      if (!target) break;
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

function projectileLineSquares(square) {
  const squares = new Set();
  const piece = game.get(square);
  const config = pieceProjectileConfig(square);
  if (!piece || !config || !pieceHasProjectile(square)) return squares;
  const range = projectileRangeFor(square);
  const size = game.board().length;
  const { file, rank } = squareCoordinates(square);
  for (const direction of projectileDirections(square)) {
    for (let distance = 1; distance <= range; distance += 1) {
      const target = squareForCoordinates(file + direction.dx * distance, rank + direction.dy * distance, size);
      if (!target) break;
      const occupant = game.get(target);
      if (!occupant) {
        squares.add(target);
        continue;
      }
      if (occupant.color === piece.color) {
        if (config.blocked) break;
        continue;
      }
      if (occupant.type === 'k') break;
      if (config.targets !== 'any' && occupant.type !== config.targets) {
        if (config.blocked) break;
        continue;
      }
      if (config.blocked) break;
    }
  }
  return squares;
}

let projectileAnimation = null;

function clearProjectileAnimation() {
  if (!projectileAnimation) return;
  projectileAnimation.bolt.remove();
  projectileAnimation.impact.remove();
  projectileAnimation = null;
}

function playProjectileAnimation(from, to, type) {
  clearProjectileAnimation();
  const source = boardElement.querySelector(`[data-square="${from}"]`);
  const destination = boardElement.querySelector(`[data-square="${to}"]`);
  if (!source || !destination) return;
  const boardRect = boardElement.getBoundingClientRect();
  const sourceRect = source.getBoundingClientRect();
  const destinationRect = destination.getBoundingClientRect();
  const bolt = document.createElement('span');
  bolt.className = `projectile-shot projectile-${type || 'bolt'}`;
  bolt.setAttribute('aria-hidden', 'true');
  bolt.style.left = `${sourceRect.left - boardRect.left + sourceRect.width / 2}px`;
  bolt.style.top = `${sourceRect.top - boardRect.top + sourceRect.height / 2}px`;
  bolt.style.setProperty('--shot-x', `${destinationRect.left - sourceRect.left}px`);
  bolt.style.setProperty('--shot-y', `${destinationRect.top - sourceRect.top}px`);
  const impact = document.createElement('span');
  impact.className = `projectile-impact projectile-${type || 'bolt'}`;
  impact.setAttribute('aria-hidden', 'true');
  impact.style.left = `${destinationRect.left - boardRect.left + destinationRect.width / 2}px`;
  impact.style.top = `${destinationRect.top - boardRect.top + destinationRect.height / 2}px`;
  boardElement.append(bolt, impact);
  projectileAnimation = { bolt, impact };
  window.setTimeout(clearProjectileAnimation, 720);
}

function anyOwnProjectilePiece() {
  const abilityColor = onlineMode || canQueuePremove() ? playerColor : game.turn();
  return [...customPieceBySquare.keys()].some((square) => {
    const piece = game.get(square);
    return piece?.color === abilityColor && pieceHasProjectile(square);
  });
}

function projectileShotIsSafe(from, to) {
  const shooter = game.get(from);
  if (!shooter) return false;
  const victim = game.remove(to);
  if (!victim) return false;
  const crushed = [];
  if (pieceHasCrush(from)) {
    for (const neighbor of orthogonalNeighbors(to)) {
      const target = game.get(neighbor);
      if (!target || target.color === shooter.color || target.type === 'k') continue;
      game.remove(neighbor);
      crushed.push({ square: neighbor, piece: target });
    }
  }
  const safe = !variantIsInCheck(shooter.color);
  for (const entry of crushed) {
    if (!game.get(entry.square)) game.put(entry.piece, entry.square);
  }
  game.put(victim, to);
  return safe;
}

function legalProjectileTargets(square) {
  const targets = projectileTargetSquares(square);
  const piece = game.get(square);
  if (!piece || piece.color !== game.turn()) return targets;
  const safe = new Set();
  for (const target of targets) {
    if (projectileShotIsSafe(square, target)) safe.add(target);
  }
  return safe;
}

function legalProjectileShots(color = game.turn()) {
  const shots = [];
  if (customRules.projectiles?.enabled !== true) return shots;
  for (const square of customPieceBySquare.keys()) {
    const piece = game.get(square);
    if (!piece || piece.color !== color || !pieceHasProjectile(square)) continue;
    for (const target of projectileTargetSquares(square)) {
      const victim = game.get(target);
      if (!victim || victim.color === color) continue;
      if (!projectileShotIsSafe(square, target)) continue;
      shots.push({ from: square, to: target, piece: piece.type, captured: victim.type, shot: true });
    }
  }
  return shots;
}

function projectileActionScore(shot) {
  const shooter = game.get(shot.from);
  const victim = game.get(shot.to);
  if (!shooter || !victim) return -Infinity;
  const movementSnapshot = new Map(customMovementBySquare);
  const pieceSnapshot = new Map(customPieceBySquare);
  const crushed = [];
  let crushedValue = 0;
  let score = -Infinity;
  try {
    game.remove(shot.to);
    if (typeof game.setCustomMovement === 'function') game.setCustomMovement(shot.to, null);
    customMovementBySquare.delete(shot.to);
    customPieceBySquare.delete(shot.to);
    if (pieceHasCrush(shot.from)) {
      for (const neighbor of orthogonalNeighbors(shot.to)) {
        const target = game.get(neighbor);
        if (!target || target.color === shooter.color || target.type === 'k') continue;
        crushed.push({ square: neighbor, piece: target });
        crushedValue += pieceValues[target.type] ?? 0;
        game.remove(neighbor);
        if (typeof game.setCustomMovement === 'function') game.setCustomMovement(neighbor, null);
        customMovementBySquare.delete(neighbor);
        customPieceBySquare.delete(neighbor);
      }
    }
    if (!variantIsInCheck(shooter.color)) {
      game.passTurn();
      legalMoveCache.clear();
      score = evaluateMaterialPosition();
      if (isCheck()) score += getLegalMoves().length ? 150 : 90000;
      if (typeof game.undoPassTurn === 'function') game.undoPassTurn();
      else game.passTurn();
    }
    if (Number.isFinite(score)) score += crushedValue;
  } finally {
    customMovementBySquare = movementSnapshot;
    customPieceBySquare = pieceSnapshot;
    if (game.get(shot.to) !== victim) {
      game.remove(shot.to);
      game.put(victim, shot.to);
    }
    for (const entry of crushed) {
      if (!game.get(entry.square)) game.put(entry.piece, entry.square);
    }
    restoreStudioMovements();
    legalMoveCache.clear();
  }
  return score;
}

function bestProjectileAction() {
  if (customRules.projectiles?.enabled !== true) return null;
  const sign = game.turn() === 'w' ? 1 : -1;
  let best = null;
  for (const shot of legalProjectileShots()) {
    const score = projectileActionScore(shot);
    if (!Number.isFinite(score)) continue;
    const weighted = score + (sign * 15);
    if (!best || sign * weighted > sign * best.score) best = { ...shot, score: weighted };
  }
  return best;
}

function shotImpactScore(shot) {
  const shooter = game.get(shot?.from);
  if (!shooter) return -Infinity;
  const victim = game.get(shot.to);
  if (!victim || victim.color === shooter.color) return -Infinity;
  let score = pieceValues[victim.type] ?? 0;
  const crushed = [];
  if (pieceHasCrush(shot.from)) {
    for (const neighbor of orthogonalNeighbors(shot.to)) {
      const target = game.get(neighbor);
      if (!target || target.color === shooter.color || target.type === 'k') continue;
      score += pieceValues[target.type] ?? 0;
      crushed.push({ square: neighbor, piece: target });
    }
  }
  game.remove(shot.to);
  for (const entry of crushed) game.remove(entry.square);
  const givesCheck = variantIsInCheck(shooter.color === 'w' ? 'b' : 'w');
  game.put(victim, shot.to);
  for (const entry of crushed) game.put(entry.piece, entry.square);
  legalMoveCache.clear();
  if (givesCheck) score += 40;
  return score;
}

function analyzeShotQuality(from, to) {
  const shooter = game.get(from);
  const victim = game.get(to);
  if (!shooter || !victim || victim.color === shooter.color) return null;
  const scores = [];
  for (const candidate of getLegalMoves()) {
    scores.push({
      key: `m:${candidate.from}${candidate.to}${candidate.promotion ?? ''}`,
      score: estimateMoveImpact(candidate, game.history().length + 1),
    });
  }
  for (const shot of legalProjectileShots(shooter.color)) {
    scores.push({ key: `s:${shot.from}${shot.to}`, score: shotImpactScore(shot) });
  }
  if (!scores.length) return null;
  scores.sort((left, right) => right.score - left.score);
  const chosenKey = `s:${from}${to}`;
  const bestScore = scores[0]?.score ?? 0;
  const nextBestScore = scores[1]?.score ?? bestScore;
  const chosenScore = scores.find((entry) => entry.key === chosenKey)?.score
    ?? shotImpactScore({ from, to });
  const loss = Math.max(0, bestScore - chosenScore);
  const lastShot = shotLog.at(-1);
  const previousGrade = lastShot && lastShot.ply === game.history().length && lastShot.grade
    ? lastShot.grade
    : moveInsights[game.history().length - 1]?.grade ?? null;
  const opponentBlundered = ['fumble', 'fatal', 'blindspot'].includes(previousGrade?.id ?? '');
  return {
    grade: window.OpenboardGameInsights.classifyMove({
      loss,
      bestGap: bestScore - nextBestScore,
      soundSacrifice: false,
      scoreBefore: bestScore,
      scoreAfter: chosenScore,
      secondBestScore: nextBestScore,
      isTopMove: loss <= 0.5,
      sacrifice: false,
      opponentBlundered,
      forcedMateAllowed: false,
    }),
    loss,
    fenBefore: game.fen(),
  };
}

function recordProjectileShot(from, to, capturedType, shooter, quality = null) {
  const definition = customRules.customPieces.find((piece) => piece.id === customPieceBySquare.get(from));
  const color = shooter?.color ?? game.turn();
  const side = color === 'b' ? 'Black' : 'White';
  const grade = quality?.grade ?? null;
  const name = definition?.name ?? 'Projectile';
  shotLog.push({
    ply: game.history().length,
    fen: game.fen(),
    pieceIds: Object.fromEntries(customPieceBySquare),
    color,
    from,
    to,
    captured: capturedType ?? '',
    pieceId: definition?.id ?? '',
    grade,
    detail: grade ? `Projectile shot. ${grade.description}` : '',
    shortLabel: `${name} ${from}→${to}${capturedType ? `×${String(capturedType).toUpperCase()}` : ''}`,
    label: `${side} ${name} fires ${from} → ${to}${capturedType ? `, removes ${String(capturedType).toUpperCase()}` : ''}`,
  });
}

function removeShotLogEntry(from, to) {
  for (let index = shotLog.length - 1; index >= 0; index -= 1) {
    if (shotLog[index].from === from && shotLog[index].to === to) {
      shotLog.splice(index, 1);
      return;
    }
  }
}

function performProjectileShot(from, to) {
  const shooter = game.get(from);
  const victim = game.get(to);
  if (!shooter || !victim || victim.color === shooter.color) return false;
  const shooterCrushes = pieceHasCrush(from);
  pushGameState({ type: 'shot', from, to, piece: shooter.type, captured: victim.type });
  game.remove(to);
  if (typeof game.setCustomMovement === 'function') game.setCustomMovement(to, null);
  customMovementBySquare.delete(to);
  customPieceBySquare.delete(to);
  const crushed = shooterCrushes ? applyCrush(shooter.color, to) : [];
  infectedSquares = new Set();
  game.passTurn();
  // The turn handoff is also the clock handoff: stop charging the shooter now.
  lastClockTick = Date.now();
  legalMoveCache.clear();
  return { crushed };
}

function fireProjectile(from, to) {
  if (onlineSpectating || gameResult) return false;
  if (!analysisMode && (aiThinking || game.turn() !== playerColor)) return false;
  if (onlineMode && (!onlineReady || onlineSocket?.readyState !== WebSocket.OPEN || game.turn() !== playerColor)) return false;
  if (!pieceHasProjectile(from)) return false;
  if (!projectileTargetSquares(from).has(to)) return false;
  const victim = game.get(to);
  const shooter = game.get(from);
  if (!victim || !shooter || shooter.color !== game.turn() || victim.color === shooter.color) return false;
  if (!projectileShotIsSafe(from, to)) {
    gameMessage.textContent = 'You are in check. That shot does not stop the check. Move your king, block the attack, or capture the attacker.';
    return false;
  }
  const projectileType = pieceProjectileConfig(from)?.type ?? 'bolt';
  const shotQuality = analyzeShotQuality(from, to);
  const shotResult = performProjectileShot(from, to);
  if (!shotResult) return false;
  recordProjectileShot(from, to, victim.type, shooter, shotQuality);
  fireMode = false;
  selectedSquare = null;
  if (!applyingPremove) premoveQueue = [];
  premoveShot = null;
  legalTargets = [];
  if (onlineMode) onlineSocket.send(JSON.stringify({ type: 'shot', from, to }));
  playSound('capture');
  if (!onlineMode && !analysisMode) ensureActiveBotSession();
  updateGameState();
  if (!onlineMode && activeBotSessionId) {
    noteBotAction({ type: 'shot', from, to, piece: shooter.type, captured: victim.type });
    persistActiveBotSession();
  }
  const slamNote = shotResult.crushed?.length
    ? ` Slam! The Anvil crushed ${shotResult.crushed.length} enemy piece${shotResult.crushed.length === 1 ? '' : 's'} next to ${to}.`
    : '';
  const note = `Projectile fired at ${to}. The ${victim.color === 'w' ? 'white' : 'black'} ${String(victim.type).toUpperCase()} was removed.${slamNote}`;
  if (!onlineMode && !analysisMode && startBotTurn(note)) {
    playProjectileAnimation(from, to, projectileType);
    return true;
  }
  gameMessage.textContent = note;
  renderBoard();
  playProjectileAnimation(from, to, projectileType);
  return true;
}

function botFireProjectile(action) {
  if (!action || !pieceHasProjectile(action.from)) return false;
  if (!projectileTargetSquares(action.from).has(action.to)) return false;
  const shooter = game.get(action.from);
  const victim = game.get(action.to);
  if (!shooter || !victim || shooter.color !== game.turn() || victim.color === shooter.color) return false;
  if (!analysisMode && game.turn() === playerColor) return false;
  const projectileType = pieceProjectileConfig(action.from)?.type ?? 'bolt';
  const shotQuality = analyzeShotQuality(action.from, action.to);
  const shotResult = performProjectileShot(action.from, action.to);
  if (!shotResult) return false;
  recordProjectileShot(action.from, action.to, victim.type, shooter, shotQuality);
  fireMode = false;
  selectedSquare = null;
  legalTargets = [];
  playSound('capture');
  const slamNote = shotResult.crushed?.length
    ? ` Its slam also crushed ${shotResult.crushed.length} enemy piece${shotResult.crushed.length === 1 ? '' : 's'} next to ${action.to}.`
    : '';
  noteBotAction({ type: 'shot', from: action.from, to: action.to, piece: shooter.type, captured: victim.type });
  finishBotTurn(`The engine fired a ${projectileType} projectile at ${action.to} and removed your ${String(victim.type).toUpperCase()}.${slamNote}`);
  playProjectileAnimation(action.from, action.to, projectileType);
  return true;
}

function clearMoveReview() {
  reviewPly = null;
  reviewShot = null;
  reviewGame = null;
  reviewLastMove = null;
}

function positionForReviewPly(ply) {
  const snapshot = gamePositionSnapshots[ply];
  if (snapshot?.fen) return snapshot.fen;
  if (activeBoardSize === 8 && typeof Chess !== 'undefined') {
    try {
      const replay = new Chess(activeInitialFen || standardStartingFen);
      for (const san of game.history().slice(0, ply)) replay.move(san);
      return replay.fen();
    } catch (error) {
      return '';
    }
  }
  return '';
}

function exitMoveReview(fromUser = false) {
  if (!reviewGame && reviewPly === null && reviewShot === null) return;
  clearMoveReview();
  reviewExitAt = fromUser ? performance.now() : 0;
  updateGameState();
  renderBoard();
  updateCatBubbleVisibility();
}

function enterMoveReview(ply) {
  const history = game.history({ verbose: true });
  if (!Number.isInteger(ply) || ply < 1 || ply >= history.length) {
    exitMoveReview(true);
    return;
  }
  if (!reviewShot && reviewPly === ply) {
    exitMoveReview(true);
    return;
  }
  const fen = positionForReviewPly(ply);
  if (!fen) return;
  let board;
  try {
    if (activeBoardSize === 8) {
      board = new Chess(fen);
    } else {
      board = new window.OpenboardLargeChess(activeBoardSize);
      if (!board.load(fen)) return;
    }
  } catch (error) {
    console.error('Could not open the reviewed position:', error);
    return;
  }
  reviewPly = ply;
  reviewShot = null;
  reviewGame = board;
  updateCatBubbleVisibility();
  const last = history[ply - 1];
  reviewLastMove = last ? { from: last.from, to: last.to } : null;
  selectedSquare = null;
  legalTargets = [];
  drawnArrows = [];
  boardArrowDrag = null;
  arrowBoardFen = '';
  fireMode = false;
  if (!gameResult) {
    gameMessage.textContent = `Reviewing move ${Math.ceil(ply / 2)}${ply % 2 ? '.' : '…'} ${last?.san ?? ''}. Click the board or make a move to return to the game.`;
  }
  renderBoard();
}

function enterShotReview(shot) {
  if (!shot) return;
  const latestAction = shotLog.at(-1) === shot && shot.ply === game.history().length;
  if (reviewShot === shot || latestAction) {
    exitMoveReview(true);
    return;
  }
  if (!shot.fen) return;
  let board;
  try {
    if (activeBoardSize === 8) {
      board = new Chess(shot.fen);
    } else {
      board = new window.OpenboardLargeChess(activeBoardSize);
      if (!board.load(shot.fen)) return;
    }
  } catch (error) {
    console.error('Could not open the reviewed projectile position:', error);
    return;
  }
  reviewPly = shot.ply;
  reviewShot = shot;
  updateCatBubbleVisibility();
  reviewGame = board;
  reviewLastMove = { from: shot.from, to: shot.to };
  selectedSquare = null;
  legalTargets = [];
  drawnArrows = [];
  boardArrowDrag = null;
  arrowBoardFen = '';
  fireMode = false;
  if (!gameResult) {
    gameMessage.textContent = `Reviewing ${shot.color === 'w' ? 'White' : 'Black'} projectile shot ${shot.from} → ${shot.to}. Click the board or make a move to return to the game.`;
  }
  renderBoard();
}

function renderShotCell(shot) {
  const cell = document.createElement('button');
  cell.type = 'button';
  cell.className = 'move-cell shot-cell';
  cell.title = shot.label;
  cell.setAttribute('aria-label', `Review the position after this projectile shot. ${shot.label ?? shot.shortLabel ?? ''}`);
  if (reviewShot === shot) {
    cell.classList.add('reviewing');
    cell.setAttribute('aria-pressed', 'true');
  }
  cell.addEventListener('click', () => enterShotReview(shot));
  const san = document.createElement('span');
  san.className = 'move-san shot-san';
  san.textContent = `◎ ${shot.shortLabel ?? shot.label}`;
  cell.append(san);
  if (shot.grade) {
    const badge = document.createElement('span');
    badge.className = `move-grade move-grade-${shot.grade.label.toLowerCase().replaceAll(' ', '-')}`;
    badge.title = shot.detail || shot.grade.description || '';
    badge.append(createGradeIcon(shot.grade, 'move-grade-icon'));
    const label = document.createElement('span');
    label.textContent = shot.grade.label;
    badge.append(label);
    cell.append(badge);
  }
  return cell;
}

function renderMoves() {
  let history = game.history();
  const verboseHistory = game.history({ verbose: true });
  if (!reviewShot && reviewPly !== null && reviewPly >= history.length) clearMoveReview();
  history = game.history();
  const totalActions = history.length + shotLog.length;
  document.querySelector('#move-count').textContent = `${totalActions} ${totalActions === 1 ? 'move' : 'moves'}`;
  updateGameInsights(history);
  if (!totalActions) {
    moveListElement.innerHTML = '<div class="empty-moves">Moves will appear here as you play.</div>';
    return;
  }
  const previousScrollTop = moveListElement.scrollTop;
  moveListElement.replaceChildren();
  const shotsByPly = new Map();
  for (const shot of shotLog) {
    if (!shotsByPly.has(shot.ply)) shotsByPly.set(shot.ply, []);
    shotsByPly.get(shot.ply).push(shot);
  }
  const actions = [];
  for (let ply = 0; ply <= history.length; ply += 1) {
    for (const shot of shotsByPly.get(ply) ?? []) {
      actions.push({ type: 'shot', color: shot.color, shot });
    }
    if (ply < history.length) {
      const color = verboseHistory[ply]?.color ?? (ply % 2 === 0 ? 'w' : 'b');
      actions.push({ type: 'move', color, ply });
    }
  }
  const rows = [];
  for (const action of actions) {
    let row = rows.at(-1);
    if (!row || (action.color === 'w' && (row.white || row.black)) || (action.color === 'b' && row.black)) {
      row = { number: rows.length + 1, white: null, black: null };
      rows.push(row);
    }
    if (action.color === 'w') row.white = action;
    else row.black = action;
  }
  const latestAction = actions.at(-1);
  for (const rowInfo of rows) {
    const row = document.createElement('div');
    row.className = 'move-row';
    const number = document.createElement('span');
    number.className = 'move-number';
    number.textContent = `${rowInfo.number}.`;
    const white = rowInfo.white
      ? (rowInfo.white.type === 'shot' ? renderShotCell(rowInfo.white.shot) : renderMoveCell(history, verboseHistory, rowInfo.white.ply))
      : document.createElement('span');
    const black = rowInfo.black
      ? (rowInfo.black.type === 'shot' ? renderShotCell(rowInfo.black.shot) : renderMoveCell(history, verboseHistory, rowInfo.black.ply))
      : document.createElement('span');
    if (rowInfo.white === latestAction) white.classList.add('latest-move');
    if (rowInfo.black === latestAction) black.classList.add('latest-move');
    row.append(number, white, black);
    moveListElement.append(row);
  }
  moveListElement.scrollTop = reviewPly !== null || reviewShot ? previousScrollTop : moveListElement.scrollHeight;
}

function gradeIconUrl(label, format = 'svg') {
  const name = String(label).toLowerCase().replace(/[^a-z]/g, '');
  const folder = format === 'png' ? 'png' : 'svg';
  const extension = format === 'png' ? 'png' : 'svg';
  return new URL(`./Classifications/${folder}/${name}.${extension}`, document.baseURI).href;
}

function createGradeIcon(grade, className, format = 'svg') {
  const badge = document.createElement('span');
  badge.className = className;
  const icon = document.createElement('img');
  const svgSource = gradeIconUrl(grade.label, 'svg');
  icon.src = format === 'png' ? gradeIconUrl(grade.label, 'png') : svgSource;
  if (format === 'png') {
    icon.addEventListener('error', () => {
      if (icon.src !== svgSource) icon.src = svgSource;
    }, { once: true });
  }
  icon.alt = '';
  icon.setAttribute('aria-hidden', 'true');
  badge.append(icon);
  return badge;
}

function isBlunderGrade(grade) {
  return ['fumble', 'fatal', 'blindspot'].includes(grade?.id ?? '');
}

function moveGradeFor(history, verboseHistory, ply) {
  const context = window.OpenboardGameInsights.getMoveContext(history, ply, verboseHistory[ply]);
  const annotation = moveInsights[ply];
  // A book move that loses the game is still a blunder, so the blunder grade wins.
  if (context.book && !isBlunderGrade(annotation?.grade)) {
    return {
      grade: { label: 'Book', icon: '📖', description: context.bookTheme ?? 'A recognized move in a standard opening line.' },
      detail: annotation?.detail ?? context.bookTheme ?? 'A recognized move in a standard opening line.',
    };
  }
  return { grade: annotation?.grade ?? null, detail: annotation?.detail ?? annotation?.grade?.description ?? '' };
}

function renderMoveCell(history, verboseHistory, ply) {
  if (!history[ply]) return document.createElement('span');
  const cell = document.createElement('button');
  cell.type = 'button';
  cell.className = 'move-cell';
  cell.setAttribute('aria-label', `Review the position after move ${Math.ceil((ply + 1) / 2)}. ${history[ply]}`);
  if (!reviewShot && reviewPly === ply + 1) {
    cell.classList.add('reviewing');
    cell.setAttribute('aria-pressed', 'true');
  }
  cell.addEventListener('click', () => enterMoveReview(ply + 1));
  const san = document.createElement('span');
  san.className = 'move-san';
  san.textContent = history[ply];
  cell.append(san);
  const { grade, detail } = moveGradeFor(history, verboseHistory, ply);
  if (!grade) return cell;
  const badge = document.createElement('span');
  badge.className = `move-grade move-grade-${grade.label.toLowerCase().replaceAll(' ', '-')}`;
  badge.title = detail;
  badge.append(createGradeIcon(grade, 'move-grade-icon'));
  const label = document.createElement('span');
  label.textContent = grade.label;
  badge.append(label);
  cell.append(badge);
  return cell;
}

function updateGameInsights(history = game.history()) {
  const opening = window.OpenboardGameInsights.openingForHistory(history);
  const openingName = opening?.name ?? 'Opening not identified';
  const openingTheme = opening?.theme
    ?? 'Play a few moves to identify the opening and explain each side’s plan.';
  document.querySelector('#opening-name').textContent = openingName;
  document.querySelector('#opening-theme').textContent = openingTheme;
  const latestShot = shotLog.at(-1);
  const latest = moveInsights[history.length - 1];
  const latestElement = document.querySelector('#latest-move-insight');
  if (latestShot && latestShot.ply === history.length) {
    latestElement.textContent = `${latestShot.color === 'w' ? 'White' : 'Black'} · ${latestShot.shortLabel ?? latestShot.label}: ${latestShot.grade?.icon ?? ''} ${latestShot.grade?.label ?? 'Shot'}${latestShot.detail ? ` — ${latestShot.detail}` : ''}`;
  } else if (!latest) {
    latestElement.textContent = history.length
      ? 'This position came from a loaded game; make a move to see quick feedback.'
      : 'Move feedback appears here after each move.';
  } else {
    latestElement.textContent = `${latest.color === 'w' ? 'White' : 'Black'} · ${latest.san}: ${latest.grade?.icon ?? ''} ${latest.grade?.label ?? 'Move'}${latest.detail ? ` — ${latest.detail}` : ''}`;
  }
  document.querySelector('#opening-notes-name').textContent = openingName;
  document.querySelector('#opening-notes-theme').textContent = openingTheme;
  document.querySelector('#opening-notes-latest').textContent = latestElement.textContent;
}

function isStandardQualitySearch() {
  if (activeBoardSize !== 8 || typeof Chess === 'undefined') return false;
  if (customRules.customPieces?.length || customRules.projectiles?.enabled === true) return false;
  if (customMovementBySquare.size || customPieceBySquare.size) return false;
  return JSON.stringify(customRules.pieceMovements) === JSON.stringify(defaultCustomRules.pieceMovements);
}

let qualityNodes = 0;
const qualityNodeBudget = 60000;

function qualityEvaluate(shadow) {
  if (shadow.in_checkmate()) return shadow.turn() === 'w' ? -100000 : 100000;
  if (shadow.in_stalemate() || shadow.in_draw()) return 0;
  let score = 0;
  const board = shadow.board();
  for (let row = 0; row < 8; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      const piece = board[row][col];
      if (!piece) continue;
      const sign = piece.color === 'w' ? 1 : -1;
      const advancement = piece.color === 'w' ? 6 - row : row - 1;
      const center = 7 - Math.abs(3.5 - row) - Math.abs(3.5 - col);
      let positional = 0;
      if (piece.type === 'p') positional = advancement * 7;
      if (piece.type === 'n' || piece.type === 'b') positional = center * 4;
      if (piece.type === 'k') positional = center * 2;
      score += sign * (pieceValues[piece.type] + positional);
    }
  }
  return score;
}

function qualityOrderMoves(moves) {
  return moves.sort((a, b) => {
    const aValue = a.captured ? pieceValues[a.captured] * 10 - pieceValues[a.piece] : 0;
    const bValue = b.captured ? pieceValues[b.captured] * 10 - pieceValues[b.piece] : 0;
    return bValue - aValue;
  });
}

// Look at captures and check replies so a hanging piece or a missed capture
// counts against the move. This keeps the quick grades from calling sound
// moves blunders.
function qualityQuiescence(shadow, alpha, beta, depth) {
  qualityNodes += 1;
  if (shadow.in_checkmate()) return -100000 - depth;
  if (shadow.in_stalemate() || shadow.in_draw()) return 0;
  const inCheck = shadow.in_check();
  const standPat = qualityEvaluate(shadow) * (shadow.turn() === 'w' ? 1 : -1);
  if (!inCheck) {
    if (standPat >= beta) return beta;
    if (standPat > alpha) alpha = standPat;
    if (depth <= 0 || qualityNodes >= qualityNodeBudget) return alpha;
  } else if (depth <= 0 || qualityNodes >= qualityNodeBudget) {
    return standPat;
  }
  const moves = qualityOrderMoves(shadow.moves({ verbose: true })
    .filter((candidate) => inCheck || candidate.captured || candidate.promotion));
  for (const candidate of moves) {
    if (qualityNodes >= qualityNodeBudget) break;
    shadow.move(candidate);
    const score = -qualityQuiescence(shadow, -beta, -alpha, depth - 1);
    shadow.undo();
    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }
  return alpha;
}

function standardQualityScores(candidates) {
  const shadow = new Chess(game.fen());
  const scores = new Map();
  qualityNodes = 0;
  for (const candidate of candidates) {
    const move = { from: candidate.from, to: candidate.to };
    if (candidate.promotion) move.promotion = candidate.promotion;
    let applied = null;
    try {
      applied = shadow.move(move);
    } catch (error) {
      applied = null;
    }
    if (!applied) continue;
    const score = -qualityQuiescence(shadow, -Infinity, Infinity, 2);
    shadow.undo();
    scores.set(`${candidate.from}${candidate.to}${candidate.promotion ?? ''}`, score);
  }
  return scores;
}

function isMaterialSacrifice(move) {
  const piece = game.get(move.from);
  if (!piece) return false;
  let captured = game.get(move.to);
  if (!captured && piece.type === 'p' && move.from[0] !== move.to[0]) {
    captured = game.get(`${move.to[0]}${move.from[1]}`);
  }
  const movedValue = pieceValues[piece.type] ?? 0;
  const capturedValue = captured ? (pieceValues[captured.type] ?? 0) : 0;
  if (movedValue <= capturedValue) return false;
  if (typeof Chess === 'undefined') return false;
  try {
    const shadow = new Chess(game.fen());
    const request = { from: move.from, to: move.to };
    if (move.promotion) request.promotion = move.promotion;
    if (!shadow.move(request)) return false;
    return shadow.moves({ verbose: true })
      .some((reply) => reply.captured && reply.to === move.to);
  } catch (error) {
    return false;
  }
}

function analyzeMoveQuality(move) {
  const fenBefore = game.fen();
  const candidates = getLegalMoves();
  if (!candidates.length) return null;
  const chosen = candidates.find((candidate) => candidate.from === move.from
    && candidate.to === move.to
    && (candidate.promotion ?? 'q') === (move.promotion ?? 'q'));
  if (!chosen) return null;
  const chosenKey = `${chosen.from}${chosen.to}${chosen.promotion ?? ''}`;
  let scores = null;
  if (isStandardQualitySearch()) {
    try {
      const scoreMap = standardQualityScores(candidates);
      if (scoreMap.size) {
        scores = candidates
          .map((candidate) => ({
            key: `${candidate.from}${candidate.to}${candidate.promotion ?? ''}`,
            score: scoreMap.get(`${candidate.from}${candidate.to}${candidate.promotion ?? ''}`),
          }))
          .filter((entry) => Number.isFinite(entry.score));
      }
    } catch (error) {
      console.error('Could not run the quick move review:', error);
      scores = null;
    }
  }
  if (!scores?.length) {
    scores = candidates.map((candidate) => ({
      key: `${candidate.from}${candidate.to}${candidate.promotion ?? ''}`,
      score: estimateMoveImpact(candidate, game.history().length + 1),
    }));
  }
  scores.sort((left, right) => right.score - left.score);
  const bestScore = scores[0]?.score ?? 0;
  const nextBestScore = scores[1]?.score ?? bestScore;
  const chosenScore = scores.find((entry) => entry.key === chosenKey)?.score ?? bestScore;
  const loss = Math.max(0, bestScore - chosenScore);
  const lastShot = shotLog.at(-1);
  const previousGrade = lastShot && lastShot.ply === game.history().length && lastShot.grade
    ? lastShot.grade
    : moveInsights[game.history().length - 1]?.grade ?? null;
  const opponentBlundered = ['fumble', 'fatal', 'blindspot'].includes(previousGrade?.id ?? '');
  return {
    grade: window.OpenboardGameInsights.classifyMove({
      loss,
      bestGap: bestScore - nextBestScore,
      soundSacrifice: false,
      scoreBefore: bestScore,
      scoreAfter: chosenScore,
      secondBestScore: nextBestScore,
      isTopMove: loss <= 0.5,
      sacrifice: isMaterialSacrifice(move),
      opponentBlundered,
      forcedMateAllowed: chosenScore <= -99000,
    }),
    loss,
    fenBefore,
  };
}

function estimateMoveImpact(move, plyCount) {
  const piece = game.get(move.from);
  const promotion = move.promotion ? { type: move.promotion, color: piece.color } : piece;
  const capturedSquare = move.flags.includes('e') ? enPassantCapturedSquare(move) : move.to;
  const capturedPiece = game.get(capturedSquare);
  const materialAndPositionChange = piecePositionValue(promotion, move.to, plyCount, move.promotion ? null : move.from)
    - piecePositionValue(piece, move.from, plyCount - 1)
    + (capturedPiece ? pieceValues[capturedPiece.type] : 0);
  const checkBonus = move.san?.includes('+') || move.san?.includes('#') ? 40 : 0;
  return materialAndPositionChange + checkBonus;
}

function recordMoveInsight(move, quality) {
  const history = game.history();
  const ply = history.length - 1;
  const context = window.OpenboardGameInsights.getMoveContext(history, ply, move);
  const checkmate = isCheckmate();
  const checkmateGrade = { id: 'apex', label: 'Apex', icon: '★', description: 'Checkmate. This move wins the game at once.' };
  // Do not label a blunder as book just because it matches an opening line.
  const book = context.book && !isBlunderGrade(quality?.grade);
  const grade = checkmate
    ? checkmateGrade
    : book
      ? { label: 'Book', icon: '📖', description: context.bookTheme ?? 'A recognized move in a standard opening line.' }
      : quality?.grade ?? null;
  const detail = checkmate
    ? 'Checkmate. This move wins the game at once.'
    : book
      ? `${context.bookName}: ${context.bookTheme}`
      : `${context.theme.replace(/[.!?]+$/, '')}. ${grade?.description ?? 'No quick estimate is available for this move.'}`;
  moveInsights[ply] = {
    color: move.color,
    san: move.san,
    grade,
    detail,
    theme: context.theme,
    ...(checkmate ? { evalWhite: move.color === 'w' ? 100000 : -100000 } : {}),
  };
  if (!checkmate && !book && quality?.fenBefore && isStandardQualitySearch()) {
    scheduleStockfishGrade({
      ply,
      fenBefore: quality.fenBefore,
      move: { from: move.from, to: move.to, promotion: move.promotion ?? null },
      generation: insightGeneration,
    });
  }
}

// Stockfish move review. The quick local grade shows first, then a real engine
// search replaces it with a proper grade. This makes Apex mean the best move.
const GRADE_SEARCH_DEPTH = 12;
const GRADE_SEARCH_MOVETIME = 450;
const GRADE_MULTIPV = 5;
const GRADE_IDLE_MS = 20000;
const GRADE_MAX_PENDING = 6;

let gradeEngine = null;
let gradeQueue = Promise.resolve();
let gradePending = 0;
let gradeIdleTimer = 0;
let insightGeneration = 0;

function resetMoveInsights() {
  insightGeneration += 1;
  moveInsights = [];
}

function stopGradeEngine() {
  if (gradeIdleTimer) {
    window.clearTimeout(gradeIdleTimer);
    gradeIdleTimer = 0;
  }
  if (gradeEngine) {
    try {
      gradeEngine.worker.terminate();
    } catch (error) {
      console.error('Could not stop the move review engine:', error);
    }
    gradeEngine = null;
  }
}

function scheduleGradeEngineStop() {
  if (gradeIdleTimer) window.clearTimeout(gradeIdleTimer);
  gradeIdleTimer = window.setTimeout(() => {
    gradeIdleTimer = 0;
    if (gradePending === 0) stopGradeEngine();
  }, GRADE_IDLE_MS);
}

function getGradeEngine() {
  if (gradeEngine) return gradeEngine;
  const worker = new Worker(new URL('./stockfish/stockfish-19-single.js', document.baseURI));
  const engine = { worker, ready: null, onLine: null };
  engine.ready = new Promise((resolve, reject) => {
    let ready = false;
    worker.onmessage = ({ data }) => {
      const line = String(data).trim();
      if (!ready) {
        if (line === 'uciok') {
          worker.postMessage('setoption name Threads value 1');
          worker.postMessage('setoption name Hash value 16');
          worker.postMessage(`setoption name MultiPV value ${GRADE_MULTIPV}`);
          worker.postMessage('isready');
        } else if (line === 'readyok') {
          ready = true;
          resolve();
        }
        return;
      }
      if (engine.onLine) engine.onLine(line);
    };
    worker.onerror = (error) => {
      if (gradeEngine === engine) gradeEngine = null;
      reject(error);
    };
  });
  engine.ready.catch(() => {});
  gradeEngine = engine;
  worker.postMessage('uci');
  return engine;
}

function runGradeSearch(engine, fen) {
  return new Promise((resolve, reject) => {
    const lines = new Map();
    let settled = false;
    let timer = 0;
    const orderedLines = () => [...lines.entries()]
      .sort((left, right) => left[0] - right[0])
      .map(([, entry]) => entry);
    const finish = (value) => {
      if (settled) return;
      settled = true;
      engine.onLine = null;
      window.clearTimeout(timer);
      resolve(value);
    };
    timer = window.setTimeout(() => {
      if (settled) return;
      try {
        engine.worker.terminate();
      } catch (error) {
        // The worker may already be gone.
      }
      if (gradeEngine === engine) gradeEngine = null;
      finish({ lines: orderedLines() });
    }, GRADE_SEARCH_MOVETIME + 5000);
    engine.onLine = (line) => {
      if (line.startsWith('info ')) {
        const depthMatch = line.match(/\bdepth (\d+)\b/);
        const multipvMatch = line.match(/\bmultipv (\d+)\b/);
        const scoreMatch = line.match(/\bscore (cp|mate) (-?\d+)\b/);
        const pvMatch = line.match(/\bpv (\S+)/);
        if (!depthMatch || !scoreMatch || !pvMatch || /\b(lowerbound|upperbound)\b/.test(line)) return;
        lines.set(Number(multipvMatch?.[1] ?? 1), {
          depth: Number(depthMatch[1]),
          scoreType: scoreMatch[1],
          scoreValue: Number(scoreMatch[2]),
          uci: pvMatch[1],
        });
        return;
      }
      const bestMove = line.match(/^bestmove (\S+)/);
      if (bestMove) finish({ bestMove: bestMove[1], lines: orderedLines() });
    };
    try {
      engine.worker.postMessage(`position fen ${fen}`);
      engine.worker.postMessage(`go depth ${GRADE_SEARCH_DEPTH} movetime ${GRADE_SEARCH_MOVETIME}`);
    } catch (error) {
      window.clearTimeout(timer);
      engine.onLine = null;
      reject(error);
    }
  });
}

function gradeScoreValue(line) {
  if (!line) return null;
  if (line.scoreType === 'mate') {
    return line.scoreValue > 0
      ? 100000 - line.scoreValue * 100
      : -100000 + Math.abs(line.scoreValue) * 100;
  }
  return line.scoreValue;
}

function isSacrificeInFen(fen, move) {
  try {
    const chess = new Chess(fen);
    const piece = chess.get(move.from);
    if (!piece) return false;
    let captured = chess.get(move.to);
    if (!captured && piece.type === 'p' && move.from[0] !== move.to[0]) {
      captured = chess.get(`${move.to[0]}${move.from[1]}`);
    }
    const movedValue = pieceValues[piece.type] ?? 0;
    const capturedValue = captured ? (pieceValues[captured.type] ?? 0) : 0;
    if (movedValue <= capturedValue) return false;
    const request = { from: move.from, to: move.to };
    if (move.promotion) request.promotion = move.promotion;
    if (!chess.move(request)) return false;
    return chess.moves({ verbose: true }).some((reply) => reply.captured && reply.to === move.to);
  } catch (error) {
    return false;
  }
}

async function gradeMoveWithStockfish(engine, { ply, fenBefore, move, generation }) {
  const beforeChess = new Chess(fenBefore);
  const uci = `${move.from}${move.to}${move.promotion ?? ''}`;
  const applied = beforeChess.move({ from: move.from, to: move.to, promotion: move.promotion ?? 'q' });
  if (!applied) return;
  const fenAfter = beforeChess.fen();
  const beforeResult = await runGradeSearch(engine, fenBefore);
  const bestLine = beforeResult.lines[0];
  const bestScore = gradeScoreValue(bestLine);
  if (!Number.isFinite(bestScore)) return;
  const secondBestScore = beforeResult.lines[1] ? gradeScoreValue(beforeResult.lines[1]) : null;
  const chosenLine = beforeResult.lines.find((line) => line.uci === uci);
  let scoreAfter;
  if (chosenLine) {
    scoreAfter = gradeScoreValue(chosenLine);
  } else {
    const afterChess = new Chess(fenAfter);
    if (afterChess.in_checkmate()) scoreAfter = 100000;
    else if (afterChess.in_stalemate() || afterChess.in_draw()) scoreAfter = 0;
    else {
      const afterResult = await runGradeSearch(engine, fenAfter);
      const replyLine = afterResult.lines[0];
      const replyScore = gradeScoreValue(replyLine);
      if (!Number.isFinite(replyScore)) return;
      scoreAfter = -replyScore;
    }
  }
  if (!Number.isFinite(scoreAfter)) return;
  if (generation !== insightGeneration) return;
  if (game.history()[ply] !== applied.san) return;
  const loss = Math.max(0, bestScore - scoreAfter);
  const previousGrade = moveInsights[ply - 1]?.grade ?? null;
  const opponentBlundered = ['fumble', 'fatal', 'blindspot'].includes(previousGrade?.id ?? '');
  const grade = window.OpenboardGameInsights.classifyMove({
    loss,
    bestGap: Number.isFinite(secondBestScore) ? bestScore - secondBestScore : 0,
    soundSacrifice: false,
    scoreBefore: bestScore,
    scoreAfter,
    secondBestScore,
    isTopMove: loss <= 0.5,
    sacrifice: isSacrificeInFen(fenBefore, move),
    opponentBlundered,
    forcedMateAllowed: scoreAfter <= -99000,
  });
  const current = moveInsights[ply];
  if (!current) return;
  const theme = String(current.theme ?? '').replace(/[.!?]+$/, '');
  moveInsights[ply] = {
    ...current,
    grade,
    detail: `${theme ? `${theme}. ` : ''}${grade.description}`,
    evalWhite: applied.color === 'w' ? scoreAfter : -scoreAfter,
  };
  refreshMoveGradeDisplay(ply);
}

function refreshMoveGradeDisplay(ply) {
  renderMoves();
  updateEvalBar();
  if (ply !== game.history().length - 1) return;
  const badge = document.querySelector('.board-grade');
  const grade = moveGradeFor(game.history(), game.history({ verbose: true }), ply)?.grade;
  if (!badge || !grade) return;
  const fresh = createGradeIcon(grade, 'board-grade', 'png');
  fresh.title = `${grade.label}: ${grade.description ?? ''}`.trim();
  badge.replaceWith(fresh);
}

function scheduleStockfishGrade({ ply, fenBefore, move, generation }) {
  if (!isStandardQualitySearch()) return;
  if (gradePending >= GRADE_MAX_PENDING) return;
  gradePending += 1;
  const run = async () => {
    try {
      if (generation !== insightGeneration) return;
      const engine = getGradeEngine();
      await engine.ready;
      await gradeMoveWithStockfish(engine, { ply, fenBefore, move, generation });
    } catch (error) {
      console.error('Stockfish move review failed:', error);
      if (gradeEngine) {
        try {
          gradeEngine.worker.terminate();
        } catch (terminateError) {
          console.error('Could not stop the move review engine:', terminateError);
        }
        gradeEngine = null;
      }
    } finally {
      gradePending -= 1;
      scheduleGradeEngineStop();
    }
  };
  gradeQueue = gradeQueue.then(run, run);
}

function onSquareClick(square) {
  if (reviewGame) {
    exitMoveReview(true);
    return;
  }
  if (reviewExitAt && performance.now() - reviewExitAt < 350) {
    reviewExitAt = 0;
    return;
  }
  if (onlineSpectating) return;
  const premoving = canQueuePremove();
  if ((aiThinking && !premoving) || gameResult || isGameOver()
    || (onlineMode && (!onlineReady || onlineSocket?.readyState !== WebSocket.OPEN))
    || (!analysisMode && !puzzleMode && game.turn() !== playerColor && !premoving)) return;
  if (fireMode) {
    if (!analysisMode && !premoving && (aiThinking || game.turn() !== playerColor)) return;
    const shooter = selectedSquare;
    const fireTurnColor = premoving ? playerColor : game.turn();
    if (!shooter) {
      const selection = game.get(square);
      if (selection?.color === fireTurnColor && pieceHasProjectile(square)) {
        selectedSquare = square;
        legalTargets = [...legalProjectileTargets(square)];
        gameMessage.textContent = 'Dots show the firing line. Choose a highlighted enemy piece to fire at, or click the piece again to cancel.';
        renderBoard();
        return;
      }
      gameMessage.textContent = 'That piece cannot fire. Choose a highlighted piece that can fire.';
      return;
    }
    if (square === shooter) {
      fireMode = false;
      selectedSquare = null;
      legalTargets = [];
      gameMessage.textContent = 'Fire canceled.';
      renderBoard();
      return;
    }
    if (projectileTargetSquares(shooter).has(square)) {
      if (premoving) queuePremoveShot(shooter, square);
      else if (!fireProjectile(shooter, square)) renderBoard();
      return;
    }
    const candidate = game.get(square);
    if (candidate?.color === (premoving ? playerColor : game.turn()) && pieceHasProjectile(square)) {
      selectedSquare = square;
      legalTargets = [...projectileTargetSquares(square)];
      gameMessage.textContent = 'Dots show the firing line. Choose a highlighted enemy piece to fire at, or click the piece again to cancel.';
      renderBoard();
      return;
    }
    gameMessage.textContent = premoving
      ? 'That square is not a valid pre-fire target. Choose a highlighted enemy piece.'
      : 'That square is not a valid projectile target. Choose a highlighted enemy piece.';
    return;
  }
  const clickedPiece = game.get(square);
  if (premoving) {
    const lastPremove = premoveQueue.at(-1) ?? null;
    if (lastPremove && square === lastPremove.from) {
      premoveQueue.pop();
      selectedSquare = null;
      legalTargets = [];
      gameMessage.textContent = premoveQueue.length
        ? 'Last premove canceled. Earlier premoves are still queued.'
        : 'Premove canceled.';
      renderBoard();
      return;
    }
    if (lastPremove && square === lastPremove.to) {
      const previewTarget = buildPremovePreviewGame()?.get(square);
      if (previewTarget?.color !== playerColor) {
        premoveQueue.pop();
        selectedSquare = null;
        legalTargets = [];
        gameMessage.textContent = premoveQueue.length
          ? 'Last premove canceled. Earlier premoves are still queued.'
          : 'Premove canceled.';
        renderBoard();
        return;
      }
    }
    if (selectedSquare && legalTargets.includes(square)) {
      if (isPawnIdentity(selectedSquare) && isPromotionSquare(square, game.get(selectedSquare)?.color, promotionDefinitionAt(selectedSquare))) {
        askPromotion(selectedSquare, square);
        return;
      }
      queuePremove(selectedSquare, square);
      return;
    }
    const previewPiece = buildPremovePreviewGame()?.get(square) ?? clickedPiece;
    if (previewPiece?.color === playerColor) {
      selectedSquare = square;
      legalTargets = [...new Set(getPremoveMoves(square).map((move) => move.to))];
      playSound('selection');
    } else {
      selectedSquare = null;
      legalTargets = [];
    }
    renderBoard();
    return;
  }
  if (selectedSquare && legalTargets.includes(square)) {
    if (isPawnIdentity(selectedSquare) && isPromotionSquare(square, game.get(selectedSquare)?.color, promotionDefinitionAt(selectedSquare))) {
      askPromotion(selectedSquare, square);
      return;
    }
    playMove(selectedSquare, square);
    return;
  }
  if (clickedPiece?.color === (analysisMode ? game.turn() : playerColor)) {
    selectedSquare = square;
    legalTargets = getLegalMoves({ square }).map((move) => move.to);
    playSound('selection');
  } else {
    selectedSquare = null;
    legalTargets = [];
  }
  renderBoard();
}

function cloneGameForPremovePreview() {
  const size = game.board().length;
  const previewFen = game.fen().split(' ');
  previewFen[1] = playerColor;
  previewFen[3] = '-';
  let preview = null;
  if (size === 8) {
    preview = new Chess();
    if (!preview.load(previewFen.join(' '))) return null;
  } else {
    if (!window.OpenboardLargeChess) return null;
    preview = new window.OpenboardLargeChess(size);
    if (!preview.load(previewFen.join(' '))) return null;
  }
  if (typeof preview.setPawnStartRows === 'function' && game.pawnStartRows) {
    try { preview.setPawnStartRows(game.pawnStartRows); } catch (error) { /* ignore */ }
  }
  if (typeof preview.setCustomMovement === 'function') {
    // Studio pieces keep their movement on the live board object, not in the
    // movement-pattern map, so copy their definitions by piece ID.
    for (const [square, id] of customPieceBySquare) {
      const definition = customPieceDefinition(id);
      if (!definition?.studio) continue;
      try { preview.setCustomMovement(square, customStudioForEngine(definition)); } catch (error) { /* ignore */ }
    }
  }
  return preview;
}

function buildPremovePreviewGame() {
  if (!premoveQueue.length) return null;
  const preview = cloneGameForPremovePreview();
  if (!preview) return null;
  const pieceIds = new Map(customPieceBySquare);
  const movements = new Map(customMovementBySquare);
  for (const move of premoveQueue) {
    const piece = preview.get(move.from);
    if (!piece || piece.color !== playerColor) break;
    const target = preview.get(move.to);
    if (piece.type === 'p' && !target && move.from[0] !== move.to[0]) {
      const capturedSquare = `${move.to[0]}${move.from.match(/\d+$/)?.[0] ?? ''}`;
      preview.remove(capturedSquare);
      if (typeof preview.setCustomMovement === 'function') {
        try { preview.setCustomMovement(capturedSquare, null); } catch (error) { /* ignore */ }
      }
      movements.delete(capturedSquare);
      pieceIds.delete(capturedSquare);
    }
    const customMovement = movements.get(move.from);
    const customPieceId = pieceIds.get(move.from);
    preview.remove(move.from);
    preview.remove(move.to);
    const definition = customPieceDefinition(customPieceId);
    const promoted = piece.type === 'p'
      && isPromotionSquare(move.to, piece.color, definition?.studio ?? definition ?? null);
    const studioMovement = definition?.studio ? customStudioForEngine(definition) : null;
    preview.put({ type: promoted ? (move.promotion || 'q') : piece.type, color: piece.color }, move.to);
    movements.delete(move.from);
    movements.delete(move.to);
    pieceIds.delete(move.from);
    pieceIds.delete(move.to);
    if (customMovement && !promoted) movements.set(move.to, customMovement);
    if (customPieceId && !promoted) pieceIds.set(move.to, customPieceId);
    if (typeof preview.setCustomMovement === 'function') {
      try {
        preview.setCustomMovement(move.from, null);
        preview.setCustomMovement(move.to, promoted ? null : studioMovement);
      } catch (error) { /* ignore */ }
    }
  }
  preview.premovePieceIds = pieceIds;
  preview.premoveMovements = movements;
  return preview;
}

function premoveMovementPatternsFor(square, piece, pieceIds, movements) {
  const customId = pieceIds.get(square);
  if (customId) {
    const definition = customPieceDefinition(customId);
    if (definition?.studio) return [piece.type];
    return definition?.movements ?? [piece.type];
  }
  const customMovement = movements.get(square);
  return customMovement?.movements ?? movementsForPiece(piece.type, piece.color);
}

function getPremoveMoves(square) {
  if (!canQueuePremove()) return [];
  const preview = buildPremovePreviewGame() ?? cloneGameForPremovePreview();
  const source = preview ?? game;
  const piece = source.get(square);
  if (!piece || piece.color !== playerColor) return [];
  const pieceIds = preview?.premovePieceIds ?? customPieceBySquare;
  const movements = preview?.premoveMovements ?? customMovementBySquare;
  try {
    const customDefinition = customRules.customPieces.find(
      (definition) => definition.id === pieceIds.get(square),
    );
    return window.OpenboardPremoveMoves({
      Chess,
      game,
      previewGame: preview,
      square,
      color: playerColor,
      movementPatterns: premoveMovementPatternsFor(square, piece, pieceIds, movements),
      customMovement: customDefinition?.studio ? customStudioForEngine(customDefinition) : null,
    });
  } catch (error) {
    console.error('Could not generate premove targets:', error);
    gameMessage.textContent = 'Could not prepare premove targets for this position.';
    return [];
  }
}

function canQueuePremove() {
  if (onlineMode) return !onlineSpectating && onlineReady && game.turn() !== playerColor;
  return aiThinking && !analysisMode && !puzzleMode && game.turn() !== playerColor;
}

function queuePremove(from, to, promotion = 'q', customPromotionId = null) {
  premoveQueue.push({ from, to, promotion, customPromotionId });
  fireMode = false;
  selectedSquare = null;
  legalTargets = [];
  gameMessage.textContent = premoveQueue.length > 1
    ? `${premoveQueue.length} premoves queued. You can queue more moves.`
    : 'Premove queued. Select another move, or click the last premove source to cancel it.';
  renderBoard();
}

function queuePremoveShot(from, to) {
  const shooter = game.get(from);
  const victim = game.get(to);
  if (!shooter || !victim || shooter.color !== playerColor || victim.color === playerColor) return;
  if (!pieceHasProjectile(from) || !projectileTargetSquares(from).has(to)) return;
  premoveShot = { from, to };
  fireMode = false;
  selectedSquare = null;
  legalTargets = [];
  gameMessage.textContent = 'Premove shot queued. It fires automatically when it is your turn.';
  renderBoard();
}

function renderChaosPromotionChoices(color) {
  const picker = document.querySelector('#chaos-promotion-picker');
  const container = document.querySelector('#chaos-promotion-choices');
  container.replaceChildren();
  const definitions = chaosPromotionDefinitions(color);
  picker.hidden = definitions.length === 0;
  for (const definition of definitions) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'promotion-choice-custom';
    button.dataset.promotion = 'q';
    button.dataset.customPromotionId = definition.id;
    button.setAttribute('aria-label', `Promote to ${definition.name}`);
    button.title = definition.name;
    const picture = createPieceElement({ type: definition.replaces, color }, definition, 'piece promotion-piece');
    const label = document.createElement('span');
    label.className = 'promotion-choice-label';
    label.textContent = definition.name;
    button.append(picture, label);
    container.append(button);
  }
}

function askPromotion(from, to) {
  const color = game.get(from)?.color ?? game.turn();
  renderChaosPromotionChoices(color);
  promotionDialog.showModal();
  promotionDialog.querySelectorAll('button').forEach((button) => {
    button.onclick = (event) => {
      event.preventDefault();
      const promotion = button.dataset.promotion || button.value;
      const customPromotionId = button.dataset.customPromotionId || null;
      promotionDialog.close();
      if (canQueuePremove()) queuePremove(from, to, promotion, customPromotionId);
      else playMove(from, to, promotion, customPromotionId);
    };
  });
}

function playMove(from, to, promotion = 'q', customPromotionId = null) {
  if (reviewPly !== null) clearMoveReview();
  if (onlineSpectating) return;
  if (onlineMode && (!onlineReady || onlineSocket?.readyState !== WebSocket.OPEN || game.turn() !== playerColor)) return;
  const quality = analyzeMoveQuality({ from, to, promotion });
  let appliedMove;
  try {
    appliedMove = makeGameMove({ from, to, promotion, customPromotionId });
  } catch (error) {
    console.error('Could not make chess move:', error);
    gameMessage.textContent = 'That move could not be made. Please choose another square.';
    return;
  }
  if (practiceGame && activePracticeOpening && practiceOpeningOnBook
    && appliedMove.color === playerColor) {
    const expectedSan = activePracticeOpening.moves[game.history().length - 1]?.[0];
    if (expectedSan !== appliedMove.san) {
      practiceOpeningOnBook = false;
      practiceLastMessage = `You chose ${appliedMove.san} rather than the ${activePracticeOpening.name} study move. It is still your legal choice; the bot will respond to the live position.`;
    }
  }
  suggestedMove = null;
  practiceHintMove = null;
  practiceHintStep = 0;
  const puzzle = puzzlePositions[puzzleCurrentIndex];
  if (puzzleMode && (!puzzle || from !== puzzle.from || to !== puzzle.to)) {
    undoGameMove();
    gameMessage.textContent = 'Not quite. Look for a checking move near the black king.';
    playSound('puzzle-failure');
    renderBoard();
    return;
  }
  if (puzzleMode) {
    puzzleMode = false;
    gameResult = true;
    puzzleSolved += 1;
    try {
      localStorage.setItem('openboard-puzzles-solved', String(puzzleSolved));
    } catch (error) {
      console.error('Could not save puzzle progress:', error);
    }
    gameMessage.textContent = `Puzzle solved! ${puzzleSolved} ${puzzleSolved === 1 ? 'puzzle' : 'puzzles'} solved.`;
    updatePuzzleProgress();
    playSound('puzzle-success');
    renderBoard();
    return;
  }
  recordMoveInsight(appliedMove, quality);
  registerClockMove();
  redoMoves = [];
  if (onlineMode) {
    onlineSocket.send(JSON.stringify({
      type: 'move',
      from,
      to,
      promotion,
      ...(customPromotionId ? { customPromotionId } : {}),
    }));
  } else {
    noteBotMoveFromResult(appliedMove);
  }
  if (!applyingPremove) {
    premoveQueue = [];
    premoveShot = null;
  }
  selectedSquare = null;
  legalTargets = [];
  if (practiceMode && appliedMove.color === playerColor) {
    practiceLastHumanMove = appliedMove;
    practiceLastBotMove = null;
  }
  playMoveSound(appliedMove, 'self');
  if (!onlineMode) ensureActiveBotSession();
  updateGameState();
  if (!onlineMode && activeBotSessionId) persistActiveBotSession();
  if (practiceMode && practiceCoachAuto && practiceMoveNeedsExplanation(appliedMove)) updatePracticeCoach('human');
  else if (practiceMode && practiceCoachAuto && practiceCoachFrequency === 'every') updatePracticeCoach('human');
  const slamNote = appliedMove.crushed?.length
    ? `Slam! The Anvil crushed ${appliedMove.crushed.length} enemy piece${appliedMove.crushed.length === 1 ? '' : 's'} next to ${to}.`
    : '';
  if (!startBotTurn(slamNote)) {
    renderBoard();
    if (slamNote && !isCheck() && !isGameOver()) gameMessage.textContent = slamNote;
  }
  return appliedMove;
}

function startBotTurn(message = '') {
  if (gameResult || analysisMode || onlineMode || aiThinking || isGameOver()
    || game.turn() === playerColor) return false;
  fireMode = false;
  selectedSquare = null;
  legalTargets = [];
  aiThinking = true;
  botTurnStartFen = game.fen();
  const activeBot = bots[difficultySelect.value];
  showCatBotDialogue(activeBot, game.history({ verbose: true }).at(-1), 'thinking');
  updateGameState();
  gameMessage.textContent = message
    ? `${message} The engine is thinking…`
    : 'The engine is thinking…';
  renderBoard();
  const token = gameToken;
  window.setTimeout(() => {
    if (token !== gameToken || gameResult || !aiThinking || game.turn() === playerColor) return;
    try {
      requestBotMove(bots[difficultySelect.value], token);
    } catch (error) {
      console.error('The engine turn could not start:', error);
      releaseBotTurn('The engine could not start its turn. You have control again.');
    }
  }, 250 + Math.random() * 450);
  return true;
}

function resumeBotTurn() {
  if (onlineMode || analysisMode || gameResult || aiThinking || isGameOver()) return false;
  if (game.turn() === playerColor) return false;
  return startBotTurn();
}

function evaluateMaterialPosition() {
  let score = 0;
  const board = boardGrid();
  const size = board.length;
  for (let row = 0; row < size; row += 1) {
    const boardRow = board[row];
    for (let col = 0; col < size; col += 1) {
      const piece = boardRow[col];
      if (!piece) continue;
      const square = squareAt(row, col, size);
      score += (piece.color === 'w' ? 1 : -1) * piecePositionValue(piece, square, game.history().length);
    }
  }
  return score;
}

function piecePositionValue(piece, square, plyCount, identitySquare = square) {
  const boardSize = activeBoardSize || game.board().length;
  const { file, rank } = squareCoordinates(square);
  const row = boardSize - rank;
  const col = file;
  const movementIdentity = identitySquare ? customMovementBySquare.get(identitySquare) : null;
  const customDefinition = identitySquare ? customPieceDefinition(customPieceBySquare.get(identitySquare)) : null;
  const originalType = customDefinition?.replaces ?? movementIdentity?.original ?? piece.type;
  const advancement = piece.color === 'w' ? boardSize - 2 - row : row - 1;
  const center = (boardSize - 1) / 2;
  const centerDistance = Math.abs(center - col) + Math.abs(center - row);
  let positional = 0;
  if (originalType === 'p') positional = advancement * 7;
  if (originalType === 'n' || originalType === 'b') positional = (7 - centerDistance) * 4;
  if (originalType === 'k' && plyCount > 20) positional = (7 - centerDistance) * 2;
  const studio = customDefinition?.studio;
  const abilityValue = studio
    ? (studio.infection === true ? 70 : 0)
      + (studio.crush === true ? 90 : 0)
      + (studio.projectile && typeof studio.projectile === 'object' ? 70 : 0)
    : 0;
  return (pieceValues[originalType] ?? pieceValues[piece.type] ?? 0) + positional + abilityValue;
}

function search(depth, alpha, beta) {
  const moves = getLegalMoves();
  if (!moves.length) {
    if (isCheck() || customRules.noDraws) return game.turn() === 'w' ? -100000 : 100000;
    return 0;
  }
  if (!customRules.noDraws && (Number(game.fen().split(' ')[4]) >= 100 || isInsufficientMaterial())) return 0;
  if (depth === 0) return evaluateMaterialPosition();
  moves.sort((a, b) => moveOrderScore(b) - moveOrderScore(a));
  const maximizing = game.turn() === 'w';
  let best = maximizing ? -Infinity : Infinity;
  for (const move of moves) {
    makeGameMove(move, true);
    const score = search(depth - 1, alpha, beta);
    undoGameMove();
    if (maximizing) {
      best = Math.max(best, score);
      alpha = Math.max(alpha, best);
    } else {
      best = Math.min(best, score);
      beta = Math.min(beta, best);
    }
    if (beta <= alpha) break;
  }
  return best;
}

function moveOrderScore(move) {
  if (!move.captured) return 0;
  return 10 * pieceValues[move.captured] - pieceValues[move.piece];
}

function findBestMove(bot) {
  const moves = getLegalMoves();
  const scoredMoves = [];
  for (const move of moves) {
    try {
      makeGameMove(move, true);
    } catch (error) {
      // One bad candidate must never stop the whole bot turn.
      console.error('The engine skipped a candidate move:', error);
      continue;
    }
    let score;
    try {
      score = search(bot.depth - 1, -Infinity, Infinity);
    } finally {
      undoGameMove();
    }
    scoredMoves.push({ move, score });
  }
  const sign = game.turn() === 'w' ? 1 : -1;
  scoredMoves.sort((a, b) => sign * (b.score - a.score));
  const bestMove = scoredMoves[0] ?? null;
  const shot = bestProjectileAction();
  if (shot && (!bestMove || sign * shot.score > sign * bestMove.score)) return shot;
  return bestMove?.move ?? moves[0] ?? null;
}

function reportStockfishFailure(error, bot, token) {
  console.error('Stockfish could not complete its move:', error);
  if (token !== gameToken || gameResult || isGameOver()) return;
  if (!analysisMode && (game.turn() === playerColor || !aiThinking)) {
    releaseBotTurn('The engine stopped because the turn changed. You have control.');
    return;
  }
  const fallbackDepth = Math.max(1, Math.min(bot.depth || 2, 2));
  let move;
  try {
    move = findBestMove({ depth: fallbackDepth, variety: 1 });
  } catch (fallbackError) {
    console.error('The local fallback could not find a move:', fallbackError);
    aiThinking = false;
    gameMessage.textContent = 'Stockfish and the local fallback both failed. Reload the page and start a new game.';
    renderBoard();
    return;
  }
  if (!move) {
    aiThinking = false;
    gameMessage.textContent = 'Stockfish failed and no legal fallback move is available. Start a new game.';
    renderBoard();
    return;
  }
  if (move.shot) {
    if (botFireProjectile(move)) return;
  }
  try {
    const quality = analyzeMoveQuality(move);
    const appliedMove = makeGameMove(move);
    recordMoveInsight(appliedMove, quality);
    playMoveSound(appliedMove, 'opponent');
    registerClockMove();
    finishBotTurn();
    const fallbackNote = `Stockfish couldn't load; the local fallback played ${appliedMove.san}.`;
    gameMessage.textContent = gameResult
      ? `${gameMessage.textContent} ${fallbackNote}`
      : fallbackNote;
  } catch (fallbackError) {
    console.error('The local fallback move could not be applied:', fallbackError);
    aiThinking = false;
    gameMessage.textContent = 'Stockfish and the local fallback both failed. Reload the page and start a new game.';
    renderBoard();
  }
}

function stockfishCandidateValue(candidate) {
  return candidate.scoreType === 'mate'
    ? (candidate.scoreValue > 0
      ? 100000 - candidate.scoreValue * 100
      : -100000 + Math.abs(candidate.scoreValue) * 100)
    : candidate.scoreValue;
}

function stockfishStyleBonus(bot, fen, uci) {
  if (!['attacking', 'defensive', 'positional', 'tactical'].includes(bot?.style) || !uci) return 0;
  const probe = new Chess();
  if (!probe.load(fen)) return 0;
  const move = probe.move({
    from: uci.slice(0, 2),
    to: uci.slice(2, 4),
    ...(uci.length > 4 ? { promotion: uci[4] } : {}),
  });
  if (!move) return 0;
  let bonus = 0;
  if (bot.style === 'attacking') {
    bonus += move.captured ? 14 : 0;
    bonus += /[+#]/.test(move.san) ? 10 : 0;
  } else if (bot.style === 'tactical') {
    bonus += move.captured ? 22 : 0;
    bonus += /[+#]/.test(move.san) ? 18 : 0;
  } else if (bot.style === 'positional') {
    const file = move.to.charCodeAt(0) - 97;
    const rank = Number(move.to[1]) - 1;
    bonus += Math.round((7 - Math.abs(3.5 - file) - Math.abs(3.5 - rank)) * 2);
    if ((move.piece === 'n' || move.piece === 'b') && move.from.endsWith(move.color === 'w' ? '1' : '8')) bonus += 5;
  } else if (bot.style === 'defensive') {
    const values = { p: 100, n: 320, b: 335, r: 500, q: 900 };
    const exposedMaterial = probe.moves({ verbose: true })
      .filter((reply) => reply.captured)
      .reduce((sum, reply) => sum + (values[reply.captured] || 0), 0);
    bonus -= Math.min(exposedMaterial, 220) * 0.13;
  }
  return bonus;
}

function chooseStockfishMove(bot, fen, candidates, fallbackUci) {
  const byDepth = new Map();
  for (const candidate of candidates.values()) {
    if (!candidate.uci || candidate.uci === '(none)' || candidate.uci === '0000') continue;
    if (!byDepth.has(candidate.depth)) byDepth.set(candidate.depth, new Map());
    byDepth.get(candidate.depth).set(candidate.uci, candidate);
  }
  if (!byDepth.size) return fallbackUci;
  const depths = [...byDepth.keys()].sort((left, right) => right - left);
  const chosenDepth = depths.find((depth) => byDepth.get(depth).size >= 2) ?? depths[0];
  // UCI scores are from the engine's side, so the highest value is the best move.
  const scored = [...byDepth.get(chosenDepth).values()]
    .map((candidate) => ({ ...candidate, value: stockfishCandidateValue(candidate) + stockfishStyleBonus(bot, fen, candidate.uci) }))
    .sort((left, right) => right.value - left.value);
  if (bot.unrestricted) return scored[0]?.uci || fallbackUci || scored[0]?.uci;
  const opening = game.history().length < 24;
  const margin = botSearchMargin(bot, opening);
  const bestValue = scored[0].value;
  const pool = scored.filter((candidate) => candidate.value >= bestValue - margin);
  if (!pool.length) return fallbackUci || scored[0].uci;
  const counts = opening ? botOpeningCounts(bot, fen) : {};
  const choice = pickWeightedEntry(pool, (candidate) => (opening ? botOpeningWeight(counts[candidate.uci] || 0) : 1)
    * (0.75 + Math.random() * 0.5));
  return choice?.uci || fallbackUci || scored[0].uci;
}

function requestBotMove(bot, token) {
  if (token !== gameToken || gameResult || !aiThinking) return;
  if (!analysisMode && game.turn() === playerColor) {
    releaseBotTurn('The engine stopped because it is your turn. You have control.');
    return;
  }
  if (practiceGame && activePracticeOpening && practiceOpeningOnBook && game.turn() !== playerColor) {
    const expectedSan = activePracticeOpening.moves[game.history().length]?.[0];
    if (expectedSan) {
      const expectedMove = game.moves({ verbose: true }).find((move) => move.san === expectedSan);
      if (expectedMove) {
        try {
          const quality = analyzeMoveQuality(expectedMove);
          const appliedMove = makeGameMove(expectedMove);
          recordMoveInsight(appliedMove, quality);
          playMoveSound(appliedMove, 'opponent');
          registerClockMove();
          gameMessage.textContent = `${activePracticeOpening.name} study reply: ${appliedMove.san}.`;
          finishBotTurn();
          return;
        } catch (error) {
          console.error(`Could not apply the ${activePracticeOpening.name} study move ${expectedSan}:`, error);
          practiceOpeningOnBook = false;
        }
      } else {
        console.error(`The ${activePracticeOpening.name} study move ${expectedSan} is illegal in the current position.`);
        practiceOpeningOnBook = false;
      }
    } else {
      practiceOpeningOnBook = false;
    }
  }
  const needsVariantSearch = activeBoardSize > 8 || hasMultipleKings() || customRules.customPieces.length > 0
    || customPieceBySquare.size > 0 || customMovementBySquare.size > 0
    || Object.entries(customRules.pieceMovements).some(([piece, sides]) => ['w', 'b'].some((color) => {
      const movements = Array.isArray(sides) ? sides : sides?.[color] ?? [piece];
      return movements.length !== 1 || movements[0] !== piece;
    }));
  if (needsVariantSearch) {
    applyFallbackMove(bot, token);
    return;
  }
  const positionFen = game.fen();
  let worker;
  try {
    worker = new Worker(new URL('./stockfish/stockfish-19-single.js', document.baseURI));
    activeWorker = worker;
    let configured = false;
    let searchStarted = false;
    const engineCandidates = new Map();
    const searchBudget = botSearchBudget(bot);
    const requestedSearchMs = searchBudget.thinkMs;
    const finishSearch = (uciMove) => {
      clearActiveWorkerWatchdog();
      if (activeWorker === worker) {
        worker.terminate();
        activeWorker = null;
      }
      if (token !== gameToken || isGameOver() || gameResult) {
        return;
      }
      if (!analysisMode && (game.turn() === playerColor || !aiThinking)) {
        releaseBotTurn('The engine stopped because the turn changed. You have control.');
        return;
      }
      if (!uciMove || uciMove === '(none)' || uciMove === '0000') {
        if (!isGameOver()) {
          reportStockfishFailure(new Error('The engine returned no move for a non-terminal position.'), bot, token);
        }
        return;
      }
      const selectedUci = chooseStockfishMove(bot, positionFen, engineCandidates, uciMove);
      const applyEngineUci = (candidateUci) => {
        const move = { from: candidateUci.slice(0, 2), to: candidateUci.slice(2, 4) };
        if (candidateUci.length > 4) move.promotion = candidateUci[4];
        const quality = analyzeMoveQuality(move);
        const appliedMove = makeGameMove(move);
        recordMoveInsight(appliedMove, quality);
        playMoveSound(appliedMove, 'opponent');
      };
      try {
        applyEngineUci(selectedUci);
      } catch (error) {
        if (selectedUci === uciMove) {
          reportStockfishFailure(new Error(`The engine returned an illegal move: ${error.message}`), bot, token);
          return;
        }
        try {
          applyEngineUci(uciMove);
        } catch (fallbackError) {
          reportStockfishFailure(new Error(`The engine returned an illegal move: ${fallbackError.message}`), bot, token);
          return;
        }
      }
      registerClockMove();
      finishBotTurn();
    };
    worker.onmessage = ({ data }) => {
      if (token !== gameToken || isGameOver() || gameResult) {
        clearActiveWorkerWatchdog();
        if (activeWorker === worker) {
          worker.terminate();
          activeWorker = null;
        }
        return;
      }
      const line = String(data).trim();
      if (line === 'uciok' && !configured) {
        configured = true;
        worker.postMessage('setoption name Threads value 1');
        worker.postMessage(`setoption name Hash value ${bot.unrestricted ? 256 : 32}`);
        worker.postMessage('setoption name MultiPV value 3');
        if (!bot.unrestricted) worker.postMessage(`setoption name Skill Level value ${stockfishSkillLevel(bot)}`);
        worker.postMessage('isready');
        return;
      }
      if (line === 'readyok' && !searchStarted) {
        searchStarted = true;
        engineCandidates.clear();
        worker.postMessage(`position fen ${positionFen}`);
        worker.postMessage(bot.unrestricted
          ? `go depth 99 movetime ${searchBudget.thinkMs}`
          : `go movetime ${searchBudget.thinkMs}`);
        return;
      }
      if (line.startsWith('info ')) {
        const depthMatch = line.match(/\bdepth (\d+)\b/);
        const multipvMatch = line.match(/\bmultipv (\d+)\b/);
        const scoreMatch = line.match(/\bscore (cp|mate) (-?\d+)\b/);
        const pvMatch = line.match(/\bpv (\S+)/);
        if (depthMatch && multipvMatch && scoreMatch && pvMatch
          && !/\b(lowerbound|upperbound)\b/.test(line)) {
          engineCandidates.set(`${depthMatch[1]}|${multipvMatch[1]}`, {
            depth: Number(depthMatch[1]),
            index: Number(multipvMatch[1]),
            scoreType: scoreMatch[1],
            scoreValue: Number(scoreMatch[2]),
            uci: pvMatch[1],
          });
        }
        const depth = depthMatch?.[1];
        const nodes = line.match(/\bnodes (\d+)\b/)?.[1];
        const nps = line.match(/\bnps (\d+)\b/)?.[1];
        if (depth) {
          gameMessage.textContent = `Stockfish search · depth ${depth}${nodes ? ` · ${Number(nodes).toLocaleString()} nodes` : ''}${nps ? ` · ${Number(nps).toLocaleString()} n/s` : ''}`;
        }
        return;
      }
      const bestMove = line.match(/^bestmove (\S+)/);
      if (bestMove) finishSearch(bestMove[1]);
    };
    worker.onerror = (error) => {
      clearActiveWorkerWatchdog();
      if (activeWorker === worker) {
        worker.terminate();
        activeWorker = null;
      }
      if (token !== gameToken || isGameOver() || gameResult) return;
      reportStockfishFailure(error, bot, token);
    };
    activeWorkerWatchdog = window.setTimeout(() => {
      if (token !== gameToken || activeWorker !== worker || gameResult) {
        clearActiveWorkerWatchdog();
        return;
      }
      clearActiveWorkerWatchdog();
      worker.terminate();
      activeWorker = null;
      gameMessage.textContent = 'Stockfish is taking longer than expected; switching to the local engine…';
      renderBoard();
      applyFallbackMove({
        ...bot,
        depth: Math.min(bot.depth || 2, 3),
        thinkMs: 2500,
        maxNodes: 30000,
      }, token);
    }, Math.max(15000, requestedSearchMs + 10000));
    worker.postMessage('uci');
  } catch (error) {
    clearActiveWorkerWatchdog();
    if (worker && activeWorker === worker) {
      worker.terminate();
      activeWorker = null;
    }
    reportStockfishFailure(error, bot, token);
  }
}

// Normal Chess and Chess Wars use the same per-bot time and depth budget so
// a bot thinks for the same amount of time in both game types.
function botSearchBudget(bot) {
  const botElo = Number(bot?.elo) || 1200;
  const strongBot = bot?.unrestricted === true || botElo >= 2000;
  const midBot = botElo >= 1400;
  const depth = Math.max(1, Math.min(strongBot ? 4 : midBot ? 3 : (bot?.depth || 1), bot?.depth || 1));
  const thinkMs = strongBot
    ? Math.min(Math.max(bot?.thinkMs || 450, 1200), 5000)
    : midBot
      ? Math.min(Math.max(bot?.thinkMs || 450, 700), 3000)
      : Math.min(bot?.thinkMs || 450, 2500);
  return {
    depth,
    thinkMs,
    maxNodes: strongBot ? 200000 : midBot ? 90000 : 30000,
    elo: botElo,
  };
}

function isSlipperySerpentPosition() {
  try {
    const history = game.history();
    if (!history.length) return false;
    const matched = window.OpenboardGameInsights?.matchedOpeningForHistory?.(history);
    return matched?.name === 'Slippery Serpent';
  } catch (error) {
    return false;
  }
}

function applyFallbackMove(bot, token) {
  if (token !== gameToken || gameResult) return;
  if (!analysisMode && (game.turn() === playerColor || !aiThinking)) {
    releaseBotTurn('The engine stopped because the turn changed. You have control.');
    return;
  }
  // When the player builds the Slippery Serpent, the bot defends at full
  // strength and takes its best move instead of a casual opening move.
  if (activeBoardSize > 8 && isSlipperySerpentPosition()) {
    bot = {
      ...bot,
      unrestricted: true,
      maximumEffort: true,
      variety: 1,
      depth: Math.max(Number(bot.depth) || 1, 5),
      thinkMs: Math.max(Number(bot.thinkMs) || 0, 3000),
    };
  }
  const maxDepth = activeBoardSize >= 16 ? 1 : activeBoardSize >= 12 ? 2 : 3;
  const fallbackDepth = Math.max(1, Math.min(bot.depth, maxDepth));
  if (activeBoardSize >= 6) {
    let worker;
    try {
      worker = new Worker(new URL('./src/variant-engine-worker.js?v=5', document.baseURI));
      activeWorker = worker;
    } catch (error) {
      console.error('The local engine could not start:', error);
      aiThinking = false;
      gameMessage.textContent = 'The local engine could not start. Reload the page and try again.';
      renderBoard();
      return;
    }
    const budget = botSearchBudget(bot);
    const botElo = budget.elo;
    const maximumEffort = bot.maximumEffort === true;
    const workerDepth = maximumEffort ? Math.max(budget.depth, 5) : budget.depth;
    // Large custom boards have many more pieces than 8x8, so MAX ENGINE
    // gets extra search time there while the search still stops at the cap.
    const workerThinkMs = activeBoardSize > 8 && bot.unrestricted === true
      ? Math.max(budget.thinkMs, maximumEffort ? 15000 : 10000)
      : budget.thinkMs;
    const workerMaxNodes = activeBoardSize > 8
      ? Math.max(budget.maxNodes, maximumEffort ? 400000 : 300000)
      : budget.maxNodes;

    const stopWorker = () => {
      clearActiveWorkerWatchdog();
      if (activeWorker === worker) {
        worker.terminate();
        activeWorker = null;
      }
    };
    const failWorker = (error) => {
      stopWorker();
      if (token !== gameToken || gameResult) return;
      if (!analysisMode && (game.turn() === playerColor || !aiThinking)) {
        releaseBotTurn('The local engine stopped because the turn changed. You have control.');
        return;
      }
      console.error('The local engine could not complete its move:', error);
      const reason = String(error?.message || error || 'Unknown worker error').slice(0, 160);
      const legalMoves = getLegalMoves().sort((left, right) => moveOrderScore(right) - moveOrderScore(left));
      let appliedMove = null;
      let appliedQuality = null;
      for (const move of legalMoves) {
        try {
          appliedQuality = analyzeMoveQuality(move);
          appliedMove = makeGameMove(move, true);
          break;
        } catch (fallbackError) {
          console.error('A legal fallback move could not be applied:', fallbackError);
        }
      }
      if (appliedMove) {
        try {
          recordMoveInsight(appliedMove, appliedQuality);
        } catch (insightError) {
          console.error('Could not record the fallback move insight:', insightError);
        }
        playMoveSound(appliedMove, 'opponent');
        registerClockMove();
        finishBotTurn();
        gameMessage.textContent = `The local engine failed (${reason}); legal fallback move ${appliedMove.san} was played.`;
        renderBoard();
        return;
      }
      aiThinking = false;
      gameMessage.textContent = legalMoves.length
        ? `The engine stopped and a fallback move could not be applied (${reason}).`
        : `The engine stopped and no legal move is available (${reason}).`;
      renderBoard();
    };

    worker.onmessage = ({ data }) => {
      if (token !== gameToken || gameResult) {
        stopWorker();
        return;
      }
      if (!analysisMode && (game.turn() === playerColor || !aiThinking)) {
        stopWorker();
        releaseBotTurn('The local engine stopped because the turn changed. You have control.');
        return;
      }
      if (data.type === 'info') {
        gameMessage.textContent = `Local engine search · depth ${data.depth} · ${Number(data.totalNodes).toLocaleString()} nodes`;
        return;
      }
      if (data.type === 'error') {
        failWorker(new Error(data.error || 'The worker reported an unspecified error.'));
        return;
      }
      if (data.type !== 'bestmove' || !data.move) {
        failWorker(new Error('The local engine returned no move.'));
        return;
      }
      stopWorker();
      // Large-board squares can have two-digit ranks (for example j10), so use
      // the explicit from/to fields when the worker sends them.
      const move = data.from && data.to
        ? {
            from: data.from,
            to: data.to,
            ...(data.promotion ? { promotion: data.promotion } : {}),
          }
        : {
            from: data.move.slice(0, 2),
            to: data.move.slice(2, 4),
            ...(data.move.length > 4 ? { promotion: data.move[4] } : {}),
          };
      if (data.shot === true) {
        if (botFireProjectile({ from: move.from, to: move.to, shot: true })) return;
        failWorker(new Error('The local engine chose a projectile that the game rejected.'));
        return;
      }
      try {
        const quality = analyzeMoveQuality(move);
        const appliedMove = makeGameMove(move);
        recordMoveInsight(appliedMove, quality);
        playMoveSound(appliedMove, 'opponent');
      } catch (error) {
        failWorker(error);
        return;
      }
      registerClockMove();
      finishBotTurn();
    };
    worker.onerror = (error) => failWorker(error);
    try {
      activeWorkerWatchdog = window.setTimeout(() => {
        if (token !== gameToken || activeWorker !== worker) {
          clearActiveWorkerWatchdog();
          return;
        }
        failWorker(new Error('The local engine worker timed out.'));
      }, Math.max(10000, workerThinkMs + 5000));
      worker.postMessage({
        command: 'search',
        id: token,
        fen: game.fen(),
        boardSize: activeBoardSize,
        pawnStartRows: activeBoardSize !== 8 ? game.pawnStartRows : undefined,
        customRules,
        customMovementBySquare: [...customMovementBySquare],
        customPieceBySquare: [...customPieceBySquare],
        bot: {
          depth: workerDepth,
          thinkMs: workerThinkMs,
          maxNodes: workerMaxNodes,
          elo: botElo,
          unrestricted: bot.unrestricted === true,
          maximumEffort,
          variety: Math.max(1, Number(bot.variety) || 1),
          openingCounts: botOpeningCounts(bot, game.fen()),
          ply: game.history().length,
        },
      });
    } catch (error) {
      failWorker(error);
    }
    return;
  }

  const positionSnapshot = captureGameState();
  const historySnapshot = gameStateHistory.length;
  let move = null;
  try {
    move = activeBoardSize !== 8
      ? pickLargeBoardBotMove(bot)
      : findBestMove({ ...bot, depth: fallbackDepth });
  } catch (error) {
    console.error('The local engine could not search this position:', error);
    restoreGameState(positionSnapshot);
    gameStateHistory.length = historySnapshot;
    move = null;
  }
  if (move?.shot && botFireProjectile(move)) return;
  if (move) {
    try {
      const quality = analyzeMoveQuality(move);
      const appliedMove = makeGameMove(move);
      recordMoveInsight(appliedMove, quality);
      playMoveSound(appliedMove, 'opponent');
      registerClockMove();
      finishBotTurn();
      return;
    } catch (error) {
      console.error('The engine move could not be applied:', error);
      restoreGameState(positionSnapshot);
      gameStateHistory.length = historySnapshot;
    }
  }
  if (!analysisMode && (game.turn() === playerColor || !aiThinking)) {
    releaseBotTurn('The engine stopped because the turn changed. You have control.');
    return;
  }
  // Never leave the turn stuck and the clock running on a bot that cannot move.
  const fallbackMoves = getLegalMoves().sort((left, right) => moveOrderScore(right) - moveOrderScore(left));
  for (const candidate of fallbackMoves) {
    try {
      const quality = analyzeMoveQuality(candidate);
      const appliedMove = makeGameMove(candidate, true);
      recordMoveInsight(appliedMove, quality);
      playMoveSound(appliedMove, 'opponent');
      registerClockMove();
      finishBotTurn();
      return;
    } catch (error) {
      console.error('A legal engine move could not be applied:', error);
    }
  }
  releaseBotTurn(isGameOver()
    ? 'The game is over.'
    : 'The engine could not produce a move. Start a new game.');
}

function largeBoardPositionValue(move, size, center) {
  let score = 0;
  if (move.captured) score += (pieceValues[move.captured] ?? 100) * 10;
  if (move.promotion) score += (pieceValues[move.promotion] ?? 900) * 10;
  if (move.captured || move.promotion) score -= (pieceValues[move.piece] ?? 0) / 2;
  if (/[+#]/.test(move.san ?? '')) score += 40;
  const to = squareCoordinates(move.to);
  const row = size - to.rank;
  score += (size - 1 - Math.abs(center - to.file) - Math.abs(center - row)) * 2;
  return score;
}

function pickLargeBoardBotMove(bot) {
  const moves = getLegalMoves();
  if (!moves.length) return null;
  const size = activeBoardSize || 8;
  const center = (size - 1) / 2;
  const variety = Math.max(0, Number(bot?.variety) || 0);
  const elo = Number(bot?.elo) || 1200;
  const opening = game.history().length < 24;
  const opponent = game.turn() === 'w' ? 'b' : 'w';
  const noisy = elo < 1600 && variety > 0;
  const scored = moves.map((move) => ({
    move,
    score: largeBoardPositionValue(move, size, center) + (noisy ? (Math.random() - 0.5) * variety * 25 : 0),
  }));
  scored.sort((left, right) => right.score - left.score);
  const openingFen = botTurnStartFen || game.fen();
  const openingCounts = opening ? botOpeningCounts(bot, openingFen) : {};
  const pickFromPool = (pool) => {
    const choice = pickWeightedEntry(pool, (entry) => {
      const uci = `${entry.move.from}${entry.move.to}${entry.move.promotion ?? ''}`;
      return (opening ? botOpeningWeight(openingCounts[uci] || 0) : 1) * (0.75 + Math.random() * 0.5);
    });
    return choice?.move ?? null;
  };

  if (elo >= 1200) {
    const start = performance.now();
    const safetyBudgetMs = elo >= 2000 ? 280 : 140;
    const replyBudgetMs = elo >= 2000 ? 900 : 350;
    // Penalise moves that leave the moved piece on an attacked square.
    for (const entry of scored) {
      if (performance.now() - start > safetyBudgetMs) break;
      const piece = game.get(entry.move.from);
      let applied = false;
      let safe = true;
      try {
        makeGameMove(entry.move, true);
        applied = true;
        safe = !variantSquareAttacked(entry.move.to, opponent);
      } catch (error) {
        safe = false;
      } finally {
        if (applied) { try { undoGameMove(); } catch (error) { console.error('Could not undo large-board safety check:', error); } }
      }
      if (!safe) entry.score -= (pieceValues[piece?.type] ?? pieceValues[entry.move.piece] ?? 100) * 6;
    }
    scored.sort((left, right) => right.score - left.score);
    const replyCount = Math.min(scored.length, elo >= 2000 ? 6 : elo >= 1600 ? 4 : 2);
    const refined = [];
    for (let index = 0; index < replyCount; index += 1) {
      if (index > 0 && performance.now() - start > safetyBudgetMs + replyBudgetMs) break;
      const entry = scored[index];
      let replyScore = 0;
      let mateThreat = false;
      let applied = false;
      try {
        makeGameMove(entry.move, true);
        applied = true;
        const replies = getLegalMoves();
        if (!replies.length && isCheck()) {
          mateThreat = true;
        } else {
          for (const reply of replies) {
            let value = 0;
            if (reply.captured) value += (pieceValues[reply.captured] ?? 100) * 10;
            if (reply.promotion) value += (pieceValues[reply.promotion] ?? 900) * 10;
            if (/[+#]/.test(reply.san ?? '')) value += 40;
            if (value > replyScore) replyScore = value;
          }
        }
      } catch (error) {
        replyScore = 0;
      } finally {
        if (applied) { try { undoGameMove(); } catch (error) { console.error('Could not undo large-board reply check:', error); } }
      }
      refined.push({ ...entry, score: entry.score - replyScore - (mateThreat ? 100000 : 0) });
    }
    if (refined.length) {
      refined.sort((left, right) => right.score - left.score);
      if (bot?.unrestricted) return refined[0]?.move ?? null;
      const bestScore = refined[0].score;
      const margin = botSearchMargin(bot, opening) * 6;
      const pool = refined.filter((entry) => entry.score >= bestScore - margin);
      const picked = pickFromPool(pool);
      if (picked) return picked;
    }
  }

  const bestScore = scored[0]?.score ?? -Infinity;
  const margin = botSearchMargin(bot, opening) * 6;
  const pool = scored.filter((entry) => entry.score >= bestScore - margin);
  return pickFromPool(pool) ?? scored[0]?.move ?? moves[0];
}

function releaseBotTurn(message = '') {
  aiThinking = false;
  updateGameState();
  if (message) gameMessage.textContent = message;
  renderBoard();
}

function finishBotTurn(message = '') {
  if (reviewPly !== null) clearMoveReview();
  aiThinking = false;
  const latestVerbose = game.history({ verbose: true }).at(-1);
  if (!onlineMode && !analysisMode && !puzzleMode && !replayingBotSession) ensureActiveBotSession();
  const loggedMoves = botActionLog.filter((entry) => (entry.type || 'move') === 'move').length;
  if (!onlineMode && !replayingBotSession && latestVerbose && loggedMoves < game.history().length) {
    noteBotMoveFromResult(lastAppliedMoveRecord || latestVerbose);
  }
  practiceHintMove = null;
  practiceHintStep = 0;
  const latestMove = game.history({ verbose: true }).at(-1);
  const activeBot = bots[difficultySelect.value];
  if (activeBot?.catBot && latestMove?.color !== playerColor) showCatBotDialogue(activeBot, latestMove, 'after');
  if (latestMove && botTurnStartFen && game.history().length <= 24) {
    const bot = bots[difficultySelect.value];
    if (bot) rememberBotOpeningMove(bot, botTurnStartFen, latestMove);
  }
  botTurnStartFen = '';
  if (practiceMode) {
    if (latestMove?.color !== playerColor) practiceLastBotMove = latestMove;
  }
  updateGameState();
  if (message) gameMessage.textContent = message;
  renderBoard();
  if (!onlineMode && activeBotSessionId) persistActiveBotSession();
  if (practiceMode && practiceCoachAuto && practiceMoveNeedsExplanation(game.history({ verbose: true }).at(-1))) {
    updatePracticeCoach('bot');
  }
  playPendingPremove();
}

function playPendingPremove() {
  if (game.turn() !== playerColor || isGameOver() || gameResult) {
    if (premoveQueue.length || premoveShot) {
      premoveQueue = [];
      premoveShot = null;
      renderBoard();
    }
    return;
  }
  if (premoveShot) {
    const shot = premoveShot;
    premoveShot = null;
    applyingPremove = true;
    let fired = false;
    try {
      fired = fireProjectile(shot.from, shot.to);
    } finally {
      applyingPremove = false;
    }
    if (!fired) {
      premoveQueue = [];
      gameMessage.textContent = 'Your premove shot was no longer legal and was cleared.';
      renderBoard();
      if (onlineMode) updateOnlineStatus('Premove shot cleared because it was no longer legal after your opponent’s move.');
      return;
    }
    if (onlineMode) updateOnlineStatus(`Premove shot fired at ${shot.to}.`);
    renderBoard();
    return;
  }
  if (!premoveQueue.length) return;
  const premove = premoveQueue.shift();
  const legalMove = getLegalMoves({ square: premove.from }).find((move) => move.to === premove.to
    && (!move.promotion || move.promotion === premove.promotion));
  if (!legalMove) {
    premoveQueue = [];
    gameMessage.textContent = 'Your premove was no longer legal and was cleared.';
    renderBoard();
    if (onlineMode) updateOnlineStatus('Premove cleared because it was no longer legal after your opponent’s move.');
    return;
  }
  applyingPremove = true;
  let playedMove = null;
  try {
    playedMove = playMove(legalMove.from, legalMove.to, premove.promotion, premove.customPromotionId ?? null);
  } finally {
    applyingPremove = false;
  }
  if (playedMove) {
    const remaining = premoveQueue.length;
    const nextNote = remaining
      ? ` ${remaining} more premove${remaining === 1 ? '' : 's'} queued.`
      : '';
    if (onlineMode) updateOnlineStatus(`Premove played: ${playedMove.san}.${nextNote}`);
    else gameMessage.textContent = `Premove played: ${playedMove.san}.${nextNote}`;
  } else {
    premoveQueue = [];
  }
}

function updateGameState() {
  updateClockDisplay();
  updateColorLabels();
  updateOnlineSuggestionAvailability();
  if (gameResult) return;
  if (isCheckmate()) {
    gameMessage.textContent = onlineMode
      ? onlineSpectating
        ? `Checkmate. ${game.turn() === 'w' ? 'White' : 'Black'} is checkmated.`
        : game.turn() === playerColor ? 'Checkmate. Your opponent wins.' : 'Checkmate! You win!'
      : analysisMode
        ? `Checkmate. ${game.turn() === 'w' ? 'White' : 'Black'} is checkmated.`
        : game.turn() === 'w' ? 'Checkmate. The engine wins this game.' : 'Checkmate! You win!';
    const humanScore = onlineSpectating ? 0.5 : game.turn() === playerColor ? 0 : 1;
    markGameResult(onlineSpectating ? 'draw' : humanScore === 0 ? 'defeat' : 'victory', humanScore, 'checkmate');
  } else if (isStalemate()) {
    gameMessage.textContent = customRules.noDraws
      ? `${game.turn() === 'w' ? 'White' : 'Black'} has no legal moves. Stalemate counts as a loss in this ruleset.`
      : 'Draw by stalemate.';
    const humanScore = customRules.noDraws
      ? game.turn() === playerColor ? 0 : 1
      : 0.5;
    markGameResult(humanScore === 0 ? 'defeat' : humanScore === 1 ? 'victory' : 'draw', humanScore, 'stalemate');
  } else if (isThreefoldRepetition()) {
    gameMessage.textContent = 'Draw by threefold repetition.';
    markGameResult('draw', 0.5, 'threefold');
  } else if (isInsufficientMaterial()) {
    gameMessage.textContent = 'Draw by insufficient material.';
    markGameResult('draw', 0.5, 'insufficient');
  } else if (!customRules.noDraws && Number(game.fen().split(' ')[4]) >= 100) {
    gameMessage.textContent = 'Draw by the 50-move rule.';
    markGameResult('draw', 0.5, 'fiftyMove');
  } else if (aiThinking) {
    gameMessage.textContent = 'The engine is thinking…';
  } else if (isCheck()) {
    gameMessage.textContent = onlineMode
      ? onlineSpectating
        ? `${game.turn() === 'w' ? 'White' : 'Black'} is in check.`
        : game.turn() === playerColor ? 'Check! Find a safe move.' : 'Your opponent is in check.'
      : game.turn() === 'w' ? 'Check! Find a safe move.' : 'The engine is in check.';
  } else if (onlineMode) {
    gameMessage.textContent = onlineSpectating
      ? `Spectating · ${game.turn() === 'w' ? 'White' : 'Black'} to move.`
      : !onlineReady && onlineSocket?.readyState === WebSocket.OPEN
      ? 'Waiting for another player to join.'
      : game.turn() === playerColor ? 'Your move.' : 'Your opponent is thinking.';
  } else {
    gameMessage.textContent = game.turn() === 'w' ? 'Your move.' : 'The engine is ready.';
  }
  updateOnlineSuggestionAvailability();
}

function updateOnlineSuggestionAvailability() {
  const suggestButton = document.querySelector('#suggest-move');
  suggestButton.hidden = onlineMode;
  if (!onlineMode) {
    suggestButton.disabled = suggestionPending;
    return;
  }
  suggestButton.disabled = !onlineReady
    || onlineSpectating
    || gameResult
    || isGameOver()
    || onlineSocket?.readyState !== WebSocket.OPEN;
}

function updateOnlineStatus(message) {
  document.querySelector('#online-status').textContent = message;
}

function updateSpectatorCount(count) {
  const spectatorCount = Number.isInteger(count) && count >= 0 ? count : 0;
  document.querySelector('#board-spectator-count').hidden = !onlineMode;
  document.querySelector('#board-spectator-count-label').textContent =
    `${spectatorCount} ${spectatorCount === 1 ? 'spectator' : 'spectators'}`;
  document.querySelector('#online-spectator-count').textContent =
    `Spectators: ${spectatorCount}`;
  if (onlineMode && onlineRoomCode) {
    publicRooms = publicRooms.map((room) => (
      room.code === onlineRoomCode ? { ...room, spectators: spectatorCount } : room
    ));
    renderPublicRooms();
  }
}

function saveOnlineRoomCode(code) {
  try {
    localStorage.setItem(onlineRoomStorageKey, code);
    document.querySelector('#online-room-code').value = code;
  } catch (error) {
    console.error('Could not save the online invite code for reconnecting:', error);
  }
}

function saveAuthSession(session) {
  authSession = {
    ...session,
    expires_at: session.expires_at || Math.floor(Date.now() / 1000) + Number(session.expires_in || 3600),
  };
  if (typeof session.user?.user_metadata?.username === 'string') {
    authUsername = session.user.user_metadata.username;
  }
  try {
    localStorage.setItem(authSessionStorageKey, JSON.stringify(authSession));
  } catch (error) {
    console.error('Could not save your online sign-in:', error);
    document.querySelector('#online-auth-status').textContent = 'Signed in for this tab, but browser storage is unavailable.';
  }
  updateAccountUI();
  if (authSession?.access_token) {
    void syncNotificationCenter();
    ensureNotificationRealtime();
  }
  if (!socialPanel.hidden) {
    if (activeSocialPanel === 'settings') {
      document.querySelector('#social-account-settings').textContent =
        `Account · ${authUsername || authSession.user?.email || 'signed in'}`;
    } else {
      showSocialView(activeSocialPanel || 'friends');
      refreshSocialPanel();
    }
  }
}

function clearAuthSession() {
  stopNotificationRealtime();
  authSession = null;
  authUsername = '';
  onlineIdentityVerified = false;
  socialOverview = {
    friends: [],
    incomingRequests: [],
    outgoingRequests: [],
    challengeNotifications: [],
    blockedUsers: [],
    blockedBy: [],
  };
  updateSocialBadges();
  localStorage.removeItem(authSessionStorageKey);
  updateAccountUI();
  void syncNotificationCenter();
  if (!socialPanel.hidden) refreshSocialPanel();
}

function profileEndpoint(path) {
  if (!onlineServerUrl) throw new Error('Player profiles are unavailable because the online server is not configured.');
  const endpoint = new URL(onlineServerUrl);
  endpoint.protocol = endpoint.protocol === 'wss:' ? 'https:' : 'http:';
  endpoint.pathname = path;
  endpoint.search = '';
  endpoint.hash = '';
  return endpoint;
}

async function requestPlayerProfile(username = '') {
  const ownProfile = !username;
  const endpoint = profileEndpoint(ownProfile ? '/profile/me' : `/profiles/${encodeURIComponent(username)}`);
  const headers = {};
  let session = null;
  if (authSession?.access_token) {
    try {
      session = await getValidAuthSession();
    } catch (error) {
      if (ownProfile) throw error;
      console.error('Could not refresh sign-in for public profile owner verification; loading the profile anonymously.', error);
    }
  }
  if (ownProfile) {
    if (!session?.access_token) throw new Error('Sign in to view your player profile.');
    headers.Authorization = `Bearer ${session.access_token}`;
  }
  if (!ownProfile && session?.access_token) headers.Authorization = makeAuthorizationHeader(session.access_token);
  const response = await fetchAccountService(endpoint, { headers });
  let profile;
  try {
    profile = await response.json();
  } catch {
    throw new Error('The online server returned an unreadable player profile.');
  }
  if (!response.ok) throw new Error(profile.message || 'Could not load this player profile.');
  if (ownProfile && !profile.countryCode) {
    const metadataCountryCode = authSession?.user?.user_metadata?.country_code || '';
    profile.countryCode = /^[A-Za-z]{2}$/.test(metadataCountryCode)
      ? metadataCountryCode.toUpperCase()
      : null;
  }
  return profile;
}

function populateCountryOptions() {
  const countrySelect = document.querySelector('#profile-country-select');
  const settingsCountrySelect = document.querySelector('#dock-country-select');
  const membersCountrySelect = document.querySelector('#community-member-country');
  const regionNames = new Intl.DisplayNames([navigator.language || 'en'], { type: 'region' });
  const countryCodes = 'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW'.split(' ');
  const options = countryCodes
    .map((code) => ({ code, name: regionNames.of(code) || code }))
    .sort((left, right) => left.name.localeCompare(right.name));
  for (const { code, name } of options) {
    const option = document.createElement('option');
    option.value = code;
    option.textContent = `${name} (${code})`;
    countrySelect.append(option);
    settingsCountrySelect.append(option.cloneNode(true));
    membersCountrySelect.append(option.cloneNode(true));
  }
}

function renderPlayerProfile(profile, isOwnProfile = false) {
  const card = document.querySelector('#profile-card');
  currentViewedProfile = profile;
  isOwnProfile = isOwnProfile || isCurrentUserProfile(profile);
  document.querySelector('#profile-avatar-letter').textContent = [...profile.username][0].toUpperCase();
  const avatarImage = document.querySelector('#profile-avatar-image');
  avatarImage.hidden = !profile.avatarData;
  avatarImage.removeAttribute('src');
  if (profile.avatarData) avatarImage.src = profile.avatarData;
  document.querySelector('#profile-username').replaceChildren(createCountryPlayerName(profile.username, profile.countryCode));
  document.querySelector('#player-profile-page-title').textContent = `@${profile.username}`;
  document.querySelector('#player-profile-page-description').textContent =
    isOwnProfile ? 'Your public Openboard player profile.' : `Public chess profile for @${profile.username}.`;
  document.querySelector('#profile-country').textContent = countryLabel(profile.countryCode) || 'Country not available';
  const bio = document.querySelector('#profile-bio');
  bio.textContent = profile.bio || '';
  bio.hidden = !profile.bio;
  const countryForm = document.querySelector('#profile-country-form');
  countryForm.hidden = !isOwnProfile;
  document.querySelector('#dock-country-select').value = profile.countryCode || '';
  if (isOwnProfile) {
    document.querySelector('#profile-country-select').value = profile.countryCode || '';
    document.querySelector('#profile-bio-input').value = profile.bio || '';
    pendingAvatarData = null;
  }
  renderProfileActions(profile, isOwnProfile);
  const games = Number(profile.onlineGames) || 0;
  document.querySelector('#profile-online-elo').textContent = games
    ? Number(profile.onlineElo).toLocaleString()
    : 'Unrated';
  const ratingLabel = games < 10 ? `Provisional · ${games} rated ${games === 1 ? 'game' : 'games'}` : `${games} rated games`;
  document.querySelector('#profile-online-record').textContent =
    `${profile.onlineWins}-${profile.onlineDraws}-${profile.onlineLosses} · ${ratingLabel}`;
  const chaosGames = Number(profile.onlineChaosGames) || 0;
  document.querySelector('#profile-online-chaos-elo').textContent = chaosGames
    ? Number(profile.onlineChaosElo).toLocaleString()
    : 'Unrated';
  const chaosRatingLabel = chaosGames < 10
    ? `Provisional · ${chaosGames} rated ${chaosGames === 1 ? 'game' : 'games'}`
    : `${chaosGames} rated games`;
  document.querySelector('#profile-online-chaos-record').textContent =
    `${profile.onlineChaosWins ?? 0}-${profile.onlineChaosDraws ?? 0}-${profile.onlineChaosLosses ?? 0} · ${chaosRatingLabel}`;
  const offlineCard = document.querySelector('#profile-offline-rating-card');
  const offlineChaosCard = document.querySelector('#profile-offline-chaos-rating-card');
  const showOffline = isOwnProfile && Boolean(authUsername)
    && profile.username.toLowerCase() === authUsername.toLowerCase();
  offlineCard.hidden = !showOffline;
  offlineChaosCard.hidden = !showOffline;
  if (showOffline) {
    const offline = getOfflineRating();
    document.querySelector('#profile-offline-elo').textContent = offline.rating.toLocaleString();
    const offlineRatingLabel = offline.games < 10
      ? `Provisional · ${offline.games} rated ${offline.games === 1 ? 'game' : 'games'}`
      : `${offline.games} rated games`;
    document.querySelector('#profile-offline-record').textContent =
      `${offline.wins}-${offline.draws}-${offline.losses} · ${offlineRatingLabel}`;
    const offlineChaos = getOfflineRating('chaos');
    document.querySelector('#profile-offline-chaos-elo').textContent = offlineChaos.rating.toLocaleString();
    const offlineChaosRatingLabel = offlineChaos.games < 10
      ? `Provisional · ${offlineChaos.games} rated ${offlineChaos.games === 1 ? 'game' : 'games'}`
      : `${offlineChaos.games} rated games`;
    document.querySelector('#profile-offline-chaos-record').textContent =
      `${offlineChaos.wins}-${offlineChaos.draws}-${offlineChaos.losses} · ${offlineChaosRatingLabel}`;
  }
  card.hidden = false;
}

function renderProfileActions(profile, isOwnProfile) {
  const actions = document.querySelector('#profile-actions');
  actions.hidden = isOwnProfile || isCurrentUserProfile(profile) || !profile.username;
  if (actions.hidden) return;
  const friend = socialOverview.friends.some((entry) => (
    (profile.id && entry.id === profile.id)
    || entry.username.toLowerCase() === profile.username.toLowerCase()
  ));
  const outgoingRequest = socialOverview.outgoingRequests.some((entry) => (
    entry.username.toLowerCase() === profile.username.toLowerCase()
  ));
  const incomingRequest = socialOverview.incomingRequests.find((entry) => (
    entry.username.toLowerCase() === profile.username.toLowerCase()
  ));
  const blocked = socialOverview.blockedUsers.some((entry) => entry.id === profile.id);
  const blockedBy = socialOverview.blockedBy.includes(profile.id);
  const outgoingChallenge = socialOverview.challengeNotifications.some((challenge) => (
    !challenge.isIncoming
    && challenge.status === 'pending'
    && challenge.recipientUsername.toLowerCase() === profile.username.toLowerCase()
  ));
  const addButton = document.querySelector('#profile-add-friend');
  addButton.disabled = friend || outgoingRequest || blocked || blockedBy;
  addButton.textContent = friend ? 'Friends' : outgoingRequest ? 'Request sent' : blockedBy ? 'Unavailable' : 'Add friend';
  if (incomingRequest) {
    addButton.disabled = blocked || blockedBy;
    addButton.textContent = 'Accept request';
  }
  const challengeButton = document.querySelector('#profile-challenge');
  challengeButton.disabled = blocked || blockedBy || outgoingChallenge;
  challengeButton.textContent = outgoingChallenge ? 'Challenge pending' : 'Challenge';
  const blockButton = document.querySelector('#profile-block');
  blockButton.disabled = blockedBy;
  blockButton.textContent = blocked ? 'Unblock' : blockedBy ? 'Unavailable' : 'Block';
}

async function updateOwnProfile(fields) {
  const session = await getValidAuthSession();
  if (!session?.access_token) throw new Error('Sign in to update your player profile.');
  const response = await fetchAccountService(profileEndpoint('/profile/me'), {
    method: 'PATCH',
    headers: {
      Authorization: makeAuthorizationHeader(session.access_token),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(fields),
  });
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error('The online server returned an unreadable profile response.');
  }
  if (!response.ok) throw new Error(result.message || 'Could not save your profile.');
  if (result.countryCode && authSession?.user) {
    authSession.user.user_metadata = {
      ...(authSession.user.user_metadata || {}),
      country_code: result.countryCode,
    };
    updateAccountUI();
  }
  return result;
}

async function compressProfileImage(file) {
  if (!file || !file.type.startsWith('image/')) throw new Error('Choose an image file.');
  if (file.size > 8 * 1024 * 1024) throw new Error('Choose an image smaller than 8 MB.');
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 256 / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const imageData = canvas.toDataURL('image/webp', 0.78);
  if (!imageData.startsWith('data:image/webp;base64,') || imageData.length > 170000) {
    throw new Error('This browser could not create a small WebP profile picture. Try another image.');
  }
  return imageData;
}

async function challengeProfilePlayer() {
  if (!authSession?.access_token) {
    openAccountDialog('signin');
    return;
  }
  if (!currentViewedProfile?.username) return;
  if (isCurrentUserProfile(currentViewedProfile)) {
    document.querySelector('#profile-status').textContent = 'You cannot challenge yourself.';
    renderProfileActions(currentViewedProfile, true);
    return;
  }
  profileChallengeUsername = currentViewedProfile.username;
  document.querySelector('#challenge-title').textContent = `Challenge @${profileChallengeUsername}`;
  document.querySelector('#challenge-description').textContent =
    'Play now to create a private room and send an inbox invite, or schedule a game for later.';
  document.querySelector('#challenge-status').textContent = '';
  document.querySelector('#challenge-schedule-form').hidden = true;
  document.querySelector('#challenge-scheduled-at').value = '';
  document.querySelector('#challenge-dialog').showModal();
}

async function sendProfileChallengeInvite(roomCode) {
  const username = profileChallengeUsername;
  profileChallengeUsername = '';
  if (!username) return;
  if (isCurrentUserUsername(username)) {
    document.querySelector('#online-status').textContent = 'You cannot challenge yourself.';
    return;
  }
  let copied = false;
  try {
    await navigator.clipboard.writeText(roomCode);
    copied = true;
  } catch (error) {
    console.warn('Could not copy the challenge invite code:', error);
  }
  try {
    const result = await requestSocialApi('/social/challenges', 'POST', {
      username,
      challengeType: 'now',
      roomCode,
      metadata: buildChallengeMetadata(),
    });
    await refreshSocialOverview();
    const copyMessage = copied ? 'The room code was also copied.' : `Room code: ${roomCode}.`;
    if (result.status === 'already_pending') {
      showMessage('Challenge already sent', `There is already a pending challenge to @${username}. ${copyMessage}`);
      return;
    }
    showMessage('Challenge sent', `A play-now challenge was sent to @${username}'s inbox. ${copyMessage}`);
  } catch (error) {
    console.error('Could not send the challenge notification:', error);
    showMessage('Challenge notification failed', `The private room ${roomCode} was created, but the inbox notification could not be sent: ${error.message || 'unknown error'}`);
  }
}

async function sendScheduledProfileChallenge(event) {
  event.preventDefault();
  const username = profileChallengeUsername;
  if (!username) return;
  if (isCurrentUserUsername(username)) {
    document.querySelector('#challenge-status').textContent = 'You cannot challenge yourself.';
    return;
  }
  const scheduledAt = new Date(document.querySelector('#challenge-scheduled-at').value);
  if (Number.isNaN(scheduledAt.getTime()) || scheduledAt.getTime() < Date.now() + 60_000) {
    document.querySelector('#challenge-status').textContent = 'Choose a time at least one minute in the future.';
    return;
  }
  const submit = document.querySelector('#challenge-schedule-submit');
  submit.disabled = true;
  document.querySelector('#challenge-status').textContent = 'Sending scheduled challenge…';
  try {
    const result = await requestSocialApi('/social/challenges', 'POST', {
      username,
      challengeType: 'scheduled',
      scheduledAt: scheduledAt.toISOString(),
      metadata: buildChallengeMetadata(),
    });
    await refreshSocialOverview();
    if (result.status === 'already_pending') {
      document.querySelector('#challenge-status').textContent =
        `You already have a pending challenge to @${username}.`;
      return;
    }
    profileChallengeUsername = '';
    document.querySelector('#challenge-dialog').close();
    if (currentViewedProfile) renderProfileActions(currentViewedProfile, false);
    showMessage('Scheduled challenge sent', `@${username} has a scheduled game notification in their inbox for ${scheduledAt.toLocaleString()}.`);
  } catch (error) {
    console.error('Could not send scheduled challenge:', error);
    document.querySelector('#challenge-status').textContent = error.message || 'Could not send the scheduled challenge.';
  } finally {
    submit.disabled = false;
  }
}

async function respondToGameChallenge(challengeId, accept) {
  try {
    await requestSocialApi('/social/challenges/respond', 'POST', { challengeId, accept });
    await refreshSocialOverview();
    document.querySelector('#social-panel-status').textContent =
      accept ? 'Scheduled challenge accepted.' : 'Challenge declined.';
  } catch (error) {
    console.error('Could not respond to challenge:', error);
    document.querySelector('#social-panel-status').textContent = error.message || 'Could not respond to the challenge.';
  }
}

function joinGameChallenge(challenge) {
  if (onlineSocket?.readyState === WebSocket.CONNECTING) return;
  if (onlineSocket) {
    if (onlineMode || onlineRoomCode) persistCurrentOnlineGame();
    const oldSocket = onlineSocket;
    onlineSocket = null;
    onlineReady = false;
    try { oldSocket.close(1000, 'Joining another game.'); } catch { /* ignore */ }
    onlineRoomCode = null;
    currentOnlineGameId = null;
  }
  joiningGameChallengeId = challenge.id;
  joiningGameChallengeType = challenge.challengeType;
  document.querySelector('#online-room-code').value = challenge.roomCode;
  document.querySelector('#online-password-enabled').checked = false;
  document.querySelector('#online-lobby-password').value = '';
  connectToOnlineRoom('join', challenge.roomCode);
}

async function acknowledgeJoinedGameChallenge() {
  const challengeId = joiningGameChallengeId;
  const challengeType = joiningGameChallengeType;
  if (!challengeId) return;
  joiningGameChallengeId = '';
  joiningGameChallengeType = '';
  if (challengeType === 'rematch') return;
  try {
    await requestSocialApi('/social/challenges/respond', 'POST', { challengeId, accept: true });
    await refreshSocialOverview();
    await refreshServerOnlineGames();
    updateMyGamesBadge();
    if (!document.querySelector('#my-games-page')?.hidden) renderMyGamesPage();
  } catch (error) {
    console.error('Joined the challenge room, but could not update the challenge notification:', error);
    document.querySelector('#social-panel-status').textContent =
      error.message || 'The game started, but the challenge status could not be updated.';
  }
}

async function loadPlayerProfile(username = '') {
  const status = document.querySelector('#profile-status');
  const card = document.querySelector('#profile-card');
  card.hidden = true;
  status.textContent = 'Loading player profile…';
  try {
    const profile = await requestPlayerProfile(username);
    if (authSession?.access_token) {
      try {
        await refreshSocialOverview();
      } catch (error) {
        console.error('Could not load profile social actions:', error);
      }
    } else {
      socialOverview = {
        friends: [],
        incomingRequests: [],
        outgoingRequests: [],
        challengeNotifications: [],
        blockedUsers: [],
        blockedBy: [],
      };
    }
    if (!username) authUsername = profile.username;
    renderPlayerProfile(profile, !username || profile.isOwnProfile === true);
    status.textContent = username
      ? `Public profile for @${profile.username}.`
      : 'Your player profile.';
  } catch (error) {
    console.error('Could not load player profile:', error);
    status.textContent = error.message || 'Could not load this player profile.';
  }
}

function initializeAuthSession() {
  const fragment = new URLSearchParams(location.hash.replace(/^#/, ''));
  const accessToken = fragment.get('access_token');
  if (accessToken && fragment.get('refresh_token')) {
    passwordRecoveryMode = fragment.get('type') === 'recovery';
    passwordRecoveryCodeMode = false;
    authMode = 'signin';
    saveAuthSession({
      access_token: accessToken,
      refresh_token: fragment.get('refresh_token'),
      expires_in: fragment.get('expires_in') || '3600',
      token_type: fragment.get('token_type') || 'bearer',
    });
    history.replaceState(null, '', `${location.pathname}${location.search}`);
    updateAccountUI(passwordRecoveryMode
      ? 'Choose a new password for your account.'
      : fragment.get('type') === 'signup'
        ? 'Email confirmed successfully. Your account is verified and signed in.'
        : 'Signed in. You can now join or create a lobby.');
    accountDialog.showModal();
    return;
  }

  const query = new URLSearchParams(location.search);
  const callbackError = fragment.get('error_description')
    || fragment.get('error')
    || query.get('error_description')
    || query.get('error');
  if (callbackError) {
    authMode = 'signin';
    query.delete('error');
    query.delete('error_description');
    query.delete('error_code');
    const remainingQuery = query.toString();
    history.replaceState(null, '', `${location.pathname}${remainingQuery ? `?${remainingQuery}` : ''}`);
    updateAccountUI(callbackError);
    accountDialog.showModal();
    return;
  }
  try {
    const savedSession = JSON.parse(localStorage.getItem(authSessionStorageKey) || 'null');
    if (savedSession?.access_token && savedSession?.refresh_token) authSession = savedSession;
  } catch (error) {
    console.error('Could not read the saved online sign-in:', error);
    localStorage.removeItem(authSessionStorageKey);
  }
  updateAccountUI();
  if (authSession?.access_token) {
    void syncNotificationCenter();
    ensureNotificationRealtime();
  }
}

function updateAccountUI(message = '') {
  const isSignedIn = Boolean(authSession?.access_token);
  updateSidebarAccountControls(isSignedIn);
  const usernameField = document.querySelector('#online-username-field');
  const emailField = document.querySelector('#online-email-field');
  const identityField = document.querySelector('#online-email');
  identityField.type = authMode === 'signup' ? 'email' : 'text';
  identityField.autocomplete = authMode === 'signup' ? 'email' : 'username';
  identityField.placeholder = authMode === 'signup' ? '' : 'Email or username';
  document.querySelector('#online-email-label-text').textContent =
    authMode === 'signup' ? 'Email' : 'Email or username';
  document.querySelector('#online-password-label-text').textContent =
    passwordRecoveryMode ? 'New password' : 'Password';
  document.querySelector('#online-recovery-code-field').hidden = !passwordRecoveryCodeMode;
  document.querySelector('#online-recovery-code').disabled = !passwordRecoveryCodeMode;
  document.querySelector('#online-account-password').hidden = passwordRecoveryCodeMode;
  document.querySelector('#online-account-password').autocomplete =
    passwordRecoveryMode || authMode === 'signup' ? 'new-password' : 'current-password';
  usernameField.hidden = authMode !== 'signup' || isSignedIn || passwordRecoveryMode;
  emailField.hidden = isSignedIn || passwordRecoveryMode;
  const accountState = document.querySelector('#online-account-state');
  if (isSignedIn && onlineIdentityVerified && onlinePlayerName) {
    accountState.replaceChildren(
      document.createTextNode('Signed in as '),
      createCountryPlayerName(onlinePlayerName, onlinePlayerCountryCode),
    );
  } else {
    accountState.textContent = isSignedIn
      ? `Signed in · ${authSession.user?.email || 'Openboard account'}`
      : 'Sign in or create an account';
  }
  document.querySelector('#online-username').disabled = authMode !== 'signup' || isSignedIn;
  document.querySelector('#online-email').disabled = isSignedIn;
  document.querySelector('#online-account-password').disabled = isSignedIn && !passwordRecoveryMode;
  document.querySelector('#online-auth-submit').hidden = isSignedIn && !passwordRecoveryMode;
  document.querySelector('#online-auth-mode').hidden = isSignedIn || passwordRecoveryMode || passwordRecoveryCodeMode;
  document.querySelector('#online-auth-reset').hidden = isSignedIn || authMode !== 'signin' || passwordRecoveryMode || passwordRecoveryCodeMode;
  document.querySelector('#online-auth-signout').hidden = !isSignedIn || passwordRecoveryMode;
  document.querySelector('#online-auth-submit').textContent = passwordRecoveryMode
    ? 'Update password'
    : passwordRecoveryCodeMode ? 'Verify code'
    : authMode === 'signup' ? 'Create account' : 'Sign in';
  document.querySelector('#online-auth-mode').textContent = authMode === 'signup'
    ? 'Already registered? Sign in'
    : 'Need an account? Create one';
  document.querySelector('#online-continue').hidden = !isSignedIn || passwordRecoveryMode || passwordRecoveryCodeMode;
  document.querySelector('#online-signin-required').hidden = isSignedIn && !passwordRecoveryMode && !passwordRecoveryCodeMode;
  document.querySelector('#online-play-controls').hidden = !isSignedIn || passwordRecoveryMode || passwordRecoveryCodeMode;
  if (message) document.querySelector('#online-auth-status').textContent = message;
}

function updateSidebarAccountControls(isSignedIn) {
  const profileButton = document.querySelector('#sidebar-profile');
  const profileName = document.querySelector('.sidebar-profile-name');
  const profileFlag = document.querySelector('.sidebar-profile-flag');
  document.querySelector('.sidebar-signup').hidden = isSignedIn;
  document.querySelector('.sidebar-login').hidden = isSignedIn;
  profileButton.hidden = !isSignedIn;

  if (!isSignedIn) {
    sidebarProfileRequestId += 1;
    sidebarProfileRequestFor = '';
    sidebarProfileIdentity = null;
    return;
  }

  if (!authUsername && typeof authSession.user?.user_metadata?.username === 'string') {
    authUsername = authSession.user.user_metadata.username;
  }
  const userId = authSession.user?.id || authSession.access_token;
  profileName.textContent = authUsername ? `@${authUsername}` : 'Your profile';
  profileFlag.replaceChildren();
  profileButton.setAttribute('aria-label', authUsername
    ? `Your profile, ${authUsername}`
    : 'Your profile');

  if (sidebarProfileIdentity?.userId === userId) {
    const flag = createCountryFlag(sidebarProfileIdentity.countryCode);
    if (flag) profileFlag.append(flag);
    return;
  }
  if (sidebarProfileRequestFor === userId) return;

  sidebarProfileRequestFor = userId;
  const requestId = ++sidebarProfileRequestId;
  requestPlayerProfile().then((profile) => {
    if (requestId !== sidebarProfileRequestId
      || !authSession?.access_token
      || (authSession.user?.id || authSession.access_token) !== userId) return;
    authUsername = profile.username;
    sidebarProfileIdentity = { userId, countryCode: profile.countryCode };
    profileName.textContent = `@${profile.username}`;
    profileFlag.replaceChildren();
    const flag = createCountryFlag(profile.countryCode);
    if (flag) profileFlag.append(flag);
    profileButton.setAttribute('aria-label',
      `Your profile, ${profile.username}${profile.countryCode ? `, ${countryLabel(profile.countryCode)}` : ''}`);
  }).catch((error) => {
    if (requestId === sidebarProfileRequestId) {
      console.error('Could not load sidebar profile details:', error);
    }
  });
}

function makeAuthorizationHeader(accessToken) {
  const scheme = 'Bearer';
  return `${scheme} ${accessToken}`;
}

async function fetchAccountService(input, init) {
  try {
    return await fetch(input, init);
  } catch {
    const error = new Error('The account service is unavailable right now. Try again later.');
    error.accountServiceUnavailable = true;
    throw error;
  }
}

async function requestSupabaseAuth(path, body, accessToken = '') {
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('Online accounts are not configured yet. The site owner must finish the free account-service setup.');
  }
  const response = await fetchAccountService(`${supabaseUrl}/auth/v1/${path}`, {
    method: 'POST',
    headers: {
      apikey: supabaseAnonKey,
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: makeAuthorizationHeader(accessToken) } : {}),
    },
    body: JSON.stringify(body),
  });
  let result;
  try {
    result = await response.json();
  } catch (error) {
    throw new Error(`Account service returned an unreadable response (${response.status}).`);
  }
  if (!response.ok) {
    const detail = result.msg || result.message || result.error_description || result.error;
    if (typeof detail === 'string' && /username_taken|duplicate key/i.test(detail)) {
      throw new Error('That username is already taken. Choose a different one.');
    }
    if (typeof detail === 'string' && /email not confirmed/i.test(detail)) {
      throw new Error('Confirm your email from the message we sent, then sign in.');
    }
    throw new Error(typeof detail === 'string' ? detail : 'The account service rejected that request.');
  }
  return result;
}

function getEmailConfirmationRedirectUrl() {
  const redirectUrl = new URL('./', location.href);
  redirectUrl.search = '';
  redirectUrl.hash = '';
  return redirectUrl.toString();
}

async function requestServerSignup(username, email, password) {
  if (!onlineServerUrl) {
    throw new Error('Account signup is unavailable because the online server is not configured.');
  }
  const endpoint = new URL(onlineServerUrl);
  endpoint.protocol = endpoint.protocol === 'wss:' ? 'https:' : 'http:';
  endpoint.pathname = '/auth/signup';
  endpoint.search = '';
  endpoint.hash = '';
  const response = await fetchAccountService(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username,
      email,
      password,
      redirectTo: getEmailConfirmationRedirectUrl(),
    }),
    signal: AbortSignal.timeout(10000),
  });
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error('The online server returned an unreadable signup response.');
  }
  if (!response.ok) {
    const detail = result.msg || result.message || result.error_description || result.error;
    if (response.status === 429) {
      const retryAfterSeconds = Number(response.headers.get('Retry-After'));
      const retryMinutes = Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0
        ? Math.ceil(retryAfterSeconds / 60)
        : null;
      throw new Error(retryMinutes
        ? `Too many signup attempts from this network. Please try again in about ${retryMinutes} minute${retryMinutes === 1 ? '' : 's'}.`
        : 'Too many signup attempts from this network. Please try again later.');
    }
    if (typeof detail === 'string' && /username_taken|duplicate key/i.test(detail)) {
      throw new Error('That username is already taken. Choose a different one.');
    }
    if (typeof detail === 'string' && /email not confirmed/i.test(detail)) {
      throw new Error('Confirm your email from the message we sent, then sign in.');
    }
    throw new Error(typeof detail === 'string' ? detail : 'The account service rejected that request.');
  }
  return result;
}

async function requestUsernameSignIn(username, password) {
  if (!onlineServerUrl) {
    throw new Error('Username sign-in is unavailable because the online server is not configured.');
  }
  const endpoint = new URL(onlineServerUrl);
  endpoint.protocol = endpoint.protocol === 'wss:' ? 'https:' : 'http:';
  endpoint.pathname = '/auth/username';
  endpoint.search = '';
  endpoint.hash = '';
  const response = await fetchAccountService(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error('The online server returned an unreadable sign-in response.');
  }
  if (!response.ok) {
    throw new Error(result.message || 'Username sign-in failed.');
  }
  return result;
}

async function requestPasswordReset() {
  const identity = document.querySelector('#online-email').value.trim();
  const status = document.querySelector('#online-auth-status');
  const isEmail = identity.includes('@');
  if ((!isEmail && !/^[A-Za-z0-9_]{3,20}$/.test(identity))
    || (isEmail && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identity) || identity.length > 254))) {
    status.textContent = 'Enter the email address or username linked to your account.';
    document.querySelector('#online-email').focus();
    return;
  }
  if (!onlineServerUrl) {
    status.textContent = 'Password recovery is unavailable because the online server is not configured.';
    return;
  }
  const endpoint = new URL(onlineServerUrl);
  endpoint.protocol = endpoint.protocol === 'wss:' ? 'https:' : 'http:';
  endpoint.pathname = '/auth/recover';
  endpoint.search = '';
  endpoint.hash = '';
  try {
    const response = await fetchAccountService(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identity,
        redirectTo: `${location.origin}${location.pathname}`,
      }),
    });
    let result;
    try {
      result = await response.json();
    } catch {
      throw new Error('The online server returned an unreadable password-recovery response.');
    }
    if (!response.ok) throw new Error(result.message || 'Password recovery is unavailable.');
    passwordRecoveryCodeMode = true;
    document.querySelector('#online-recovery-code').value = '';
    updateAccountUI('If an account exists for that email or username, a six-digit recovery code has been sent to its linked email address.');
    document.querySelector('#online-recovery-code').focus();
  } catch (error) {
    console.error('Password reset request failed:', error);
    status.textContent = error.message || 'Could not request a password reset. Please try again.';
  }
}

async function verifyPasswordRecoveryCode() {
  const endpoint = new URL(onlineServerUrl);
  endpoint.protocol = endpoint.protocol === 'wss:' ? 'https:' : 'http:';
  endpoint.pathname = '/auth/verify-recovery';
  endpoint.search = '';
  endpoint.hash = '';
  const response = await fetchAccountService(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      identity: document.querySelector('#online-email').value.trim(),
      token: document.querySelector('#online-recovery-code').value.trim(),
    }),
  });
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error('The online server returned an unreadable recovery response.');
  }
  if (!response.ok) throw new Error(result.message || 'The recovery code is invalid or expired.');
  passwordRecoveryCodeMode = false;
  passwordRecoveryMode = true;
  saveAuthSession(result);
  updateAccountUI('Code verified. Choose a new password for your account.');
}

async function updateRecoveredPassword(password) {
  if (!authSession?.access_token) {
    throw new Error('Your password reset link has expired. Request a new reset email.');
  }
  const response = await fetchAccountService(`${supabaseUrl}/auth/v1/user`, {
    method: 'PUT',
    headers: {
      apikey: supabaseAnonKey,
      Authorization: makeAuthorizationHeader(authSession.access_token),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ password }),
  });
  let user;
  try {
    user = await response.json();
  } catch {
    throw new Error(`Account service returned an unreadable response (${response.status}).`);
  }
  if (!response.ok) {
    const detail = user.msg || user.message || user.error_description || user.error;
    throw new Error(typeof detail === 'string' ? detail : 'Could not update your password.');
  }
  passwordRecoveryMode = false;
  passwordRecoveryCodeMode = false;
  saveAuthSession({ ...authSession, user });
  document.querySelector('#online-account-password').value = '';
  updateAccountUI('Password updated. Your account is ready to use.');
}

async function checkUsernameAvailable(username) {
  const profileUrl = new URL(`${supabaseUrl}/rest/v1/profiles`);
  profileUrl.searchParams.set('username_key', `eq.${username.toLowerCase()}`);
  profileUrl.searchParams.set('select', 'id');
  const response = await fetchAccountService(profileUrl, {
    headers: { apikey: supabaseAnonKey },
  });
  if (!response.ok) throw new Error('Could not check username availability. Try again.');
  const profiles = await response.json();
  return Array.isArray(profiles) && profiles.length === 0;
}

async function getValidAuthSession() {
  if (!authSession?.refresh_token) return null;
  if (Number(authSession.expires_at) > Math.floor(Date.now() / 1000) + 60) return authSession;
  try {
    const refreshed = await requestSupabaseAuth('token?grant_type=refresh_token', {
      refresh_token: authSession.refresh_token,
    });
    saveAuthSession(refreshed);
    return authSession;
  } catch (error) {
    if (error?.accountServiceUnavailable) {
      const unavailable = new Error('Could not refresh your sign-in because the account service could not be reached. Check your connection and try again.');
      unavailable.accountServiceUnavailable = true;
      throw unavailable;
    }
    clearAuthSession();
    document.querySelector('#online-auth-status').textContent = 'Your sign-in expired. Sign in again to continue.';
    throw error;
  }
}

async function submitOnlineAuth() {
  if (passwordRecoveryCodeMode) {
    const code = document.querySelector('#online-recovery-code').value.trim();
    const status = document.querySelector('#online-auth-status');
    if (!/^\d{6}$/.test(code)) {
      status.textContent = 'Enter the six-digit code from your recovery email.';
      return;
    }
    const submit = document.querySelector('#online-auth-submit');
    submit.disabled = true;
    status.textContent = 'Verifying your recovery code…';
    try {
      await verifyPasswordRecoveryCode();
    } catch (error) {
      console.error('Password recovery code verification failed:', error);
      status.textContent = error.message || 'Could not verify the recovery code. Please try again.';
    } finally {
      submit.disabled = false;
    }
    return;
  }
  if (passwordRecoveryMode) {
    const newPassword = document.querySelector('#online-account-password').value;
    const status = document.querySelector('#online-auth-status');
    if (newPassword.length < 8 || newPassword.length > 72) {
      status.textContent = 'Passwords must be between 8 and 72 characters.';
      return;
    }
    const submit = document.querySelector('#online-auth-submit');
    submit.disabled = true;
    status.textContent = 'Updating your password…';
    try {
      await updateRecoveredPassword(newPassword);
    } catch (error) {
      console.error('Password update failed:', error);
      status.textContent = error.message || 'Could not update your password. Request a new reset link and try again.';
    } finally {
      submit.disabled = false;
    }
    return;
  }
  const identity = document.querySelector('#online-email').value.trim();
  const email = identity.toLowerCase();
  const emailInput = document.querySelector('#online-email');
  const password = document.querySelector('#online-account-password').value;
  const username = document.querySelector('#online-username').value.trim();
  const status = document.querySelector('#online-auth-status');
  const submit = document.querySelector('#online-auth-submit');
  if (!supabaseUrl || !supabaseAnonKey) {
    status.textContent = 'Online accounts are not configured yet. The owner needs to finish the free hosting setup.';
    return;
  }
  const usernameSignIn = authMode === 'signin' && !identity.includes('@');
  const validSignInEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identity) && identity.length <= 254;
  const validIdentity = authMode === 'signup'
    ? emailInput.checkValidity()
    : usernameSignIn
      ? /^[A-Za-z0-9_]{3,20}$/.test(identity)
      : validSignInEmail;
  if (!validIdentity || !password) {
    status.textContent = authMode === 'signin'
      ? 'Enter a valid email address or username and password.'
      : 'Enter a valid email address and password.';
    return;
  }
  if (authMode === 'signup' && !/^[A-Za-z0-9_]{3,20}$/.test(username)) {
    status.textContent = 'Usernames must be 3–20 letters, numbers, or underscores.';
    return;
  }
  if (password.length < 8 || password.length > 72) {
    status.textContent = 'Passwords must be between 8 and 72 characters.';
    return;
  }

  submit.disabled = true;
  status.textContent = authMode === 'signup' ? 'Creating your account…' : 'Signing in…';
  try {
    if (authMode === 'signup') {
      if (!await checkUsernameAvailable(username)) {
        throw new Error('That username is already taken. Choose a different one.');
      }
      const session = await requestServerSignup(username, email, password);
      if (!session.access_token || !session.refresh_token) {
        document.querySelector('#online-account-password').value = '';
        authMode = 'signin';
        updateAccountUI(`Confirmation email sent to ${email}. Open its link to verify your account, then sign in here. You do not need to create another account.`);
        return;
      }
      saveAuthSession(session);
      document.querySelector('#online-account-password').value = '';
      status.textContent = `Account created and signed in as @${username}.`;
      accountDialog.close();
      openOnlineDialog('friends');
    } else {
      const session = usernameSignIn
        ? await requestUsernameSignIn(identity, password)
        : await requestSupabaseAuth('token?grant_type=password', { email, password });
      if (!session.access_token || !session.refresh_token) {
        throw new Error('Sign-in did not return a session. Check the email and password, then try again.');
      }
      saveAuthSession(session);
      document.querySelector('#online-account-password').value = '';
      status.textContent = 'Signed in. You can now join or create a lobby.';
      accountDialog.close();
      openOnlineDialog('friends');
    }
  } catch (error) {
    console.error('Online account request failed:', error);
    status.textContent = error.message || 'The account request failed. Please try again.';
  } finally {
    submit.disabled = false;
  }
}

async function signOutOnlineAccount() {
  try {
    const session = await getValidAuthSession();
    if (session?.access_token) await requestSupabaseAuth('logout', {}, session.access_token);
    clearAuthSession();
    document.querySelector('#online-auth-status').textContent = 'You have signed out.';
  } catch (error) {
    console.error('Could not sign out from the account service:', error);
    clearAuthSession();
    document.querySelector('#online-auth-status').textContent = 'Signed out on this device. The account service could not revoke the remote session.';
  }
}

function renderPublicRooms() {
  const list = document.querySelector('#public-room-list');
  list.replaceChildren();
  const availableRooms = publicRooms;
  if (!availableRooms.length) {
    const empty = document.createElement('p');
    empty.className = 'public-room-empty';
    empty.textContent = 'No public games right now. Create one and invite someone to join.';
    list.append(empty);
    return;
  }

  for (const room of availableRooms) {
    const card = document.createElement('div');
    card.className = 'public-room-card';
    card.setAttribute('role', 'listitem');
    const copy = document.createElement('div');
    copy.className = 'public-room-copy';
    const name = document.createElement('strong');
    name.textContent = room.name;
    const details = document.createElement('span');
    details.textContent = room.inProgress
      ? `Live game · ${room.code}`
      : `Waiting for a player · ${room.code}`;
    const variantLabel = document.createElement('span');
    variantLabel.className = 'public-room-variant';
    variantLabel.textContent = room.variantLabel || 'Standard chess';
    const connectToRoom = (action) => {
      const password = room.locked ? window.prompt(`Password for “${room.name}”`) : '';
      if (room.locked && password === null) return;
      connectToOnlineRoom(action, room.code, password || '');
    };
    copy.append(name, details);
    if (room.host) {
      details.replaceChildren();
      if (room.inProgress) {
        details.append(createCountryPlayerName(room.host, room.hostCountryCode));
        if (!room.hostOnline) details.append(document.createTextNode(' (reconnecting)'));
        details.append(document.createTextNode(' vs '));
        if (room.opponent) {
          details.append(createCountryPlayerName(room.opponent, room.opponentCountryCode));
          if (!room.opponentOnline) details.append(document.createTextNode(' (reconnecting)'));
        } else {
          details.append(document.createTextNode('…'));
        }
        details.append(document.createTextNode(` · ${room.locked ? 'Password required · ' : ''}${room.code}`));
      } else {
        details.append(document.createTextNode('Hosted by '));
        details.append(createCountryPlayerName(room.host, room.hostCountryCode));
        if (!room.hostOnline) details.append(document.createTextNode(' (reconnecting)'));
        details.append(document.createTextNode(` · ${room.locked ? 'Password required · ' : ''}${room.code}`));
      }
    }
    copy.append(variantLabel);
    const spectatorCount = document.createElement('span');
    spectatorCount.className = 'public-room-spectator-count';
    spectatorCount.textContent = `Spectators: ${room.spectators || 0}`;
    copy.append(spectatorCount);
    const canReconnect = (room.host === onlinePlayerName && !room.hostOnline)
      || (room.opponent === onlinePlayerName && !room.opponentOnline);
    const canJoin = canReconnect || room.canJoin === true
      || (!room.isYourGame && room.canJoin === undefined
        && (room.joinable || (!room.inProgress && room.joinable === undefined)));
    if (canJoin) {
      const join = document.createElement('button');
      join.className = 'primary-button';
      join.type = 'button';
      join.textContent = canReconnect ? 'Reconnect' : 'Join';
      join.addEventListener('click', () => connectToRoom('join-public'));
      card.append(copy, join);
    } else {
      card.append(copy);
    }
    if (room.canWatch !== false && !room.isYourGame) {
      const watch = document.createElement('button');
      watch.className = room.inProgress ? 'primary-button' : 'secondary-button';
      watch.type = 'button';
      watch.textContent = 'Watch';
      watch.addEventListener('click', () => connectToRoom('watch'));
      card.append(watch);
    }
    list.append(card);
  }
}

function requestPublicRooms() {
  if (!authSession?.access_token) {
    document.querySelector('#public-room-list').replaceChildren();
    const empty = document.createElement('p');
    empty.className = 'public-room-empty';
    empty.textContent = 'Create an account and sign in to browse public lobbies.';
    document.querySelector('#public-room-list').append(empty);
    updateOnlineStatus('Sign in to your Openboard account to browse public lobbies.');
    return;
  }
  if (onlineSocket?.readyState === WebSocket.OPEN) {
    updateOnlineStatus('Refreshing public games…');
    onlineSocket.send(JSON.stringify({ type: 'list-public-rooms' }));
    return;
  }
  if (onlineSocket?.readyState === WebSocket.CONNECTING) return;
  publicRooms = [];
  renderPublicRooms();
  document.querySelector('#public-room-list .public-room-empty').textContent = 'Connecting to the room server…';
  connectToOnlineRoom('browse');
}

function selectOnlineTab(tab) {
  const friendsSelected = tab === 'friends';
  document.querySelector('#online-friends-tab').setAttribute('aria-selected', String(friendsSelected));
  document.querySelector('#online-public-tab').setAttribute('aria-selected', String(!friendsSelected));
  document.querySelector('#online-friends-tab').classList.toggle('active', friendsSelected);
  document.querySelector('#online-public-tab').classList.toggle('active', !friendsSelected);
  document.querySelector('#online-friends-panel').hidden = !friendsSelected;
  document.querySelector('#online-public-panel').hidden = friendsSelected;
  if (!friendsSelected) requestPublicRooms();
}

function supportedOnlineBoardSize() {
  return isChessWarsRules(customRules) && Number(customRules.boardSize) === chaosArmySize ? chaosArmySize : 8;
}

function onlineLobbyStartingSetup() {
  const boardSize = supportedOnlineBoardSize();
  const rowMatches = (fen) => typeof fen === 'string' && fen
    && fen.split(' ')[0]?.split('/').length === boardSize;
  const pieceIds = (ids) => (ids && typeof ids === 'object' ? ids : {});
  if (rowMatches(lobbyStartingFen)) {
    return { fen: lobbyStartingFen, pieceIds: pieceIds(lobbyStartingPieceIds), custom: lobbyStartingFen !== standardStartingFen };
  }
  if (rowMatches(selectedStartingFen)) {
    return { fen: selectedStartingFen, pieceIds: pieceIds(selectedStartingPieceIds), custom: selectedStartingFen !== standardStartingFen };
  }
  if (isChessWarsRules(customRules) && boardSize === chaosArmySize) {
    const presetArmy = chessWarsArmySetup('war-conquest');
    return { fen: presetArmy.fen, pieceIds: presetArmy.pieceIds, custom: false, preset: true };
  }
  return { fen: standardStartingFen, pieceIds: {}, custom: false };
}

function updateOnlineStartingPositionSummary() {
  const setup = onlineLobbyStartingSetup();
  const element = document.querySelector('#online-position-summary');
  if (!element) return;
  element.textContent = setup.custom
    ? 'Custom starting position ready ↗'
    : setup.preset ? 'Chess Wars starting army ↗' : 'Standard starting position ↗';
}

function openOnlineDialog(tab = 'friends') {
  updateGameModeSummary();
  updateOnlineStartingPositionSummary();
  updateOnlineChallengeSummary();
  selectOnlineTab(tab);
  onlineDialog.showModal();
}

function openAccountDialog(mode = authMode) {
  if (!authSession?.access_token) authMode = mode;
  updateAccountUI();
  accountDialog.showModal();
}

const sidebarSections = {
  play: {
    title: 'Play',
    items: [
      { icon: '♟', label: 'Computer', action: 'computer' },
      { icon: '♟', label: 'Play Online', action: 'online' },
      { icon: '♟', label: 'Play Bots', action: 'bots' },
      { icon: '✦', label: 'Play Coach', action: 'coach' },
      { icon: '🏅', label: 'Tournaments', action: 'coming-soon' },
      { icon: '♞', label: 'Variants', action: 'variants' },
      { icon: '▤', label: 'Game History', action: 'history' },
    ],
  },
  puzzles: {
    title: 'Puzzles',
    items: [
      { icon: '🧩', label: 'Puzzle', action: 'puzzle' },
      { icon: '🟩', label: 'Daily Puzzle', action: 'daily-puzzle' },
      { icon: '↻', label: 'Next Puzzle', action: 'puzzle-next' },
      { icon: '?', label: 'Puzzle Hint', action: 'puzzle-hint' },
      { icon: '⚡', label: 'Puzzle Rush', action: 'coming-soon' },
      { icon: '⚔', label: 'Puzzle Battle', action: 'coming-soon' },
      { icon: '▧', label: 'Custom Puzzles', action: 'coming-soon' },
    ],
  },
  learn: {
    title: 'Learn',
    items: [
      { icon: '♟', label: 'Openboard Chess Academy', action: 'academy' },
      { icon: '🎓', label: 'Beginner Tutorial', action: 'tutorial' },
      { icon: '♟', label: 'Guided Practice vs Bot', action: 'practice' },
      { icon: '📘', label: 'Opening & Move Notes', action: 'opening-notes' },
      { icon: '♟', label: 'Chess Rules', action: 'rules' },
    ],
  },
  train: {
    title: 'Train',
    items: [
      { icon: '⌕', label: 'Analyze Position', action: 'analysis' },
      { icon: '✦', label: 'Suggest a Move', action: 'suggest' },
    ],
  },
  watch: {
    title: 'Watch',
    items: [
      { icon: '◉', label: 'Public Games', action: 'watch' },
      { icon: '⌕', label: 'Watch by Invite Code', action: 'watch-invite' },
    ],
  },
  community: {
    title: 'Community',
    items: [
      { icon: '◎', label: 'Members & Profiles', action: 'members' },
    ],
  },
  other: {
    title: 'Other',
    items: [
      { icon: '📣', label: 'Announcements', action: 'announcements' },
      { icon: '♪', label: 'Sound Settings', action: 'settings' },
      { icon: '▤', label: 'Display Settings', action: 'display-settings' },
      { icon: '?', label: 'Help & Support', action: 'help' },
    ],
  },
};

function renderSidebarSubmenu(section) {
  const submenu = document.querySelector('#sidebar-submenu');
  const menu = sidebarSections[section];
  if (!menu) return;
  submenu.replaceChildren();
  const submenuHeader = document.createElement('div');
  submenuHeader.className = 'sidebar-submenu-header';
  const heading = document.createElement('h2');
  heading.textContent = menu.title;
  const closeButton = document.createElement('button');
  closeButton.className = 'sidebar-submenu-close';
  closeButton.type = 'button';
  closeButton.dataset.closeSubmenu = '';
  closeButton.setAttribute('aria-label', 'Close submenu');
  closeButton.textContent = '×';
  submenuHeader.append(heading, closeButton);
  submenu.append(submenuHeader);
  const items = menu.items.filter((item) =>
    puzzleMode || !['puzzle-next', 'puzzle-hint'].includes(item.action));
  for (const item of items) {
    const button = document.createElement('button');
    button.className = 'sidebar-submenu-item';
    button.type = 'button';
    button.dataset.menuAction = item.action;
    const icon = document.createElement('span');
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = item.icon;
    const label = document.createElement('span');
    label.textContent = item.label;
    button.append(icon, label);
    submenu.append(button);
  }
  submenu.hidden = false;
}

function closeSidebar() {
  const sidebar = document.querySelector('#site-sidebar');
  if (!sidebar.classList.contains('open')) return;
  closeSocialPanel();
  const notificationPanel = document.querySelector('#notification-dropdown');
  if (notificationPanel && !notificationPanel.hidden && notificationPanel.dataset.placement === 'sidebar') {
    closeNotificationPanel();
  }
  sidebar.classList.remove('open');
  document.querySelector('#sidebar-submenu').hidden = true;
  document.querySelectorAll('.sidebar-section').forEach((button) => {
    button.classList.remove('active');
    button.setAttribute('aria-expanded', 'false');
  });
  sidebar.setAttribute('aria-hidden', 'true');
  sidebar.inert = true;
  document.querySelector('#sidebar-backdrop').hidden = true;
  const menuToggle = document.querySelector('#menu-toggle');
  menuToggle.setAttribute('aria-expanded', 'false');
  menuToggle.setAttribute('aria-label', 'Open navigation menu');
  menuToggle.textContent = '☰';
  document.body.classList.remove('sidebar-open');
  menuToggle.focus();
}

function renderAppPage() {
  const params = new URLSearchParams(location.search);
  const isProfilesPage = params.get('page') === 'profiles';
  const isPlayerProfilePage = params.get('page') === 'profile';
  const isMyGamesPage = params.get('page') === 'my-games';
  const isChallengesPage = params.get('page') === 'challenges';
  const myGamesPageElement = document.querySelector('#my-games-page');
  const challengesPageElement = document.querySelector('#challenges-page');
  gamePage.hidden = isProfilesPage || isPlayerProfilePage || isMyGamesPage || isChallengesPage;
  profilesPage.hidden = !isProfilesPage;
  playerProfilePage.hidden = !isPlayerProfilePage;
  if (myGamesPageElement) myGamesPageElement.hidden = !isMyGamesPage;
  if (challengesPageElement) challengesPageElement.hidden = !isChallengesPage;
  if (isMyGamesPage) {
    myGamesTab = ['active', 'history'].includes(params.get('tab')) ? params.get('tab') : 'active';
    renderMyGamesPage();
    void loadBotGameSessions();
    if (authSession?.access_token) {
      refreshSocialOverview().catch(() => {});
      refreshServerOnlineGames().then(() => renderMyGamesPage()).catch(() => {});
      refreshNotifications();
    }
    return;
  }
  if (isChallengesPage) {
    challengesTab = ['received', 'sent'].includes(params.get('tab')) ? params.get('tab') : 'received';
    renderChallengesPage();
    if (authSession?.access_token) {
      refreshSocialOverview().catch(() => {});
      refreshNotifications();
    }
    return;
  }
  if (!isProfilesPage && !isPlayerProfilePage) return;
  if (isProfilesPage) loadCommunityMembers();
  const username = params.get('username');
  if (isProfilesPage) {
    document.querySelector('#profile-search-input').value = '';
    document.querySelector('#profile-card').hidden = true;
    document.querySelector('#profile-status').textContent = '';
    return;
  }
  if (username && /^[A-Za-z0-9_]{3,20}$/.test(username)) {
    loadPlayerProfile(username);
  } else if (authSession?.access_token) {
    loadPlayerProfile();
  } else {
    document.querySelector('#profile-card').hidden = true;
    document.querySelector('#profile-status').textContent =
      'Sign in to view your player profile, or visit a profile from the Members directory.';
  }
}

function navigateToAppPage(page = '', username = '', replace = false) {
  const url = new URL(location.href);
  if (page) url.searchParams.set('page', page);
  else url.searchParams.delete('page');
  if (username) url.searchParams.set('username', username);
  else url.searchParams.delete('username');
  history[replace ? 'replaceState' : 'pushState']({ page }, '', url);
  renderAppPage();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function openProfilesPage() {
  if (authUsername) {
    navigateToAppPage('profile', authUsername);
  } else {
    navigateToAppPage('profiles');
    document.querySelector('#profile-search-input').focus();
  }
}

function openPlayerProfile(username) {
  navigateToAppPage('profile', username);
}

function openCommunityMembers() {
  navigateToAppPage('profiles');
  document.querySelector('#community-member-query').focus();
}

async function loadCommunityMembers() {
  const requestId = ++communityMembersRequestId;
  const status = document.querySelector('#community-members-status');
  const list = document.querySelector('#community-member-list');
  status.textContent = 'Loading community members…';
  list.replaceChildren();
  if (authSession?.access_token) {
    try {
      await refreshSocialOverview();
    } catch (error) {
      console.error('Could not load friend data for the members directory:', error);
    }
    if (requestId !== communityMembersRequestId) return;
  }
  const query = document.querySelector('#community-member-query').value.trim();
  const country = document.querySelector('#community-member-country').value;
  const rated = document.querySelector('#community-member-rated').checked;
  const sort = document.querySelector('#community-member-sort').value;
  if (query && !/^[A-Za-z0-9_]{1,20}$/.test(query)) {
    status.textContent = 'Search usernames using letters, numbers, and underscores.';
    return;
  }
  try {
    const endpoint = profileEndpoint('/community/members');
    if (query) endpoint.searchParams.set('search', query);
    if (country) endpoint.searchParams.set('country', country);
    if (rated) endpoint.searchParams.set('rated', 'true');
    if (sort !== 'name') endpoint.searchParams.set('sort', sort);
    const response = await fetchAccountService(endpoint, { headers: { Accept: 'application/json' } });
    let result;
    try {
      result = await response.json();
    } catch {
      throw new Error('The members directory returned an unreadable response.');
    }
    if (!response.ok) throw new Error(result.message || 'Could not load community members.');
    if (requestId !== communityMembersRequestId) return;
    if (result.message) {
      status.textContent = result.message;
      return;
    }
    for (const member of result.members || []) {
      const item = document.createElement('li');
      item.className = 'community-member';
      const avatar = createSocialAvatar(member.username, member.avatarData);
      avatar.classList.add('community-member-avatar');
      const identity = document.createElement('div');
      identity.className = 'community-member-identity';
      const link = document.createElement('button');
      link.type = 'button';
      link.className = 'community-member-profile';
      link.append(createCountryPlayerName(member.username, member.countryCode));
      link.addEventListener('click', () => openPlayerProfile(member.username));
      const rating = document.createElement('small');
      rating.textContent = member.onlineElo == null
        ? 'Unrated'
        : `${Number(member.onlineElo).toLocaleString()} online · ${member.onlineGames} games`;
      identity.append(link, rating);
      const actions = document.createElement('div');
      actions.className = 'community-member-actions';
      const viewButton = document.createElement('button');
      viewButton.type = 'button';
      viewButton.className = 'secondary-button';
      viewButton.textContent = 'View profile';
      viewButton.addEventListener('click', () => openPlayerProfile(member.username));
      const friendButton = document.createElement('button');
      friendButton.type = 'button';
      friendButton.className = 'secondary-button';
      const isYou = authSession?.user?.id === member.id
        || [authUsername, authSession?.user?.user_metadata?.username]
          .filter(Boolean)
          .some((username) => username.toLowerCase() === member.username.toLowerCase());
      const isFriend = socialOverview.friends.some((friend) => (
        (member.id && friend.id === member.id)
        || (friend.username && friend.username.toLowerCase() === member.username.toLowerCase())
      ));
      const outgoingRequest = socialOverview.outgoingRequests.some((entry) => entry.username.toLowerCase() === member.username.toLowerCase());
      const incomingRequest = socialOverview.incomingRequests.find((entry) => entry.username.toLowerCase() === member.username.toLowerCase());
      const blocked = socialOverview.blockedUsers.some((entry) => entry.id === member.id);
      const blockedBy = socialOverview.blockedBy.includes(member.id);
      friendButton.textContent = isYou ? 'You'
        : isFriend ? 'Friends'
        : incomingRequest ? 'Accept request'
          : outgoingRequest ? 'Request sent'
            : blocked || blockedBy ? 'Unavailable'
              : 'Add friend';
      friendButton.disabled = isYou || isFriend || outgoingRequest || blocked || blockedBy;
      friendButton.addEventListener('click', async () => {
        if (!authSession?.access_token) {
          openAccountDialog('signin');
          return;
        }
        friendButton.disabled = true;
        try {
          if (incomingRequest) {
            await requestSocialApi('/social/friends/respond', 'POST', {
              requestId: incomingRequest.id,
              accept: true,
            });
          } else {
            await requestSocialApi('/social/friends/request', 'POST', { username: member.username });
          }
          await refreshSocialOverview();
          await loadCommunityMembers();
        } catch (error) {
          document.querySelector('#community-members-status').textContent =
            error.message || 'Could not send the friend request.';
          friendButton.disabled = false;
        }
      });
      actions.append(viewButton, friendButton);
      item.append(avatar, identity, actions);
      list.append(item);
    }
    const count = (result.members || []).length;
    status.textContent = count
      ? `${count} member${count === 1 ? '' : 's'} shown${count === 50 ? ' · refine your search for more' : ''}.`
      : 'No members match these filters.';
  } catch (error) {
    console.error('Could not load community members:', error);
    if (requestId === communityMembersRequestId) {
      status.textContent = error.message || 'Could not load community members.';
    }
  }
}

function createCountryFlag(countryCode) {
  const code = typeof countryCode === 'string' ? countryCode.toLowerCase() : '';
  if (!/^[a-z]{2}$/.test(code)) return null;
  const flag = document.createElement('span');
  flag.className = 'country-flag-wrap';
  flag.setAttribute('role', 'img');
  flag.setAttribute('aria-label', `${countryLabel(code.toUpperCase()) || code.toUpperCase()} flag`);
  const image = document.createElement('img');
  image.className = 'country-flag';
  image.src = new URL(`flags/4x3/${code}.svg`, document.baseURI).href;
  image.alt = '';
  image.width = 20;
  image.height = 15;
  image.decoding = 'async';
  const fallback = document.createElement('span');
  fallback.className = 'country-flag-fallback';
  fallback.textContent = code.toUpperCase();
  fallback.hidden = true;
  image.addEventListener('error', () => {
    image.hidden = true;
    fallback.hidden = false;
  }, { once: true });
  flag.append(image, fallback);
  return flag;
}

function createCountryPlayerName(username, countryCode) {
  const label = document.createElement('span');
  label.className = 'country-player-name';
  const flag = createCountryFlag(countryCode);
  if (flag) label.append(flag);
  const name = document.createElement('span');
  name.textContent = `@${username}`;
  label.append(name);
  return label;
}

function setCountryPlayerName(element, username, countryCode) {
  element.replaceChildren(createCountryPlayerName(username, countryCode));
}

function countryLabel(countryCode) {
  if (!/^[A-Z]{2}$/.test(countryCode || '')) return '';
  return new Intl.DisplayNames([navigator.language || 'en'], { type: 'region' }).of(countryCode);
}

function isCurrentUserProfile(profile) {
  if (!authSession?.access_token || !profile) return false;
  return window.openboardProfileUtils.isOwnProfile(profile, {
    userId: authSession.user?.id,
    usernames: [authUsername, authSession.user?.user_metadata?.username],
  });
}

function isCurrentUserUsername(username) {
  return Boolean(username && [authUsername, authSession?.user?.user_metadata?.username]
    .filter(Boolean)
    .some((currentUsername) => username.toLowerCase() === currentUsername.toLowerCase()));
}

async function requestSocialApi(path, method = 'GET', body) {
  const session = await getValidAuthSession();
  if (!session?.access_token) throw new Error('Sign in to use friends and notifications.');
  const endpoint = profileEndpoint(path);
  let response;
  try {
    response = await fetchAccountService(endpoint, {
      method,
      headers: {
        Authorization: makeAuthorizationHeader(session.access_token),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(15000),
    });
  } catch (error) {
    if (error?.accountServiceUnavailable) {
      const unavailable = new Error('The social service could not be reached. Check your connection and try again.');
      unavailable.accountServiceUnavailable = true;
      throw unavailable;
    }
    throw error;
  }
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error('The online server returned an unreadable social response.');
  }
  if (!response.ok) throw new Error(result.message || 'The social service could not complete that request.');
  return result;
}

const announcementSeenStorageKey = 'openboard-announcements-seen-v1';
const announcements = Array.isArray(window.OpenboardAnnouncements)
  ? window.OpenboardAnnouncements.filter((entry) => entry && typeof entry.id === 'string'
    && typeof entry.title === 'string')
  : [];

function getSeenAnnouncementIds() {
  try {
    const seen = JSON.parse(localStorage.getItem(announcementSeenStorageKey) || '[]');
    return Array.isArray(seen) ? seen.filter((id) => typeof id === 'string') : [];
  } catch (error) {
    console.error('Could not load seen announcements:', error);
    return [];
  }
}

function getUnseenAnnouncements() {
  const seen = new Set(getSeenAnnouncementIds());
  return announcements.filter((entry) => !seen.has(entry.id));
}

function updateAnnouncementBadge() {
  const badge = document.querySelector('[data-social-badge="announcements"]');
  if (!badge) return;
  const count = getUnseenAnnouncements().length;
  badge.hidden = count === 0;
  badge.textContent = count > 9 ? '9+' : String(count);
  badge.setAttribute('aria-label', `${count} unread announcements`);
}

function markAnnouncementsSeen() {
  try {
    localStorage.setItem(announcementSeenStorageKey, JSON.stringify(announcements.map((entry) => entry.id)));
  } catch (error) {
    console.error('Could not save seen announcements:', error);
  }
  updateAnnouncementBadge();
}

function renderAnnouncementItems(listElement, entries, emptyMessage) {
  listElement.replaceChildren();
  if (!entries.length) {
    const empty = document.createElement('li');
    empty.className = 'social-empty';
    empty.textContent = emptyMessage;
    listElement.append(empty);
    return;
  }
  for (const entry of entries) {
    const card = document.createElement('li');
    card.className = 'announcement-card';
    const heading = document.createElement('div');
    heading.className = 'announcement-heading';
    const title = document.createElement('strong');
    title.textContent = entry.title;
    const time = document.createElement('time');
    if (entry.date) time.dateTime = entry.date;
    time.textContent = entry.date || '';
    heading.append(title, time);
    card.append(heading);
    if (Array.isArray(entry.changes) && entry.changes.length) {
      const changes = document.createElement('ul');
      changes.className = 'announcement-changes';
      for (const change of entry.changes) {
        const item = document.createElement('li');
        item.textContent = String(change);
        changes.append(item);
      }
      card.append(changes);
    }
    listElement.append(card);
  }
}

function openAnnouncementsDialog() {
  renderAnnouncementItems(
    document.querySelector('#announcements-dialog-list'),
    announcements,
    'No announcements yet.',
  );
  const dialog = document.querySelector('#announcements-dialog');
  if (!dialog.open) dialog.showModal();
  markAnnouncementsSeen();
}

function dismissAnnouncementPopup() {
  markAnnouncementsSeen();
  const dialog = document.querySelector('#announcement-popup-dialog');
  if (dialog.open) dialog.close();
}

function showAnnouncementPopup() {
  const unseen = getUnseenAnnouncements();
  if (!unseen.length) return;
  const dialog = document.querySelector('#announcement-popup-dialog');
  if (dialog.open) return;
  renderAnnouncementItems(
    document.querySelector('#announcement-popup-list'),
    unseen,
    'No announcements yet.',
  );
  document.querySelector('#announcement-popup-lead').textContent = unseen.length === 1
    ? 'Openboard has a new update. Take a quick look.'
    : `Openboard has ${unseen.length} new updates. Take a quick look.`;
  dialog.showModal();
}

function showSocialView(viewName) {
  document.querySelectorAll('.social-panel-view').forEach((view) => {
    view.hidden = view.dataset.socialView !== viewName;
  });
  document.querySelector('#social-signed-out').hidden = true;
  activeSocialPanel = viewName;
  document.querySelector('#social-panel-title').textContent = ({
    friends: 'Friends',
    messages: 'Messages',
    notifications: 'Notifications',
    announcements: 'Announcements',
    settings: 'Settings',
  })[viewName] || 'Social';
}

function updateSocialBadges() {
  const requests = socialOverview.incomingRequests.length;
  const unreadMessages = socialOverview.friends.reduce(
    (total, friend) => total + (Number(friend.unreadCount) || 0),
    0,
  );
  const activeNotifications = getUnreadNotificationCount();
  const badgeValues = {
    friends: requests,
    messages: unreadMessages,
    notifications: activeNotifications,
  };
  for (const [name, count] of Object.entries(badgeValues)) {
    const badge = document.querySelector(`[data-social-badge="${name}"]`);
    badge.hidden = count === 0;
    badge.textContent = count > 9 ? '9+' : String(count);
    badge.setAttribute('aria-label', `${count} ${name === 'friends' ? 'friend requests' : name === 'messages' ? 'unread messages' : 'notifications'}`);
  }
  const requestCount = document.querySelector('#friend-request-count');
  requestCount.hidden = requests === 0;
  requestCount.textContent = String(requests);
  updateNotificationBadges();
}

function appendSocialEmpty(list, message) {
  const empty = document.createElement('li');
  empty.className = 'social-empty';
  empty.textContent = message;
  list.append(empty);
}

function createSocialAvatar(username, avatarData = '') {
  const avatar = document.createElement('span');
  avatar.className = 'social-avatar';
  avatar.setAttribute('aria-hidden', 'true');
  if (avatarData?.startsWith('data:image/webp;base64,')) {
    const image = document.createElement('img');
    image.src = avatarData;
    image.alt = '';
    avatar.append(image);
  } else {
    avatar.textContent = [...username][0]?.toUpperCase() || '?';
  }
  return avatar;
}

function createSocialUserCopy(username, countryCode, detail = '') {
  const copy = document.createElement('span');
  copy.className = 'social-item-copy';
  const name = document.createElement('button');
  name.type = 'button';
  name.className = 'social-player-link';
  name.append(createCountryPlayerName(username, countryCode));
  name.addEventListener('click', () => {
    closeSocialPanel();
    openPlayerProfile(username);
  });
  copy.append(name);
  if (detail) {
    const secondary = document.createElement('small');
    secondary.textContent = detail;
    copy.append(secondary);
  }
  return copy;
}

function createSocialAction(label, action, primary = false) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  if (primary) button.className = 'social-accept';
  button.addEventListener('click', action);
  return button;
}

function renderSocialFriends() {
  const friendsList = document.querySelector('#social-friends-list');
  friendsList.replaceChildren();
  if (!socialOverview.friends.length) {
    appendSocialEmpty(friendsList, 'Your friend list is empty. Search for a player above to send a request.');
  }
  for (const friend of socialOverview.friends) {
    const row = document.createElement('li');
    row.className = 'social-list-item';
    const preview = friend.lastMessage
      ? `${friend.lastMessageFromMe ? 'You: ' : ''}${friend.lastMessage}`
      : 'You are friends';
    row.append(createSocialAvatar(friend.username, friend.avatarData), createSocialUserCopy(friend.username, friend.countryCode, preview));
    const actions = document.createElement('span');
    actions.className = 'social-item-actions';
    actions.append(createSocialAction('Message', () => openSocialConversation(friend.id)));
    row.append(actions);
    friendsList.append(row);
  }
}

function renderSocialRequests() {
  const list = document.querySelector('#social-requests-list');
  list.replaceChildren();
  if (!socialOverview.incomingRequests.length && !socialOverview.outgoingRequests.length) {
    appendSocialEmpty(list, 'No pending friend requests.');
  }
  for (const request of socialOverview.incomingRequests) {
    const row = document.createElement('li');
    row.className = 'social-list-item';
    row.append(createSocialAvatar(request.username, request.avatarData), createSocialUserCopy(request.username, request.countryCode, 'Wants to be your friend'));
    const actions = document.createElement('span');
    actions.className = 'social-item-actions';
    actions.append(
      createSocialAction('Accept', () => respondToFriendRequest(request.id, true), true),
      createSocialAction('Decline', () => respondToFriendRequest(request.id, false)),
    );
    row.append(actions);
    list.append(row);
  }
  for (const request of socialOverview.outgoingRequests) {
    const row = document.createElement('li');
    row.className = 'social-list-item';
    row.append(createSocialAvatar(request.username, request.avatarData), createSocialUserCopy(request.username, request.countryCode, 'Request sent'));
    list.append(row);
  }
}

function renderSocialConversations() {
  const list = document.querySelector('#social-conversation-list');
  list.replaceChildren();
  if (!socialOverview.friends.length) {
    const empty = document.createElement('p');
    empty.className = 'social-empty';
    empty.textContent = 'Add a friend to start a private conversation.';
    list.append(empty);
    return;
  }
  const conversationList = document.createElement('ul');
  conversationList.className = 'social-list';
  for (const friend of socialOverview.friends) {
    const row = document.createElement('li');
    row.className = 'social-list-item';
    const detail = friend.lastMessage
      ? `${friend.lastMessageFromMe ? 'You: ' : ''}${friend.lastMessage}`
      : 'Start a conversation';
    row.append(createSocialAvatar(friend.username, friend.avatarData), createSocialUserCopy(friend.username, friend.countryCode, detail));
    if (Number(friend.unreadCount) > 0) {
      const unread = document.createElement('span');
      unread.className = 'social-unread';
      unread.textContent = friend.unreadCount > 99 ? '99+' : String(friend.unreadCount);
      row.append(unread);
    }
    row.tabIndex = 0;
    row.setAttribute('role', 'button');
    row.setAttribute('aria-label', `Open messages with ${friend.username}`);
    row.addEventListener('click', () => openSocialConversation(friend.id));
    row.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        openSocialConversation(friend.id);
      }
    });
    conversationList.append(row);
  }
  list.append(conversationList);
}

const activeGamesStorageKey = 'openboard-active-games-v1';
const completedGamesStorageKey = 'openboard-completed-games-v1';
const notificationReadStorageKey = 'openboard-notification-read-v1';
const notificationHiddenStorageKey = 'openboard-notification-hidden-v1';
let activeOnlineGames = loadStoredGameList(activeGamesStorageKey);
let completedOnlineGames = loadStoredGameList(completedGamesStorageKey);
let serverOnlineGames = [];
const notificationStore = {
  status: 'signed_out',
  error: '',
  notifications: [],
  hasSnapshot: false,
  legacyNotifications: false,
  serverNowOffset: 0,
  revision: 0,
  refreshPromise: null,
  reconcileQueued: false,
};
const notificationRealtime = {
  socket: null,
  userId: '',
  ref: 0,
  generation: 0,
  reconnectTimer: null,
  heartbeatTimer: null,
  reconcileTimer: null,
  expiryTimer: null,
  reconnectAttempt: 0,
};
let myGamesChallengeError = '';
let socialOverviewLoaded = false;
let myGamesTab = 'active';
let challengesTab = 'received';
let myGamesFilter = 'all';
let botGameSessions = [];
let activeBotSessionId = null;
let resumingBotSession = null;
let replayingBotSession = false;
let lastAppliedMoveRecord = null;
let botActionLog = [];
let botSessionSaveQueue = Promise.resolve();
let lastBotClockCheckpointAt = 0;
let serverOnlineGamesSyncError = '';
const localBotNotificationsStorageKey = 'openboard-local-bot-notifications-v1';
let localBotNotifications = loadLocalBotNotifications();
let activeChallengePopup = null;
let challengePopupTimer = null;
let onlineGameContext = { players: {}, profiles: {}, countries: {} };
let localReadNotificationKeys = loadReadNotificationKeys();
let localHiddenNotificationKeys = loadHiddenNotificationKeys();

function loadStoredGameList(key) {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(parsed) ? parsed.filter((item) => item && typeof item === 'object') : [];
  } catch (error) {
    console.error('Could not load saved games:', error);
    return [];
  }
}
function loadReadNotificationKeys() {
  try {
    const parsed = JSON.parse(localStorage.getItem(notificationReadStorageKey) || '[]');
    return new Set(Array.isArray(parsed) ? parsed.filter((key) => typeof key === 'string') : []);
  } catch {
    return new Set();
  }
}
function loadHiddenNotificationKeys() {
  try {
    const parsed = JSON.parse(localStorage.getItem(notificationHiddenStorageKey) || '[]');
    return new Set(Array.isArray(parsed) ? parsed.filter((key) => typeof key === 'string') : []);
  } catch {
    return new Set();
  }
}
function loadLocalBotNotifications() {
  try {
    const parsed = JSON.parse(localStorage.getItem(localBotNotificationsStorageKey) || '[]');
    return Array.isArray(parsed) ? parsed.filter((entry) => entry && typeof entry.id === 'string').slice(0, 60) : [];
  } catch {
    return [];
  }
}
function saveLocalBotNotifications() {
  try {
    localStorage.setItem(localBotNotificationsStorageKey, JSON.stringify(localBotNotifications.slice(0, 60)));
  } catch (error) {
    console.error('Could not save bot notifications:', error);
  }
}
function addLocalBotNotification(id, type, message, navTarget = '/my-games?tab=active', data = {}) {
  if (localBotNotifications.some((entry) => entry.id === id)) return;
  localBotNotifications.unshift({
    id,
    local: true,
    type,
    message,
    navTarget,
    data,
    read: false,
    createdAt: Date.now(),
  });
  localBotNotifications = localBotNotifications.slice(0, 60);
  saveLocalBotNotifications();
  renderTopbarNotifications();
}
function newBotSessionId() {
  const uuid = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `bot-${uuid}`;
}
function botOpponentType(bot) {
  if (bot?.catBot) return 'cat-bot';
  if (bot?.unrestricted) return 'engine';
  return 'computer';
}
function botEngineConfig(bot) {
  return {
    engine: bot?.unrestricted ? 'stockfish-unrestricted' : (activeBoardSize === 8 ? 'stockfish-local' : 'variant-local-engine'),
    skill: Number.isFinite(stockfishSkillLevel(bot)) && !bot?.unrestricted ? stockfishSkillLevel(bot) : 20,
    depth: Number(bot?.depth) || 0,
    thinkMs: Number(bot?.thinkMs) || 0,
    variety: Number(bot?.variety) || 1,
    style: bot?.style || 'casual',
    elo: Number(bot?.elo) || 300,
    unrestricted: bot?.unrestricted === true,
    mysteryRating: bot?.mysteryRating === true,
    maxEngineTime: maxEngineTimeSelect?.value || '30000',
  };
}
function botPersonalitySnapshot(botId, bot) {
  if (!bot?.catBot) return null;
  return {
    id: botId,
    name: bot.name,
    trait: bot.trait || '',
    portrait: bot.portrait || '',
    idleGif: bot.idleGif || '',
    personality: bot.personality ? structuredClone(bot.personality) : null,
    unrestricted: bot.unrestricted === true,
    mysteryRating: bot.mysteryRating === true,
  };
}
function captureBotSessionState() {
  const moves = game.history({ verbose: true }).map((move) => ({
    color: move.color,
    from: move.from,
    to: move.to,
    san: move.san,
    ...(move.promotion ? { promotion: move.promotion } : {}),
    ...(move.captured ? { captured: move.captured } : {}),
    ...(move.customPromotionId ? { customPromotionId: move.customPromotionId } : {}),
  }));
  return {
    currentFen: game.fen(),
    turn: game.turn(),
    pgn: game.pgn(),
    moves,
    moveCount: moves.length,
    positionSnapshots: structuredClone(gamePositionSnapshots),
    stateHistory: structuredClone(gameStateHistory),
    shotLog: structuredClone(shotLog),
    currentState: {
      fen: game.fen(),
      movements: [...customMovementBySquare],
      pieces: [...customPieceBySquare],
      infected: [...infectedSquares],
    },
    actionLog: structuredClone(botActionLog),
    clock: { w: Number(clock.w) || 0, b: Number(clock.b) || 0 },
    clockWarningPlayed: { w: clockWarningPlayed.w === true, b: clockWarningPlayed.b === true },
    pieceCount: fenPieceCount(activeInitialFen || game.fen()),
  };
}
function queueBotSessionSave(session) {
  const api = window.OpenboardGameSessions;
  if (!api) return;
  let snapshot;
  try {
    snapshot = structuredClone(session);
  } catch (error) {
    console.error('Could not prepare the bot game session for saving:', error);
    return;
  }
  botSessionSaveQueue = botSessionSaveQueue
    .catch(() => {})
    .then(() => api.put(snapshot))
    .catch((error) => console.error('Could not save bot game session:', error));
}
function removeBotSession(sessionId) {
  if (!sessionId) return;
  botGameSessions = botGameSessions.filter((entry) => entry.id !== sessionId);
  if (activeBotSessionId === sessionId) activeBotSessionId = null;
  const api = window.OpenboardGameSessions;
  if (api?.remove) {
    botSessionSaveQueue = botSessionSaveQueue
      .catch(() => {})
      .then(() => api.remove(sessionId))
      .catch((error) => console.error('Could not remove bot game session:', error));
  }
}
function upsertBotSession(session) {
  if (!session?.id) return;
  const index = botGameSessions.findIndex((entry) => entry.id === session.id);
  if (index >= 0) botGameSessions.splice(index, 1, session);
  else botGameSessions.unshift(session);
  botGameSessions.sort((left, right) => (right.lastActivity || right.updatedAt || 0) - (left.lastActivity || left.updatedAt || 0));
  queueBotSessionSave(session);
  updateMyGamesBadge();
  if (!document.querySelector('#my-games-page')?.hidden) renderMyGamesPage();
}
async function loadBotGameSessions() {
  const api = window.OpenboardGameSessions;
  if (!api) return;
  try {
    const stored = await api.getAll();
    const merged = new Map();
    for (const entry of Array.isArray(stored) ? stored : []) {
      if (entry && typeof entry.id === 'string') merged.set(entry.id, entry);
    }
    for (const entry of botGameSessions) {
      const existing = merged.get(entry.id);
      if (!existing || (entry.updatedAt || 0) > (existing.updatedAt || 0)) merged.set(entry.id, entry);
    }
    botGameSessions = [...merged.values()].sort((left, right) =>
      (right.lastActivity || right.updatedAt || 0) - (left.lastActivity || left.updatedAt || 0));
  } catch (error) {
    console.error('Could not load saved bot games:', error);
  }
  updateMyGamesBadge();
  if (!document.querySelector('#my-games-page')?.hidden) renderMyGamesPage();
  renderTopbarNotifications();
}
function botSessionOwnerLabel(session) {
  return session?.opponentName || session?.opponent || 'Computer';
}
function persistActiveBotSession(overrides = {}) {
  if (!activeBotSessionId || onlineMode || onlineSpectating) return null;
  const existing = botGameSessions.find((entry) => entry.id === activeBotSessionId);
  if (!existing) return null;
  if (existing.status !== 'active' && overrides.status !== 'completed') return existing;
  const now = Date.now();
  const state = captureBotSessionState();
  const moveCountChanged = state.moveCount !== (existing.moveCount ?? existing.moves?.length ?? 0);
  const updated = {
    ...existing,
    ...state,
    ...overrides,
    source: 'bot',
    rulesVersion: existing.rulesVersion || 'openboard-rules-v1',
    ...(moveCountChanged && !overrides.lastMoveAt ? { lastMoveAt: now } : {}),
    updatedAt: now,
    lastActivity: now,
  };
  upsertBotSession(updated);
  return updated;
}
function registerBotGameSession(resumeSession = null) {
  if (onlineMode || onlineSpectating || analysisMode || puzzleMode || tutorialDemoGame) {
    activeBotSessionId = null;
    return null;
  }
  if (resumeSession) {
    activeBotSessionId = resumeSession.id;
    const existing = botGameSessions.find((entry) => entry.id === resumeSession.id) || resumeSession;
    upsertBotSession({ ...existing, ...captureBotSessionState(), updatedAt: Date.now(), lastActivity: Date.now() });
    return activeBotSessionId;
  }
  const botId = difficultySelect.value;
  const bot = bots[botId] || { name: 'Computer', difficulty: 'CASUAL', elo: 1200, depth: 1, variety: 4, style: 'casual' };
  const now = Date.now();
  const id = newBotSessionId();
  const record = {
    id,
    source: 'bot',
    status: 'active',
    opponentId: botId,
    opponent: bot.name,
    opponentName: bot.name,
    opponentDisplayName: bot.name,
    opponentType: botOpponentType(bot),
    botPersonality: botPersonalitySnapshot(botId, bot),
    engineIdentity: botEngineConfig(bot).engine,
    difficulty: bot.difficulty,
    engineConfig: botEngineConfig(bot),
    playerColor,
    chessType: currentChessType,
    chessTypeLabel: currentGameTypeLabel(),
    modeId: chessWarsModeForRules(customRules)?.id || chessWarsModeForChessType(currentChessType)?.id || currentChessType || 'normal-chess',
    modeName: currentGameModeName(),
    boardSize: Number(activeBoardSize) || 8,
    initialFen: activeInitialFen || standardStartingFen,
    initialPieceIds: structuredClone(activeInitialPieceIds ?? {}),
    variant: structuredClone(customRules),
    boardTheme: boardThemeSelect?.value || 'meadow',
    pieceSkin: pieceSetSelect?.value || 'supplied',
    timeControl: Number(timeControlSelect?.value) || 0,
    maxEngineTime: maxEngineTimeSelect?.value || '30000',
    rulesVersion: 'openboard-rules-v1',
    createdAt: now,
    lastMoveAt: now,
    lastActivity: now,
    updatedAt: now,
    ...captureBotSessionState(),
  };
  activeBotSessionId = id;
  upsertBotSession(record);
  addLocalBotNotification(
    `bot:${id}:saved`,
    'bot_game_saved',
    `Bot game saved against ${bot.name}.`,
    '/my-games?tab=active',
    { botGameId: id },
  );
  return id;
}
function completeActiveBotSession(score, termination) {
  if (!activeBotSessionId) return;
  const existing = botGameSessions.find((entry) => entry.id === activeBotSessionId);
  const botName = existing?.opponentName || botSessionOwnerLabel(existing) || 'Computer';
  const result = score === 1 ? 'win' : score === 0 ? 'loss' : 'draw';
  const winner = score === 1 ? 'You' : score === 0 ? botName : 'Draw';
  persistActiveBotSession({
    status: 'completed',
    completedAt: Date.now(),
    playerResult: result,
    result,
    termination: termination || 'draw',
    winner,
    finalFen: typeof game?.fen === 'function' ? game.fen() : '',
  });
  const completedId = activeBotSessionId;
  activeBotSessionId = null;
  const message = result === 'win'
    ? `You won against ${botName}.`
    : result === 'loss' ? `You lost against ${botName}.` : `You drew against ${botName}.`;
  addLocalBotNotification(
    `bot:${completedId}:completed`,
    'bot_game_completed',
    `Match completed. ${message}`,
    '/my-games?tab=history',
    { botGameId: completedId },
  );
}
function removeBotActionFromLog(action) {
  if (!action || replayingBotSession) return;
  for (let index = botActionLog.length - 1; index >= 0; index -= 1) {
    const entry = botActionLog[index];
    const type = entry.type || (entry.shot ? 'shot' : 'move');
    if (type === (action.type === 'shot' || action.shot ? 'shot' : 'move')
      && entry.from === action.from && entry.to === action.to) {
      botActionLog.splice(index, 1);
      return;
    }
  }
}
function noteBotAction(action) {
  if (!action || replayingBotSession || onlineMode || onlineSpectating) return;
  botActionLog.push(structuredClone(action));
}
function noteBotMoveFromResult(move) {
  if (!move || replayingBotSession || onlineMode || onlineSpectating) return;
  botActionLog.push({
    type: 'move',
    from: move.from,
    to: move.to,
    promotion: move.promotion ?? 'q',
    ...(move.customPromotionId ? { customPromotionId: move.customPromotionId } : {}),
  });
}
function ensureActiveBotSession() {
  if (onlineMode || onlineSpectating || analysisMode || puzzleMode || tutorialDemoGame || gameResult || activeBotSessionId) return;
  if (!window.OpenboardGameSessions) return;
  registerBotGameSession();
}
function restoreBotGameSessionState(session) {
  if (!session) return;
  const actions = Array.isArray(session.actionLog) ? session.actionLog : [];
  replayingBotSession = true;
  try {
    for (const action of actions) {
      try {
        if (action.type === 'shot' || action.shot) {
          performProjectileShot(action.from, action.to);
        } else {
          makeGameMove({
            from: action.from,
            to: action.to,
            promotion: action.promotion ?? 'q',
            ...(action.customPromotionId ? { customPromotionId: action.customPromotionId } : {}),
          });
        }
      } catch (error) {
        console.error('Could not replay a saved bot action:', action, error);
      }
    }
  } finally {
    replayingBotSession = false;
  }
  if (session.currentState?.fen) {
    restoreGameState(session.currentState);
    restoreStudioMovements();
  }
  if (Array.isArray(session.shotLog)) shotLog = structuredClone(session.shotLog);
  if (Array.isArray(session.positionSnapshots) && session.positionSnapshots.length >= game.history().length + 1) {
    gamePositionSnapshots = structuredClone(session.positionSnapshots);
  }
  if (Array.isArray(session.stateHistory)) gameStateHistory = structuredClone(session.stateHistory);
  botActionLog = structuredClone(actions);
  if (session.clock && Number.isFinite(Number(session.clock.w)) && Number.isFinite(Number(session.clock.b))) {
    clock = { w: Math.max(0, Number(session.clock.w)), b: Math.max(0, Number(session.clock.b)) };
  }
  if (session.clockWarningPlayed) {
    clockWarningPlayed = { w: session.clockWarningPlayed.w === true, b: session.clockWarningPlayed.b === true };
  }
  lastClockTick = Date.now();
  if (session.currentFen && game.fen() !== session.currentFen) {
    console.warn('Restored bot game position differs from the saved FEN.', session.currentFen, game.fen());
  }
}
function resumeBotGame(session) {
  if (!session || session.status !== 'active') return;
  if (!onlineMode && activeBotSessionId === session.id && !gameResult) {
    closeMyGamesPage();
    return;
  }
  if (!onlineMode && activeBotSessionId && activeBotSessionId !== session.id) persistActiveBotSession();
  if (onlineMode || onlineSocket) {
    const oldSocket = onlineSocket;
    onlineSocket = null;
    onlineRoomCode = null;
    currentOnlineGameId = null;
    onlineReady = false;
    onlineSpectating = false;
    try { oldSocket?.close(1000, 'Switching to a bot game.'); } catch { /* ignore */ }
    setOnlineGameState(false, false, true);
  }
  cancelBotTurn();
  const botId = bots[session.opponentId] ? session.opponentId : 'sage';
  difficultySelect.value = botId;
  difficultySelect.dispatchEvent(new Event('change'));
  if (session.maxEngineTime && [...maxEngineTimeSelect.options].some((option) => option.value === String(session.maxEngineTime))) {
    maxEngineTimeSelect.value = String(session.maxEngineTime);
  }
  if (session.timeControl !== undefined && [...timeControlSelect.options].some((option) => option.value === String(session.timeControl))) {
    timeControlSelect.value = String(session.timeControl);
  }
  if (session.boardTheme && [...boardThemeSelect.options].some((option) => option.value === session.boardTheme)) {
    boardThemeSelect.value = session.boardTheme;
    if (typeof applyBoardStyle === 'function') applyBoardStyle(boardThemeSelect.value);
    document.body.dataset.boardTheme = boardThemeSelect.value;
  }
  if (session.pieceSkin && [...pieceSetSelect.options].some((option) => option.value === session.pieceSkin)) {
    pieceSetSelect.value = session.pieceSkin;
    document.body.dataset.pieceSet = pieceSetSelect.value;
    if (typeof updatePieceCollectionSummary === 'function') updatePieceCollectionSummary();
  }
  currentChessType = typeof session.chessType === 'string' && session.chessType ? session.chessType : 'custom-chess';
  customRules = session.variant && typeof session.variant === 'object'
    ? structuredClone(session.variant)
    : JSON.parse(JSON.stringify(defaultCustomRules));
  populateCustomRulesForm();
  updateCustomRulesSummary();
  playerColor = session.playerColor === 'b' ? 'b' : 'w';
  playColorSelect.value = playerColor;
  flipped = playerColor === 'b';
  selectedStartingFen = session.initialFen && session.initialFen !== standardStartingFen ? session.initialFen : '';
  selectedStartingPieceIds = structuredClone(session.initialPieceIds ?? {});
  savePreferences();
  resumingBotSession = session;
  closeMyGamesPage();
  startNewGame({ resumeSession: session });
  resumingBotSession = null;
}
function saveStoredGameList(key, list) {
  try {
    localStorage.setItem(key, JSON.stringify(list.slice(0, 80)));
  } catch (error) {
    console.error('Could not save games:', error);
  }
}
function activeBotGameCards() {
  return botGameSessions.filter((session) => session.status === 'active' && session.source === 'bot');
}
function completedBotGameCards() {
  return botGameSessions
    .filter((session) => session.status === 'completed' && session.source === 'bot')
    .sort((left, right) => (right.completedAt || right.lastActivity || 0) - (left.completedAt || left.lastActivity || 0));
}
function saveReadNotificationKeys() {
  try {
    localStorage.setItem(notificationReadStorageKey, JSON.stringify([...localReadNotificationKeys].slice(-300)));
  } catch (error) {
    console.error('Could not save notification read state:', error);
  }
}
function saveHiddenNotificationKeys() {
  try {
    localStorage.setItem(notificationHiddenStorageKey, JSON.stringify([...localHiddenNotificationKeys].slice(-300)));
  } catch (error) {
    console.error('Could not save notification hidden state:', error);
  }
}
function fenPieceCount(fen) {
  if (typeof fen !== 'string' || !fen) return 0;
  return (fen.split(' ')[0].match(/[a-zA-Z]/g) || []).length;
}
function currentGameTypeLabel() {
  if (isChessWarsRules(customRules)) return 'Chess Wars';
  if (currentChessType === 'normal-chess' || (Number(customRules.boardSize) === 8 && !isCustomVariantActive())) return 'Normal Chess';
  return 'Custom Chess';
}
function currentGameModeName() {
  const warMode = chessWarsModeForRules(customRules) ?? chessWarsModeForChessType(currentChessType);
  if (warMode) return warMode.name;
  return currentGameTypeLabel() === 'Normal Chess' ? 'Standard' : 'Custom';
}
function buildChallengeMetadata() {
  const setup = onlineLobbyStartingSetup();
  const boardSize = Number(customRules.boardSize) || 8;
  const modeId = chessWarsModeForRules(customRules)?.id || chessWarsModeForChessType(currentChessType)?.id || currentChessType || 'normal-chess';
  const metadata = {
    chessType: currentChessType || (isChessWarsRules(customRules) ? 'war-conquest' : 'normal-chess'),
    modeId: String(modeId).slice(0, 60),
    boardSize,
    pieceCount: fenPieceCount(setup.fen),
    colorPreference: playColorSelect?.value === 'b' ? 'b' : playColorSelect?.value === 'w' ? 'w' : 'random',
    timeControl: Number(timeControlSelect?.value) || 0,
    ...(currentOnlineGameId ? { gameId: currentOnlineGameId } : {}),
    variant: structuredClone(customRules),
    config: {
      initialFen: setup.fen,
      initialPieceIds: structuredClone(setup.pieceIds || {}),
      modeName: currentGameModeName(),
      chessTypeLabel: currentGameTypeLabel(),
    },
  };
  return metadata;
}
function updateOnlineChallengeSummary() {
  const note = document.querySelector('#online-challenge-summary');
  if (!note) return;
  const meta = buildChallengeMetadata();
  note.textContent = `${meta.config.chessTypeLabel} · ${meta.config.modeName} · ${meta.boardSize}×${meta.boardSize} · ${meta.pieceCount} pieces · ${meta.timeControl ? `${meta.timeControl / 60} min` : 'No clock'} · Color: ${meta.colorPreference === 'w' ? 'White' : meta.colorPreference === 'b' ? 'Black' : 'Random'}`;
}
function challengeMetadataFor(challenge) {
  const raw = challenge?.metadata;
  if (raw && typeof raw === 'object') return raw;
  if (typeof raw === 'string') {
    try { return JSON.parse(raw) || {}; } catch { return {}; }
  }
  return {};
}
function challengeBoardSize(challenge) {
  const meta = challengeMetadataFor(challenge);
  return Number(meta.boardSize || challengeMetadataFor(challenge).config?.boardSize) || 8;
}
function challengeModeText(challenge) {
  const meta = challengeMetadataFor(challenge);
  const boardSize = challengeBoardSize(challenge);
  const chessType = meta.config?.chessTypeLabel
    || (meta.chessType && meta.chessType !== 'normal-chess' ? 'Chess Wars' : 'Normal Chess');
  const modeName = meta.config?.modeName || (meta.modeId ? meta.modeId.replace(/^war-/, '').replace(/^./, (c) => c.toUpperCase()) : 'Standard');
  const pieces = meta.pieceCount ? ` · ${meta.pieceCount} pieces` : '';
  const clock = meta.timeControl ? ` · ${meta.timeControl >= 60 ? `${Math.round(meta.timeControl / 60)} min` : `${meta.timeControl} sec`}` : ' · No clock';
  return `${chessType} · ${modeName} · ${boardSize}×${boardSize}${pieces}${clock}`;
}
function serverNowMs() {
  return Date.now() + (notificationStore.serverNowOffset || 0);
}
function challengeIsExpired(challenge) {
  if (!challenge) return true;
  if (challenge.expiresAt && new Date(challenge.expiresAt).getTime() <= serverNowMs()) return true;
  return false;
}
function showToast(message, options = {}) {
  const stack = document.querySelector('#toast-stack');
  if (!stack) return;
  const toast = document.createElement('div');
  toast.className = 'toast';
  const text = document.createElement('span');
  text.textContent = message;
  toast.append(text);
  if (typeof options.action === 'function') {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = options.actionLabel || 'Open';
    button.addEventListener('click', () => {
      options.action();
      toast.remove();
    });
    toast.append(button);
  }
  const close = document.createElement('button');
  close.type = 'button';
  close.setAttribute('aria-label', 'Dismiss notification');
  close.textContent = '×';
  close.addEventListener('click', () => toast.remove());
  toast.append(close);
  stack.append(toast);
  window.setTimeout(() => toast.remove(), options.duration || 7000);
}
function showChallengePopup(challenge) {
  if (!challenge) return;
  activeChallengePopup = challenge;
  document.querySelector('#challenge-popup-sender').textContent = `@${challenge.senderUsername || 'A player'} challenged you.`;
  document.querySelector('#challenge-popup-detail').textContent = challengeModeText(challenge);
  const popup = document.querySelector('#challenge-popup');
  popup.hidden = false;
  if (challengePopupTimer !== null) window.clearTimeout(challengePopupTimer);
  challengePopupTimer = window.setTimeout(() => { popup.hidden = true; activeChallengePopup = null; }, 20000);
}
function hideChallengePopup() {
  if (challengePopupTimer !== null) window.clearTimeout(challengePopupTimer);
  challengePopupTimer = null;
  activeChallengePopup = null;
  document.querySelector('#challenge-popup').hidden = true;
}
function notificationKey(notification) {
  return notification.fallbackKey || notification.id;
}
function challengeForNotification(notification) {
  return (socialOverview.challengeNotifications || []).find((challenge) => challenge.id === notification.challengeId) || null;
}
function notificationIsActive(notification) {
  if (!notification || typeof notification !== 'object') return false;
  if (notification.local) return notification.hidden !== true && notification.resolved !== true;
  if (notification.hidden === true || notification.resolved === true) return false;
  if (localHiddenNotificationKeys.has(notificationKey(notification))) return false;
  if (notification.challengeId) {
    const challenge = challengeForNotification(notification);
    if (!challenge || challenge.status !== 'pending' || challengeIsExpired(challenge)) return false;
    if (notification.type === 'challenge_received') {
      if (!challenge.isIncoming) return false;
      const userId = authSession?.user?.id;
      if (userId && challenge.recipientId && challenge.recipientId !== userId) return false;
    }
  }
  return true;
}
function displayNotifications() {
  const local = localBotNotifications.map((entry) => ({
    ...entry,
    fallbackKey: entry.id,
    read: entry.read === true || localReadNotificationKeys.has(entry.id),
  }));
  const remote = notificationStore.status === 'ready' && notificationStore.hasSnapshot
    ? notificationStore.notifications.map((entry) => (
      entry.fallbackKey
        ? { ...entry, read: entry.read === true || localReadNotificationKeys.has(notificationKey(entry)) }
        : entry
    ))
    : [];
  const merged = new Map();
  for (const notification of [...local, ...remote]) {
    if (!notificationIsActive(notification)) continue;
    const key = notificationKey(notification);
    if (!merged.has(key)) merged.set(key, notification);
  }
  return [...merged.values()].sort((left, right) =>
    new Date(right.createdAt || 0).getTime() - new Date(left.createdAt || 0).getTime());
}
function getUnreadNotificationCount() {
  if (authSession?.access_token && (notificationStore.status === 'loading' || notificationStore.status === 'error')) return 0;
  return Math.max(0, displayNotifications().filter((notification) => !notification.read).length);
}
function updateNotificationBadges() {
  const count = getUnreadNotificationCount();
  for (const selector of ['#notification-bell-badge', '[data-social-badge="notifications"]']) {
    const badge = document.querySelector(selector);
    if (!badge) continue;
    badge.hidden = count === 0;
    badge.textContent = count > 9 ? '9+' : String(count);
    badge.setAttribute('aria-label', `${count} unread ${count === 1 ? 'notification' : 'notifications'}`);
  }
}
function createNotificationRow(notification) {
  const row = document.createElement('li');
  row.className = `social-list-item notification-row${notification.read ? '' : ' unread'}`;
  row.append(createSocialAvatar(notification.senderUsername || '?', notification.senderAvatarData));
  const copy = document.createElement('div');
  copy.className = 'notification-copy';
  const strong = document.createElement('strong');
  strong.textContent = notification.message || String(notification.type || 'Notification').replaceAll('_', ' ');
  const meta = document.createElement('small');
  meta.textContent = notification.senderUsername ? `@${notification.senderUsername}` : '';
  const time = document.createElement('time');
  const date = new Date(notification.createdAt || Date.now());
  if (!Number.isNaN(date.getTime())) time.dateTime = date.toISOString();
  time.textContent = Number.isNaN(date.getTime()) ? '' : date.toLocaleString();
  copy.append(strong, meta, time);
  row.append(copy);
  const actions = document.createElement('span');
  actions.className = 'social-item-actions notification-row-actions';
  const hideButton = document.createElement('button');
  hideButton.type = 'button';
  hideButton.className = 'notification-hide-button';
  hideButton.textContent = 'Hide';
  hideButton.addEventListener('click', (event) => {
    event.stopPropagation();
    void hideNotification(notification);
  });
  actions.append(hideButton);
  row.append(actions);
  return row;
}
function renderNotificationListInto(list) {
  if (!list) return;
  list.replaceChildren();
  if (authSession?.access_token && notificationStore.status === 'loading' && !notificationStore.hasSnapshot) {
    const loading = document.createElement('li');
    loading.className = 'social-empty notification-state';
    loading.textContent = 'Loading notifications…';
    list.append(loading);
    return;
  }
  if (authSession?.access_token && notificationStore.status === 'error') {
    const error = document.createElement('li');
    error.className = 'social-empty notification-state notification-state-error';
    const message = document.createElement('span');
    message.textContent = notificationStore.error
      ? `Notifications are temporarily unavailable. ${notificationStore.error}`
      : 'Notifications are temporarily unavailable.';
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.textContent = 'Retry';
    retry.addEventListener('click', () => { void syncNotificationCenter(); });
    error.append(message, retry);
    list.append(error);
    return;
  }
  const notifications = displayNotifications();
  if (!notifications.length) {
    const empty = document.createElement('li');
    empty.className = 'social-empty';
    empty.textContent = 'You are all caught up.';
    list.append(empty);
    return;
  }
  for (const notification of notifications) list.append(createNotificationRow(notification));
}
function updateNotificationPanelControls() {
  const markAll = document.querySelector('#notification-mark-all');
  if (!markAll) return;
  const unread = getUnreadNotificationCount();
  markAll.disabled = unread === 0;
  markAll.setAttribute('aria-label', unread === 0
    ? 'No unread notifications to mark read'
    : `Mark ${unread} ${unread === 1 ? 'notification' : 'notifications'} read`);
}
function renderNotificationPanels() {
  renderNotificationListInto(document.querySelector('#notification-list'));
  updateNotificationBadges();
  updateNotificationPanelControls();
}
function renderTopbarNotifications() {
  renderNotificationPanels();
}
function renderSocialNotifications() {
  renderNotificationPanels();
}
async function hideNotification(notification) {
  const key = notificationKey(notification);
  const previousHidden = notification.hidden === true;
  const previousRead = notification.read === true;
  if (notification.local) {
    const local = localBotNotifications.find((entry) => entry.id === notification.id);
    if (local) {
      local.hidden = true;
      local.read = true;
      saveLocalBotNotifications();
    }
    notification.hidden = true;
    notification.read = true;
    renderNotificationPanels();
    updateSocialBadges();
    return;
  }
  localHiddenNotificationKeys.add(key);
  saveHiddenNotificationKeys();
  notification.hidden = true;
  notification.read = true;
  renderNotificationPanels();
  updateSocialBadges();
  if (notification.fallbackKey || !notification.id || !authSession?.access_token) return;
  try {
    await requestSocialApi('/social/notifications/hide', 'POST', { notificationIds: [notification.id] });
  } catch (error) {
    console.warn('Could not hide notification:', error);
    localHiddenNotificationKeys.delete(key);
    saveHiddenNotificationKeys();
    notification.hidden = previousHidden;
    notification.read = previousRead;
    showToast('That notification could not be hidden. Try again.');
    renderNotificationPanels();
    updateSocialBadges();
  }
}
async function markAllNotificationsRead() {
  const remoteIds = [];
  for (const notification of displayNotifications()) {
    localReadNotificationKeys.add(notificationKey(notification));
    if (notification.local) {
      const local = localBotNotifications.find((entry) => entry.id === notification.id);
      if (local) local.read = true;
    } else {
      if (!notification.fallbackKey) remoteIds.push(notification.id);
      const stored = notificationStore.notifications.find((entry) => entry.id === notification.id);
      if (stored) stored.read = true;
      notification.read = true;
    }
  }
  saveReadNotificationKeys();
  saveLocalBotNotifications();
  renderNotificationPanels();
  updateSocialBadges();
  if (authSession?.access_token && remoteIds.length) {
    try {
      await requestSocialApi('/social/notifications/read', 'POST', { notificationIds: [...new Set(remoteIds)] });
    } catch (error) {
      console.warn('Could not mark notifications read:', error);
    }
  }
}
async function refreshNotifications() {
  return syncNotificationCenter();
}
function realtimeWebSocketUrl() {
  const raw = String(supabaseUrl || '').trim();
  if (!/^https?:\/\//i.test(raw) || !supabaseAnonKey) return '';
  return `${raw.replace(/^http/i, 'ws')}/realtime/v1/websocket?apikey=${encodeURIComponent(supabaseAnonKey)}&vsn=1.0.0`;
}
function closeNotificationRealtimeSocket() {
  if (notificationRealtime.heartbeatTimer) clearInterval(notificationRealtime.heartbeatTimer);
  notificationRealtime.heartbeatTimer = null;
  const socket = notificationRealtime.socket;
  notificationRealtime.socket = null;
  notificationRealtime.generation += 1;
  if (socket) {
    try {
      if (socket.readyState === WebSocket.OPEN && notificationRealtime.userId) {
        notificationRealtime.ref += 1;
        socket.send(JSON.stringify({
          topic: `realtime:openboard-notifications-${notificationRealtime.userId}`,
          event: 'phx_leave',
          payload: {},
          ref: String(notificationRealtime.ref),
        }));
      }
      socket.close();
    } catch { /* ignore closed sockets */ }
  }
}
function stopNotificationRealtime() {
  notificationRealtime.generation += 1;
  if (notificationRealtime.reconnectTimer) clearTimeout(notificationRealtime.reconnectTimer);
  notificationRealtime.reconnectTimer = null;
  if (notificationRealtime.reconcileTimer) clearTimeout(notificationRealtime.reconcileTimer);
  notificationRealtime.reconcileTimer = null;
  if (notificationRealtime.expiryTimer) clearTimeout(notificationRealtime.expiryTimer);
  notificationRealtime.expiryTimer = null;
  closeNotificationRealtimeSocket();
  notificationRealtime.userId = '';
  notificationRealtime.ref = 0;
  notificationRealtime.reconnectAttempt = 0;
}
function scheduleNotificationReconnect() {
  if (!authSession?.access_token || notificationRealtime.reconnectTimer) return;
  const attempt = notificationRealtime.reconnectAttempt++;
  const delay = Math.min(30000, 1000 * (2 ** Math.min(attempt, 5)) + Math.floor(Math.random() * 500));
  notificationRealtime.reconnectTimer = setTimeout(() => {
    notificationRealtime.reconnectTimer = null;
    if (!authSession?.access_token) return;
    closeNotificationRealtimeSocket();
    connectNotificationRealtime();
  }, delay);
}
function requestNotificationReconcile(delay = 120) {
  if (!authSession?.access_token) return;
  if (notificationRealtime.reconcileTimer) clearTimeout(notificationRealtime.reconcileTimer);
  notificationRealtime.reconcileTimer = setTimeout(() => {
    notificationRealtime.reconcileTimer = null;
    if (!authSession?.access_token) return;
    if (notificationStore.refreshPromise) {
      notificationStore.reconcileQueued = true;
      return;
    }
    void syncNotificationCenter();
  }, Math.max(0, delay));
}
function connectNotificationRealtime() {
  const session = authSession;
  const userId = session?.user?.id;
  const url = realtimeWebSocketUrl();
  if (!session?.access_token || !userId || !url) return;
  closeNotificationRealtimeSocket();
  notificationRealtime.userId = userId;
  const generation = notificationRealtime.generation;
  let socket;
  try {
    socket = new WebSocket(url);
  } catch {
    scheduleNotificationReconnect();
    return;
  }
  notificationRealtime.socket = socket;
  socket.addEventListener('open', () => {
    if (generation !== notificationRealtime.generation || socket !== notificationRealtime.socket) return;
    notificationRealtime.reconnectAttempt = 0;
    notificationRealtime.ref += 1;
    try {
      socket.send(JSON.stringify({
        topic: `realtime:openboard-notifications-${userId}`,
        event: 'phx_join',
        payload: {
          config: {
            broadcast: { self: false },
            presence: { key: '' },
            postgres_changes: [{
              event: '*',
              schema: 'public',
              table: 'notifications',
              filter: `recipient_id=eq.${userId}`,
            }, {
              event: '*',
              schema: 'public',
              table: 'game_challenges',
            }],
          },
          access_token: authSession?.access_token || session.access_token,
        },
        ref: String(notificationRealtime.ref),
      }));
    } catch { /* reconnect will retry */ }
    if (notificationRealtime.heartbeatTimer) clearInterval(notificationRealtime.heartbeatTimer);
    notificationRealtime.heartbeatTimer = setInterval(() => {
      if (socket.readyState !== WebSocket.OPEN) return;
      notificationRealtime.ref += 1;
      try {
        socket.send(JSON.stringify({
          topic: 'phoenix', event: 'heartbeat', payload: {}, ref: String(notificationRealtime.ref),
        }));
      } catch { /* reconnect will retry */ }
    }, 25000);
    requestNotificationReconcile(0);
  });
  socket.addEventListener('message', (event) => {
    if (generation !== notificationRealtime.generation || socket !== notificationRealtime.socket) return;
    let message;
    try { message = JSON.parse(event.data); } catch { return; }
    if (message.event === 'postgres_changes') {
      requestNotificationReconcile(80);
    } else if ((message.event === 'phx_reply' && message.payload?.status === 'error')
      || message.event === 'phx_error' || message.event === 'phx_close') {
      scheduleNotificationReconnect();
    }
  });
  const handleDisconnect = () => {
    if (generation !== notificationRealtime.generation || socket !== notificationRealtime.socket) return;
    if (notificationRealtime.heartbeatTimer) clearInterval(notificationRealtime.heartbeatTimer);
    notificationRealtime.heartbeatTimer = null;
    scheduleNotificationReconnect();
  };
  socket.addEventListener('close', handleDisconnect);
  socket.addEventListener('error', () => { try { socket.close(); } catch { /* ignore */ } });
}
function ensureNotificationRealtime() {
  const userId = authSession?.user?.id;
  if (notificationStore.legacyNotifications) return;
  if (!authSession?.access_token || !userId || !realtimeWebSocketUrl()) return;
  const socket = notificationRealtime.socket;
  if (notificationRealtime.userId === userId && socket
    && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) return;
  if (notificationRealtime.reconnectTimer) {
    clearTimeout(notificationRealtime.reconnectTimer);
    notificationRealtime.reconnectTimer = null;
  }
  connectNotificationRealtime();
}
function scheduleChallengeExpiryWatch() {
  if (notificationRealtime.expiryTimer) clearTimeout(notificationRealtime.expiryTimer);
  notificationRealtime.expiryTimer = null;
  const expirations = (socialOverview.challengeNotifications || [])
    .filter((challenge) => challenge.status === 'pending' && challenge.expiresAt)
    .map((challenge) => new Date(challenge.expiresAt).getTime())
    .filter((time) => Number.isFinite(time));
  if (!expirations.length) return;
  const delay = Math.max(1000, Math.min(Math.min(...expirations) - serverNowMs() + 500, 24 * 60 * 60 * 1000));
  notificationRealtime.expiryTimer = setTimeout(() => {
    notificationRealtime.expiryTimer = null;
    requestNotificationReconcile(0);
  }, delay);
}
function normalizeSocialOverview(overview) {
  const source = overview && typeof overview === 'object' ? overview : {};
  return {
    friends: Array.isArray(source.friends) ? source.friends : [],
    incomingRequests: Array.isArray(source.incomingRequests) ? source.incomingRequests : [],
    outgoingRequests: Array.isArray(source.outgoingRequests) ? source.outgoingRequests : [],
    challengeNotifications: Array.isArray(source.challengeNotifications) ? source.challengeNotifications : [],
    blockedUsers: Array.isArray(source.blockedUsers) ? source.blockedUsers : [],
    blockedBy: Array.isArray(source.blockedBy) ? source.blockedBy : [],
  };
}
async function syncNotificationCenter() {
  if (!authSession?.access_token) {
    stopNotificationRealtime();
    notificationStore.status = 'signed_out';
    notificationStore.error = '';
    notificationStore.notifications = [];
    notificationStore.hasSnapshot = false;
    notificationStore.legacyNotifications = false;
    notificationStore.serverNowOffset = 0;
    myGamesChallengeError = '';
    renderNotificationPanels();
    updateSocialBadges();
    updateChallengeBadge();
    return false;
  }
  if (notificationStore.refreshPromise) {
    return notificationStore.refreshPromise;
  }
  const userId = authSession.user?.id || 'session';
  notificationStore.refreshPromise = (async () => {
    const showLoading = !notificationStore.hasSnapshot;
    if (showLoading) {
      notificationStore.status = 'loading';
      notificationStore.error = '';
      renderNotificationPanels();
    }
    try {
      const snapshot = await requestSocialApi('/social/notifications/sync');
      if (!authSession?.access_token || (authSession.user?.id || 'session') !== userId) return false;
      if (!snapshot || typeof snapshot !== 'object' || !snapshot.overview || !Array.isArray(snapshot.notifications)) {
        throw new Error('The notification service returned an invalid response.');
      }
      const serverNow = new Date(snapshot.serverNow || '').getTime();
      if (Number.isFinite(serverNow)) notificationStore.serverNowOffset = serverNow - Date.now();
      const previousOverview = socialOverview;
      const nextOverview = normalizeSocialOverview(snapshot.overview);
      const seenKeys = new Set();
      notificationStore.notifications = snapshot.notifications
        .filter((notification) => notification && typeof notification === 'object')
        .filter((notification) => {
          if (notification.hidden === true || notification.resolved === true) return false;
          if (notification.type === 'challenge_received' && !notification.challengeId) return false;
          if (notification.challengeId) {
            const challenge = nextOverview.challengeNotifications.find((entry) => entry.id === notification.challengeId);
            if (!challenge || challenge.status !== 'pending' || challengeIsExpired(challenge)) return false;
            if (notification.type === 'challenge_received') {
              if (!challenge.isIncoming) return false;
              const currentUserId = authSession?.user?.id;
              if (currentUserId && challenge.recipientId && challenge.recipientId !== currentUserId) return false;
            }
          }
          const key = notificationKey(notification);
          if (seenKeys.has(key)) return false;
          seenKeys.add(key);
          return true;
        });
      socialOverview = nextOverview;
      notificationStore.hasSnapshot = true;
      notificationStore.status = 'ready';
      notificationStore.legacyNotifications = snapshot.legacyNotifications === true;
      notificationStore.error = '';
      notificationStore.revision += 1;
      myGamesChallengeError = '';
      const previousChallenges = new Map((previousOverview.challengeNotifications || []).map((entry) => [entry.id, entry]));
      const acceptedTransition = (socialOverview.challengeNotifications || []).some((challenge) => (
        challenge.status === 'accepted' && previousChallenges.get(challenge.id)?.status === 'pending'
      ));
      handleChallengeTransitions(previousOverview, socialOverview);
      if (acceptedTransition) {
        void refreshServerOnlineGames().then(() => {
          updateMyGamesBadge();
          if (!document.querySelector('#my-games-page')?.hidden) renderMyGamesPage();
        });
      }
      if (activeChallengePopup) {
        const popupChallenge = (socialOverview.challengeNotifications || [])
          .find((challenge) => challenge.id === activeChallengePopup.id);
        if (!popupChallenge || popupChallenge.status !== 'pending' || challengeIsExpired(popupChallenge)) {
          hideChallengePopup();
        }
      }
      socialOverviewLoaded = true;
      renderSocialFriends();
      renderSocialRequests();
      renderSocialConversations();
      renderNotificationPanels();
      updateSocialBadges();
      updateMyGamesBadge();
      updateChallengeBadge();
      if (!document.querySelector('#my-games-page')?.hidden) renderMyGamesPage();
      if (!document.querySelector('#challenges-page')?.hidden) renderChallengesPage();
      scheduleChallengeExpiryWatch();
      ensureNotificationRealtime();
      return true;
    } catch (error) {
      if (!authSession?.access_token) return false;
      console.warn('Could not synchronize notifications:', error);
      notificationStore.status = 'error';
      notificationStore.error = error?.message || 'Notifications are temporarily unavailable.';
      notificationStore.notifications = [];
      notificationStore.legacyNotifications = false;
      myGamesChallengeError = notificationStore.error;
      socialOverview = { ...socialOverview, challengeNotifications: [] };
      hideChallengePopup();
      renderNotificationPanels();
      updateSocialBadges();
      updateMyGamesBadge();
      updateChallengeBadge();
      if (!document.querySelector('#my-games-page')?.hidden) renderMyGamesPage();
      if (!document.querySelector('#challenges-page')?.hidden) renderChallengesPage();
      return false;
    } finally {
      notificationStore.refreshPromise = null;
      if (notificationStore.reconcileQueued) {
        notificationStore.reconcileQueued = false;
        requestNotificationReconcile(50);
      }
    }
  })();
  return notificationStore.refreshPromise;
}
function handleChallengeTransitions(previousOverview, nextOverview) {
  const previous = new Map((previousOverview.challengeNotifications || []).map((item) => [item.id, item]));
  for (const challenge of nextOverview.challengeNotifications || []) {
    const old = previous.get(challenge.id);
    const key = `challenge:${challenge.id}:${challenge.status}`;
    if (challenge.isIncoming && challenge.status === 'pending' && (!old || old.status === 'pending' && old.id !== challenge.id)) {
      if (socialOverviewLoaded && !old) {
        showChallengePopup(challenge);
        showToast(`New challenge from @${challenge.senderUsername}.`, { actionLabel: 'View', action: () => openChallengesPage('received') });
      }
    }
    if (old && old.status === 'pending' && challenge.status !== 'pending' && !localReadNotificationKeys.has(key)) {
      if (challenge.status === 'accepted') showToast(challenge.isIncoming ? `You accepted @${challenge.senderUsername}'s challenge.` : `@${challenge.recipientUsername} accepted your challenge.`, { actionLabel: 'My Games', action: () => openMyGamesPage('active') });
      else if (challenge.status === 'declined') showToast(challenge.isIncoming ? `You declined @${challenge.senderUsername}'s challenge.` : `@${challenge.recipientUsername} declined your challenge.`);
      else if (challenge.status === 'cancelled') showToast(challenge.isIncoming ? `@${challenge.senderUsername} cancelled their challenge.` : `Your challenge to @${challenge.recipientUsername} was cancelled.`);
      else if (challenge.status === 'expired') showToast('A challenge expired.');
    }
  }
}

async function refreshSocialOverview() {
  return syncNotificationCenter();
}

function activeGameKey(record) {
  return record.gameId || record.id || record.roomCode || '';
}
function persistGameRecord(record, completed = false) {
  if (!record || !(record.roomCode || record.id)) return;
  const key = `${record.gameId || record.id || ''}|${record.roomCode || ''}`;
  const without = (list) => list.filter((item) => {
    const other = `${item.gameId || item.id || ''}|${item.roomCode || ''}`;
    return other !== key && !(record.id && item.id === record.id);
  });
  activeOnlineGames = without(activeOnlineGames);
  completedOnlineGames = without(completedOnlineGames);
  if (completed || record.status !== 'active') {
    completedOnlineGames = [record, ...completedOnlineGames].slice(0, 80);
  } else {
    activeOnlineGames = [record, ...activeOnlineGames].slice(0, 80);
  }
  saveStoredGameList(activeGamesStorageKey, activeOnlineGames);
  saveStoredGameList(completedGamesStorageKey, completedOnlineGames);
  updateMyGamesBadge();
  if (!document.querySelector('#my-games-page')?.hidden) renderMyGamesPage();
}
function currentOnlineGameRecord(overrides = {}) {
  if (!onlineMode && !onlineRoomCode) return null;
  const roomKey = onlineRoomCode || '';
  const existing = activeOnlineGames.find((item) => (
    (currentOnlineGameId && (item.gameId === currentOnlineGameId || item.id === currentOnlineGameId))
    || (roomKey && item.roomCode === roomKey)
  ));
  const otherColor = playerColor === 'w' ? 'b' : 'w';
  const size = Number(activeBoardSize || customRules.boardSize) || 8;
  const fen = typeof game?.fen === 'function' ? game.fen() : (existing?.currentFen || activeInitialFen || '');
  const moves = typeof game?.history === 'function'
    ? game.history({ verbose: true }).map((move) => ({
      from: move.from, to: move.to, san: move.san, color: move.color,
      ...(move.promotion ? { promotion: move.promotion } : {}),
      ...(move.customPromotionId ? { customPromotionId: move.customPromotionId } : {}),
    }))
    : (existing?.moves || []);
  const whiteId = onlineGameContext.profiles?.w?.id || existing?.whiteId || (playerColor === 'w' ? authSession?.user?.id : null) || null;
  const blackId = onlineGameContext.profiles?.b?.id || existing?.blackId || (playerColor === 'b' ? authSession?.user?.id : null) || null;
  const opponent = onlineGameContext.players?.[otherColor] || existing?.opponent || 'Opponent';
  return {
    id: currentOnlineGameId || existing?.id || '',
    gameId: currentOnlineGameId || existing?.gameId || '',
    roomCode: roomKey || existing?.roomCode || '',
    whiteId, blackId,
    whiteUsername: onlineGameContext.players?.w || existing?.whiteUsername || '',
    blackUsername: onlineGameContext.players?.b || existing?.blackUsername || '',
    opponent,
    opponentAvatar: onlineGameContext.profiles?.[otherColor]?.avatarData || existing?.opponentAvatar || '',
    opponentCountryCode: onlineGameContext.countries?.[otherColor] || onlineGameContext.profiles?.[otherColor]?.countryCode || existing?.opponentCountryCode || null,
    myColor: playerColor,
    chessType: existing && overrides.keepExistingConfig ? existing.chessType : (currentChessType || existing?.chessType || 'normal-chess'),
    modeId: existing && overrides.keepExistingConfig ? existing.modeId : (chessWarsModeForRules(customRules)?.id || existing?.modeId || ''),
    modeName: existing && overrides.keepExistingConfig ? existing.modeName : currentGameModeName(),
    chessTypeLabel: existing && overrides.keepExistingConfig ? existing.chessTypeLabel : currentGameTypeLabel(),
    boardSize: existing && overrides.keepExistingConfig ? existing.boardSize : size,
    pieceCount: fenPieceCount(existing?.initialFen || activeInitialFen || fen),
    timeControl: Number(timeControlSelect?.value) || existing?.timeControl || 0,
    variant: structuredClone(customRules),
    initialFen: activeInitialFen || existing?.initialFen || fen,
    initialPieceIds: structuredClone(activeInitialPieceIds || existing?.initialPieceIds || {}),
    currentFen: fen,
    pgn: typeof game?.pgn === 'function' ? game.pgn() : (existing?.pgn || ''),
    moves,
    turn: typeof game?.turn === 'function' ? game.turn() : (existing?.turn || 'w'),
    clocks: { w: clock?.w ?? existing?.clocks?.w ?? 0, b: clock?.b ?? existing?.clocks?.b ?? 0 },
    status: overrides.status || existing?.status || 'active',
    result: overrides.result ?? existing?.result ?? '',
    termination: overrides.termination ?? existing?.termination ?? '',
    winner: overrides.winner ?? existing?.winner ?? '',
    lastMove: overrides.lastMove || existing?.lastMove || '',
    lastActivity: Date.now(),
    completedAt: overrides.status && overrides.status !== 'active' ? Date.now() : (existing?.completedAt || null),
    createdAt: existing?.createdAt || Date.now(),
  };
}
function persistCurrentOnlineGame(overrides = {}) {
  const record = currentOnlineGameRecord(overrides);
  if (!record) return null;
  persistGameRecord(record, record.status !== 'active');
  return record;
}
async function refreshServerOnlineGames() {
  if (!authSession?.access_token) { serverOnlineGames = []; serverOnlineGamesSyncError = ''; return; }
  try {
    const result = await requestSocialApi('/social/games');
    if (Array.isArray(result)) {
      serverOnlineGames = result;
      serverOnlineGamesSyncError = '';
    }
  } catch (error) {
    serverOnlineGamesSyncError = 'Offline or the game service is unavailable. Showing the last saved games on this device; reconnect to reconcile with the server.';
    console.warn('Saved online games unavailable; using local game records.', error);
  }
}
function activeGameCards() {
  const map = new Map();
  for (const record of activeOnlineGames) {
    if (record.status !== 'active') continue;
    map.set(record.id || record.gameId || record.roomCode, { ...record, source: 'online' });
  }
  for (const record of serverOnlineGames) {
    if (record.status !== 'active') continue;
    for (const [key, entry] of [...map]) {
      if (record.roomCode && entry.roomCode === record.roomCode && key !== record.id) map.delete(key);
    }
    const key = record.id;
    const existing = map.get(key) || {};
    const myColor = record.whiteId === authSession?.user?.id ? 'w'
      : record.blackId === authSession?.user?.id ? 'b'
        : (existing.myColor || 'w');
    const metadata = record.metadata && typeof record.metadata === 'object' ? record.metadata : {};
    const moves = Array.isArray(record.moves) ? record.moves : (existing.moves || []);
    map.set(key, {
      ...existing,
      source: 'online',
      id: record.id,
      gameId: record.id,
      roomCode: record.roomCode || existing.roomCode,
      whiteId: record.whiteId, blackId: record.blackId,
      whiteUsername: record.whiteUsername, blackUsername: record.blackUsername,
      opponent: myColor === 'w'
        ? (record.blackUsername || existing.opponent || 'Waiting for an opponent')
        : (record.whiteUsername || existing.opponent || 'Opponent'),
      myColor,
      chessType: metadata.chessType || existing.chessType || 'normal-chess',
      chessTypeLabel: metadata.chessTypeLabel || metadata.chessType || existing.chessTypeLabel || 'Online chess',
      modeId: metadata.modeId || existing.modeId || '',
      modeName: metadata.modeName || existing.modeName || 'Standard',
      boardSize: Number(record.variant?.boardSize || metadata.boardSize || existing.boardSize) || 8,
      timeControl: Number(metadata.timeControl ?? existing.timeControl) || 0,
      pieceCount: fenPieceCount(record.initialFen || record.currentFen) || existing.pieceCount || 32,
      variant: record.variant || existing.variant,
      initialFen: record.initialFen || existing.initialFen,
      initialPieceIds: record.initialPieceIds || existing.initialPieceIds,
      currentFen: record.currentFen || existing.currentFen,
      moves,
      turn: record.turn || existing.turn || 'w',
      clocks: record.clocks || existing.clocks || {},
      lastMove: existing.lastMove && existing.updatedAt === record.updatedAt
        ? existing.lastMove
        : (moves.length ? (moves.at(-1)?.san || 'Played') : 'None yet'),
      lastActivity: new Date(record.updatedAt || record.lastMoveAt || existing.lastActivity || Date.now()).getTime(),
      createdAt: new Date(record.createdAt || existing.createdAt || Date.now()).getTime(),
      status: 'active',
    });
  }
  return [...map.values()];
}
function completedGameCards() {
  const map = new Map();
  for (const record of completedOnlineGames) map.set(record.id || record.gameId || record.roomCode, { ...record, source: 'online' });
  for (const record of serverOnlineGames) {
    if (record.status === 'active') continue;
    const metadata = record.metadata && typeof record.metadata === 'object' ? record.metadata : {};
    map.set(record.id, {
      id: record.id, gameId: record.id, roomCode: record.roomCode,
      source: 'online',
      opponent: record.whiteId === authSession?.user?.id ? record.blackUsername : record.whiteUsername,
      myColor: record.whiteId === authSession?.user?.id ? 'w' : 'b',
      chessType: metadata.chessType || 'normal-chess',
      chessTypeLabel: metadata.chessTypeLabel || metadata.chessType || 'Online chess',
      modeName: metadata.modeName || 'Standard',
      boardSize: Number(record.variant?.boardSize || metadata.boardSize) || 8,
      pgn: metadata.pgn || record.pgn || '',
      result: record.result || record.status,
      termination: record.termination || '',
      moveCount: Array.isArray(record.moves) ? record.moves.length : 0,
      currentFen: record.currentFen,
      initialFen: record.initialFen,
      initialPieceIds: record.initialPieceIds,
      variant: record.variant,
      lastActivity: new Date(record.completedAt || record.updatedAt || Date.now()).getTime(),
      completedAt: new Date(record.completedAt || record.updatedAt || Date.now()).getTime(),
    });
  }
  return [...map.values()].sort((a, b) => (b.completedAt || b.lastActivity || 0) - (a.completedAt || a.lastActivity || 0));
}
function gameCardTime(value) {
  const date = new Date(Number(value) || Date.now());
  return Number.isNaN(date.getTime()) ? 'just now' : date.toLocaleString();
}
function createMyGameCard({ title, avatarData = '', status = '', statusWaiting = false, meta = [], actions = [] }) {
  const card = document.createElement('article');
  card.className = 'my-game-card';
  const head = document.createElement('div');
  head.className = 'my-game-card-head';
  const titleWrap = document.createElement('div');
  titleWrap.className = 'my-game-card-title';
  titleWrap.append(createSocialAvatar(title.replace(/^@/, '') || '?', avatarData));
  const titleText = document.createElement('div');
  const strong = document.createElement('strong');
  strong.textContent = title;
  titleText.append(strong);
  if (status) {
    const badge = document.createElement('span');
    badge.className = `my-game-status${statusWaiting ? ' waiting' : ''}`;
    badge.textContent = status;
    head.append(titleWrap, badge);
  } else {
    head.append(titleWrap);
  }
  titleWrap.append(titleText);
  card.append(head);
  if (meta.length) {
    const metaWrap = document.createElement('p');
    metaWrap.className = 'my-game-meta';
    for (const item of meta.filter(Boolean)) {
      const span = document.createElement('span');
      span.textContent = item;
      metaWrap.append(span);
    }
    card.append(metaWrap);
  }
  if (actions.length) {
    const actionWrap = document.createElement('div');
    actionWrap.className = 'my-game-actions';
    for (const action of actions) actionWrap.append(action);
    card.append(actionWrap);
  }
  return card;
}
function createGameActionButton(label, primary, handler, disabled = false) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = primary ? 'primary-button' : 'secondary-button';
  button.textContent = label;
  button.disabled = disabled;
  button.addEventListener('click', handler);
  return button;
}
function myGamesEmptyState(text) {
  const paragraph = document.createElement('p');
  paragraph.className = 'my-game-empty';
  paragraph.textContent = text;
  return paragraph;
}
function botGameMetaText(record) {
  const name = botSessionOwnerLabel(record);
  const opponentType = record.opponentType === 'cat-bot' ? 'Cat opponent' : record.opponentType === 'engine' ? 'Unrestricted engine' : 'Computer';
  const moveCount = record.moveCount ?? record.moves?.length ?? 0;
  const clockLabel = record.timeControl ? `${record.timeControl >= 60 ? `${Math.round(record.timeControl / 60)} min` : `${record.timeControl} sec`}` : 'None';
  return [
    `VS Bot · ${opponentType} · ${record.chessTypeLabel || 'Chess'} · ${record.modeName || 'Standard'} · ${record.boardSize || 8}×${record.boardSize || 8}`,
    `${name} · ${record.difficulty || 'CASUAL'} · You play ${record.playerColor === 'b' ? 'Black' : 'White'}`,
    `Clock: ${clockLabel} · ${moveCount} moves`,
    `Last activity: ${gameCardTime(record.lastActivity || record.createdAt)}`,
  ];
}
function reviewCompletedBotGame(record) {
  const title = `${botSessionOwnerLabel(record)} · ${record.termination || record.playerResult || 'Completed'}`;
  openHistoryReplay({
    pgn: record.pgn || '',
    variant: record.variant,
    moves: record.moves,
    positionSnapshots: record.positionSnapshots,
    initialFen: record.initialFen,
    createdAt: record.completedAt || record.lastActivity,
  }, title);
}
function pendingChallengeLists() {
  const challenges = socialOverview.challengeNotifications || [];
  return {
    incoming: challenges.filter((item) => item.isIncoming && item.status === 'pending' && !challengeIsExpired(item)),
    outgoing: challenges.filter((item) => !item.isIncoming && item.status === 'pending' && !challengeIsExpired(item)),
  };
}
function renderChallengesPage() {
  const list = document.querySelector('#challenges-list');
  if (!list) return;
  const { incoming, outgoing } = pendingChallengeLists();
  const status = document.querySelector('#challenges-status');
  for (const [tab, count] of [['received', incoming.length], ['sent', outgoing.length]]) {
    const countElement = document.querySelector(`#challenges-count-${tab}`);
    if (countElement) countElement.textContent = String(count);
    const tabButton = document.querySelector(`[data-challenges-tab="${tab}"]`);
    if (tabButton) {
      const isActive = challengesTab === tab;
      tabButton.classList.toggle('active', isActive);
      tabButton.setAttribute('aria-selected', String(isActive));
    }
  }
  if (status) {
    status.textContent = myGamesChallengeError
      ? `Challenges could not be synced. ${myGamesChallengeError}`
      : authSession?.access_token
        ? 'Pending challenges update automatically. Accept or deny received challenges here.'
        : 'Sign in to load received and sent challenges.';
  }
  list.replaceChildren();
  if (challengesTab === 'sent') {
    if (!outgoing.length) list.append(myGamesEmptyState(authSession?.access_token ? 'No pending sent challenges.' : 'Sign in to load sent challenges.'));
    for (const challenge of outgoing) {
      const meta = challengeMetadataFor(challenge);
      list.append(createMyGameCard({
        title: `@${challenge.recipientUsername}`,
        avatarData: challenge.recipientAvatarData,
        status: 'Pending',
        meta: [challengeModeText(challenge), `Requested color: ${meta.colorPreference === 'w' ? 'White' : meta.colorPreference === 'b' ? 'Black' : 'Random'}`, `Sent ${gameCardTime(new Date(challenge.createdAt).getTime())}`, challenge.roomCode ? `Room ${challenge.roomCode}` : 'Scheduled'],
        actions: [createGameActionButton('Cancel Challenge', false, () => cancelSentChallenge(challenge))],
      }));
    }
    return;
  }
  if (!incoming.length) list.append(myGamesEmptyState(authSession?.access_token ? 'No received challenges waiting for a response.' : 'Sign in to load received challenges.'));
  for (const challenge of incoming) {
    const meta = challengeMetadataFor(challenge);
    list.append(createMyGameCard({
      title: `@${challenge.senderUsername}`,
      avatarData: challenge.senderAvatarData,
      status: 'Pending',
      meta: [challengeModeText(challenge), `Preferred color: ${meta.colorPreference === 'w' ? 'White' : meta.colorPreference === 'b' ? 'Black' : 'Random'}`, `Sent ${gameCardTime(new Date(challenge.createdAt).getTime())}`, challenge.challengeType === 'scheduled' ? 'Scheduled challenge' : challenge.challengeType === 'rematch' ? 'Rematch request' : 'Play now'],
      actions: [
        createGameActionButton('Accept', true, () => acceptChallengeFromMyGames(challenge)),
        createGameActionButton('Deny', false, () => denyChallengeFromMyGames(challenge)),
      ],
    }));
  }
}
function renderMyGamesPage() {
  const list = document.querySelector('#my-games-list');
  const status = document.querySelector('#my-games-status');
  if (!list) return;
  const onlineActive = activeGameCards();
  const botActive = activeBotGameCards();
  const onlineHistory = completedGameCards();
  const botHistory = completedBotGameCards();
  const activeTotal = onlineActive.length + botActive.length;
  const historyTotal = onlineHistory.length + botHistory.length;
  for (const [tab, count] of [['active', activeTotal], ['history', historyTotal]]) {
    const countElement = document.querySelector(`#my-games-count-${tab}`);
    if (countElement) countElement.textContent = String(count);
    const tabButton = document.querySelector(`[data-my-games-tab="${tab}"]`);
    if (tabButton) {
      const isActive = myGamesTab === tab;
      tabButton.classList.toggle('active', isActive);
      tabButton.setAttribute('aria-selected', String(isActive));
    }
  }
  const filterWrap = document.querySelector('#my-games-filters');
  if (filterWrap) filterWrap.hidden = !['active', 'history'].includes(myGamesTab);
  const filterCounts = myGamesTab === 'history'
    ? { all: historyTotal, online: onlineHistory.length, bot: botHistory.length }
    : { all: activeTotal, online: onlineActive.length, bot: botActive.length };
  for (const [filter, count] of Object.entries(filterCounts)) {
    const countElement = document.querySelector(`#my-games-filter-count-${filter}`);
    if (countElement) countElement.textContent = String(count);
    const filterButton = document.querySelector(`[data-my-games-filter="${filter}"]`);
    if (filterButton) {
      const selected = myGamesFilter === filter;
      filterButton.classList.toggle('active', selected);
      filterButton.setAttribute('aria-pressed', String(selected));
    }
  }
  list.replaceChildren();
  const filter = ['all', 'online', 'bot'].includes(myGamesFilter) ? myGamesFilter : 'all';
  if (status) {
    status.textContent = serverOnlineGamesSyncError
      || (myGamesChallengeError
        ? `Some account features could not be synced. ${myGamesChallengeError}`
        : authSession?.access_token
          ? 'Signed in as this account. Online games update automatically. Bot games are saved on this device. Challenges are on the Challenges page.'
          : 'Bot games are saved on this device. Sign in to load online games. Challenges are on the Challenges page.');
  }
  if (myGamesTab === 'active') {
    const visible = [
      ...(filter === 'bot' ? [] : onlineActive.map((record) => ({ kind: 'online', record }))),
      ...(filter === 'online' ? [] : botActive.map((record) => ({ kind: 'bot', record }))),
    ].sort((left, right) => (right.record.lastActivity || right.record.createdAt || 0) - (left.record.lastActivity || left.record.createdAt || 0));
    if (!visible.length) {
      const emptyText = filter === 'bot'
        ? 'No games against bots yet.'
        : filter === 'online'
          ? (authSession?.access_token ? 'No active online games yet.' : 'Sign in to load active online games.')
          : 'No active games yet. Start a match against a computer opponent or challenge someone online.';
      list.append(myGamesEmptyState(emptyText));
    }
    for (const { kind, record } of visible) {
      if (kind === 'bot') {
        const isTurn = (record.turn || 'w') === (record.playerColor || 'w');
        const current = activeBotSessionId === record.id && !onlineMode && !gameResult;
        list.append(createMyGameCard({
          title: `${botSessionOwnerLabel(record)}`,
          avatarData: record.botPersonality?.portrait || '',
          status: current ? (isTurn ? 'Your Turn' : 'Open now') : isTurn ? 'Your Turn' : 'Bot Turn',
          statusWaiting: !isTurn && !current,
          meta: botGameMetaText(record),
          actions: [createGameActionButton(current ? 'Return to board' : 'Resume Game', true, () => resumeBotGame(record))],
        }));
        continue;
      }
      const myColor = record.myColor || 'w';
      const turn = record.turn || 'w';
      const isTurn = turn === myColor;
      const opponent = record.opponent || 'Waiting for an opponent';
      const current = onlineMode && (onlineRoomCode === record.roomCode
        || (record.gameId && currentOnlineGameId === record.gameId));
      list.append(createMyGameCard({
        title: `@${String(opponent).replace(/^@/, '')}`,
        avatarData: record.opponentAvatar,
        status: current ? 'Open now' : isTurn ? 'Your Turn' : 'Waiting',
        statusWaiting: !isTurn && !current,
        meta: [
          `Online · ${record.chessTypeLabel || 'Online chess'} · ${record.modeName || 'Standard'} · ${record.boardSize || 8}×${record.boardSize || 8}`,
          `${record.pieceCount || 32} pieces`,
          `Clock: ${record.timeControl ? `${record.timeControl >= 60 ? `${Math.round(record.timeControl / 60)} min` : `${record.timeControl} sec`}` : 'None'}`,
          `Turn: ${isTurn ? 'You' : 'Opponent'}`,
          `Last move: ${record.lastMove || (record.moves?.length ? record.moves.at(-1).san || 'Played' : 'None yet')}`,
          `Last activity: ${gameCardTime(record.lastActivity)}`,
          `Room ${record.roomCode}`,
        ],
        actions: [createGameActionButton(current ? 'Return to board' : 'Resume Game', true, () => resumeOnlineGame(record))],
      }));
    }
  } else {
    const visible = [
      ...(filter === 'bot' ? [] : onlineHistory.map((record) => ({ kind: 'online', record }))),
      ...(filter === 'online' ? [] : botHistory.map((record) => ({ kind: 'bot', record }))),
    ].sort((left, right) => (right.record.completedAt || right.record.lastActivity || 0) - (left.record.completedAt || left.record.lastActivity || 0));
    if (!visible.length) {
      const emptyText = filter === 'bot'
        ? 'No games against bots yet.'
        : filter === 'online'
          ? (authSession?.access_token ? 'No completed online games yet.' : 'Sign in to load completed online games.')
          : 'No completed games yet.';
      list.append(myGamesEmptyState(emptyText));
    }
    for (const { kind, record } of visible) {
      if (kind === 'bot') {
        const resultText = record.playerResult === 'win' ? 'Won' : record.playerResult === 'loss' ? 'Lost' : 'Draw';
        const actions = [];
        if (record.pgn || record.moves?.length) actions.push(createGameActionButton('Review Game', false, () => reviewCompletedBotGame(record)));
        list.append(createMyGameCard({
          title: `${botSessionOwnerLabel(record)}`,
          avatarData: record.botPersonality?.portrait || '',
          status: resultText,
          statusWaiting: record.playerResult !== 'win',
          meta: [
            `VS Bot · ${record.chessTypeLabel || 'Chess'} · ${record.modeName || 'Standard'} · ${record.boardSize || 8}×${record.boardSize || 8}`,
            `Result: ${resultText}${record.termination ? ` · ${record.termination}` : ''} · Winner: ${record.winner || 'Unknown'}`,
            `${record.difficulty || 'CASUAL'} · You played ${record.playerColor === 'b' ? 'Black' : 'White'} · ${record.moveCount ?? record.moves?.length ?? 0} moves`,
            `Started: ${gameCardTime(record.createdAt)} · Completed: ${gameCardTime(record.completedAt || record.lastActivity)}`,
          ],
          actions,
        }));
        continue;
      }
      const resultText = record.result === '1-0' || record.result === '0-1' || record.result === '1/2-1/2' ? record.result : (record.result || record.status || 'completed');
      const actions = [];
      if (record.pgn) actions.push(createGameActionButton('Review game', false, () => reviewCompletedOnlineGame(record)));
      list.append(createMyGameCard({
        title: `@${String(record.opponent || 'Opponent').replace(/^@/, '')}`,
        status: record.termination || record.status || 'Completed',
        statusWaiting: true,
        meta: [
          `Online · ${record.chessTypeLabel || 'Online chess'} · ${record.modeName || 'Standard'} · ${record.boardSize || 8}×${record.boardSize || 8}`,
          `Result: ${resultText}${record.winner ? ` · Winner: ${record.winner}` : ''}`,
          `Completed: ${gameCardTime(record.completedAt || record.lastActivity)}`,
          `${record.moveCount ?? record.moves?.length ?? 0} moves`,
        ],
        actions,
      }));
    }
  }
}
function updateChallengeBadge() {
  const { incoming } = pendingChallengeLists();
  const count = incoming.length;
  const badge = document.querySelector('#challenges-badge');
  if (!badge) return;
  badge.hidden = count === 0;
  badge.textContent = count > 9 ? '9+' : String(count);
  badge.setAttribute('aria-label', `${count} pending incoming ${count === 1 ? 'challenge' : 'challenges'}`);
}
function updateMyGamesBadge() {
  const onlineMyTurn = activeGameCards().filter((record) => record.status === 'active' && (record.turn || 'w') === (record.myColor || 'w')).length;
  const botMyTurn = activeBotGameCards().filter((record) => (record.turn || 'w') === (record.playerColor || 'w')).length;
  const count = onlineMyTurn + botMyTurn;
  const badge = document.querySelector('#my-games-badge');
  if (badge) {
    badge.hidden = count === 0;
    badge.textContent = count > 9 ? '9+' : String(count);
    badge.setAttribute('aria-label', `${count} active ${count === 1 ? 'game needs' : 'games need'} your attention`);
  }
  updateChallengeBadge();
}
function openMyGamesPage(tab = 'active') {
  if (['received', 'sent'].includes(tab)) {
    openChallengesPage(tab);
    return;
  }
  myGamesTab = ['active', 'history'].includes(tab) ? tab : 'active';
  const page = document.querySelector('#my-games-page');
  if (!page) return;
  gamePage.hidden = true;
  profilesPage.hidden = true;
  playerProfilePage.hidden = true;
  const challengesPageElement = document.querySelector('#challenges-page');
  if (challengesPageElement) challengesPageElement.hidden = true;
  page.hidden = false;
  closeSidebar();
  renderMyGamesPage();
  updateMyGamesBadge();
  void loadBotGameSessions();
  if (authSession?.access_token) {
    void syncNotificationCenter();
    refreshServerOnlineGames().then(() => renderMyGamesPage()).catch(() => {});
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
function closeMyGamesPage() {
  document.querySelector('#my-games-page').hidden = true;
  gamePage.hidden = false;
  renderBoard();
  renderCapturedPieces();
}
function openChallengesPage(tab = 'received') {
  challengesTab = ['received', 'sent'].includes(tab) ? tab : 'received';
  const page = document.querySelector('#challenges-page');
  if (!page) return;
  gamePage.hidden = true;
  profilesPage.hidden = true;
  playerProfilePage.hidden = true;
  const myGamesPageElement = document.querySelector('#my-games-page');
  if (myGamesPageElement) myGamesPageElement.hidden = true;
  page.hidden = false;
  closeNotificationPanel();
  closeSidebar();
  renderChallengesPage();
  updateChallengeBadge();
  if (authSession?.access_token) void syncNotificationCenter();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
function closeChallengesPage() {
  const page = document.querySelector('#challenges-page');
  if (page) page.hidden = true;
  gamePage.hidden = false;
  renderBoard();
  renderCapturedPieces();
}
function resumeOnlineGame(record) {
  const gameId = record?.gameId || record?.id || null;
  if (!record?.roomCode && !gameId) {
    showMessage('Game unavailable', 'This saved game does not have a room code or game ID.');
    return;
  }
  if (onlineMode && (onlineRoomCode === record.roomCode || (gameId && currentOnlineGameId === gameId))
    && onlineSocket?.readyState === WebSocket.OPEN) {
    closeMyGamesPage();
    return;
  }
  if (onlineMode || onlineRoomCode) persistCurrentOnlineGame();
  if (onlineSocket) {
    const oldSocket = onlineSocket;
    onlineSocket = null;
    onlineReady = false;
    try { oldSocket.close(1000, 'Switching games.'); } catch { /* ignore */ }
  }
  onlineRoomCode = null;
  currentOnlineGameId = null;
  onlineGameContext = { players: {}, profiles: {}, countries: {} };
  closeMyGamesPage();
  if (record.roomCode) document.querySelector('#online-room-code').value = record.roomCode;
  connectToOnlineRoom('join', record.roomCode || '', '', gameId);
}
async function acceptChallengeFromMyGames(challenge) {
  if (challenge.challengeType === 'now' || challenge.challengeType === 'rematch') {
    if (onlineMode || onlineRoomCode) persistCurrentOnlineGame();
    if (onlineSocket) {
      const oldSocket = onlineSocket;
      onlineSocket = null;
      onlineReady = false;
      try { oldSocket.close(1000, 'Switching games.'); } catch { /* ignore */ }
    }
    onlineRoomCode = null;
    currentOnlineGameId = null;
    if (!document.querySelector('#challenges-page')?.hidden) closeChallengesPage();
    else closeMyGamesPage();
    joinGameChallenge(challenge);
    return;
  }
  try {
    await requestSocialApi('/social/challenges/respond', 'POST', { challengeId: challenge.id, accept: true });
    hideChallengePopup();
    await refreshSocialOverview();
    await refreshServerOnlineGames();
    updateMyGamesBadge();
    if (!document.querySelector('#my-games-page')?.hidden) renderMyGamesPage();
    showToast('Challenge accepted. The game is in My Games → Active.');
  } catch (error) {
    console.error('Could not accept challenge:', error);
    showToast(error.message || 'Could not accept the challenge.');
  }
}
async function denyChallengeFromMyGames(challenge) {
  try {
    await requestSocialApi('/social/challenges/respond', 'POST', { challengeId: challenge.id, accept: false });
    if (activeChallengePopup?.id === challenge.id) hideChallengePopup();
    await refreshSocialOverview();
    showToast('Challenge declined.');
  } catch (error) {
    console.error('Could not decline challenge:', error);
    showToast(error.message || 'Could not decline the challenge.');
  }
}
async function cancelSentChallenge(challenge) {
  try {
    await requestSocialApi('/social/challenges/cancel', 'POST', { challengeId: challenge.id });
    await refreshSocialOverview();
    showToast('Challenge cancelled.');
  } catch (error) {
    console.error('Could not cancel challenge:', error);
    showToast(error.message || 'Could not cancel the challenge.');
  }
}
function reviewCompletedOnlineGame(record) {
  const dialog = document.querySelector('#history-dialog');
  if (!dialog.open) dialog.showModal();
  openHistoryReplay({
    pgn: record.pgn,
    variant: record.variant,
    createdAt: record.completedAt || record.lastActivity,
  }, `${record.opponent || 'Online game'} · ${record.termination || record.result || 'Completed'}`);
}

function renderGameHistory(matches, type) {
  const list = document.querySelector('#history-list');
  list.replaceChildren();
  closeHistoryReplay();
  if (!matches.length) {
    const empty = document.createElement('li');
    empty.className = 'history-empty';
    empty.textContent = type === 'offline'
      ? 'No offline matches have been saved on this browser yet.'
      : 'No online matches have been saved to your account yet.';
    list.append(empty);
    return;
  }
  for (const match of matches) {
    const item = document.createElement('li');
    item.className = 'history-match';
    const header = document.createElement('div');
    header.className = 'history-match-heading';
    const title = document.createElement('strong');
    const result = type === 'offline'
      ? match.result
      : match.result === '1/2-1/2'
        ? 'draw'
        : (match.result === '1-0') === (match.playerColor === 'w') ? 'win' : 'loss';
    title.textContent = `${result[0].toUpperCase()}${result.slice(1)} · ${type === 'offline'
      ? match.opponent || 'Computer'
      : `@${match.opponentUsername}`}`;
    const timestamp = new Date(match.createdAt);
    const date = document.createElement('span');
    date.textContent = Number.isNaN(timestamp.getTime()) ? 'Date unavailable' : timestamp.toLocaleString();
    header.append(title, date);
    const meta = document.createElement('p');
    meta.className = 'history-match-meta';
    const resultText = type === 'offline' ? result : match.result;
    const termination = match.termination === 'checkmate'
      ? 'Checkmate'
      : match.termination === 'resignation'
        ? 'Resignation'
        : match.termination === 'time'
          ? 'Time'
          : 'Draw';
    meta.textContent = `${type === 'offline' ? 'Offline' : 'Online'} · ${termination} · ${resultText}`;
    item.append(header, meta);
    const variant = match.variant || variantFromHistoryPgn(match.pgn);
    if (variant && !isStandardHistoryVariant(variant)) {
      const variantLabel = document.createElement('span');
      variantLabel.className = 'history-variant-label';
      variantLabel.textContent = describeHistoryVariant(variant);
      item.append(variantLabel);
      const customPieces = Array.isArray(variant.customPieces) ? variant.customPieces : [];
      if (customPieces.length) {
        const pieceDetails = document.createElement('p');
        pieceDetails.className = 'history-match-meta';
        pieceDetails.textContent = `Custom pieces used: ${customPieces.map((piece) => (
          `${piece.name} (${piece.symbol})`
        )).join(', ')}`;
        item.append(pieceDetails);
      }
    }
    if (typeof match.pgn === 'string' && match.pgn.trim()) {
      const review = document.createElement('button');
      review.className = 'primary-button history-review-button';
      review.type = 'button';
      review.textContent = 'Review game on board';
      review.addEventListener('click', () => openHistoryReplay(match, title.textContent));
      item.append(review);
      const details = document.createElement('details');
      const summary = document.createElement('summary');
      summary.textContent = 'View moves (PGN)';
      const pgn = document.createElement('pre');
      pgn.textContent = match.pgn;
      details.append(summary, pgn);
      item.append(details);
    }
    list.append(item);
  }
}

function variantFromHistoryPgn(pgn) {
  if (typeof pgn !== 'string') return null;
  const encoded = pgn.match(/^\[OpenboardVariant "([^"]+)"\]$/m)?.[1];
  if (!encoded) return null;
  try {
    const variant = JSON.parse(decodeURIComponent(encoded));
    if (variant?.boardSize !== 8 || typeof variant.noDraws !== 'boolean'
      || !variant.pieceMovements || !Array.isArray(variant.customPieces)) return null;
    return variant;
  } catch (error) {
    console.error('Could not read the saved custom variant from game history:', error);
    return null;
  }
}

function isStandardHistoryVariant(variant) {
  return variant.boardSize === 8
    && variant.noDraws === false
    && variant.customPieces.length === 0
    && Object.entries(defaultCustomRules.pieceMovements).every(([piece, standardSides]) => (
      ['w', 'b'].every((color) => (
        JSON.stringify(variant.pieceMovements?.[piece]?.[color]) === JSON.stringify(standardSides[color])
      ))
    ));
}

function describeHistoryVariant(variant) {
  const names = [...new Set((variant.customPieces || [])
    .map((piece) => typeof piece.name === 'string' ? piece.name.trim() : '')
    .filter(Boolean))];
  const changedMovements = Object.entries(defaultCustomRules.pieceMovements).filter(([piece, standardSides]) => (
    ['w', 'b'].some((color) => (
      JSON.stringify(variant.pieceMovements?.[piece]?.[color]) !== JSON.stringify(standardSides[color])
    ))
  )).length;
  const parts = [];
  if (names.length) parts.push(`${names.join(', ')} variant`);
  else parts.push('Custom rules');
  if (variant.noDraws) parts.push('no draws');
  if (changedMovements) parts.push(`${changedMovements} movement rule${changedMovements === 1 ? '' : 's'} changed`);
  return parts.join(' · ');
}

function stopHistoryReplay() {
  if (historyReplayTimer !== null) {
    clearInterval(historyReplayTimer);
    historyReplayTimer = null;
  }
}

function closeHistoryReplay() {
  stopHistoryReplay();
  const replay = document.querySelector('#history-replay');
  if (replay) replay.hidden = true;
  const list = document.querySelector('#history-list');
  if (list) list.hidden = false;
  historyReplayGame = null;
  historyReplayInitialFen = '';
  historyReplayMoves = [];
  historyReplayPositionSnapshots = [];
  historyReplayVariant = null;
  historyReplayIndex = 0;
  historyReplayFlipped = false;
}

function renderHistoryReplayBoard() {
  const board = document.querySelector('#history-replay-board');
  const size = historyReplayGame.board().length;
  const rows = [...Array(size).keys()];
  const cols = [...Array(size).keys()];
  if (historyReplayFlipped) {
    rows.reverse();
    cols.reverse();
  }
  board.style.setProperty('--board-size', size);
  board.replaceChildren();
  const lastMove = historyReplayIndex > 0 ? historyReplayMoves[historyReplayIndex - 1] : null;
  rows.forEach((rank, rowIndex) => {
    cols.forEach((file, colIndex) => {
      const square = `${String.fromCharCode(97 + file)}${size - rank}`;
      const piece = historyReplayGame.get(square);
      const customPieceId = historyReplayPositionSnapshots[historyReplayIndex]?.pieceIds?.[square];
      const customPiece = historyReplayVariant?.customPieces?.find((candidate) => candidate.id === customPieceId);
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = `square ${(rank + file) % 2 === 0 ? 'light' : 'dark'}`;
      cell.dataset.square = square;
      cell.disabled = true;
      cell.setAttribute('role', 'gridcell');
      cell.setAttribute('aria-label', `${square}${piece
        ? `, ${piece.color === 'w' ? 'white' : 'black'} ${customPiece?.name ?? piece.type}`
        : ''}`);
      if (lastMove?.from === square || lastMove?.to === square) cell.classList.add('last-move');
      if (colIndex === 0) {
        const rankLabel = document.createElement('span');
        rankLabel.className = `coordinate rank-coordinate ${(rank + file) % 2 === 0 ? 'on-light' : 'on-dark'}`;
        rankLabel.textContent = String(size - rank);
        cell.append(rankLabel);
      }
      if (rowIndex === size - 1) {
        const fileLabel = document.createElement('span');
        fileLabel.className = `coordinate file-coordinate ${(rank + file) % 2 === 0 ? 'on-light' : 'on-dark'}`;
        fileLabel.textContent = String.fromCharCode(97 + file);
        cell.append(fileLabel);
      }
      if (piece) {
        cell.append(createPieceElement(piece, customPiece));
      }
      board.append(cell);
    });
  });
}

function renderHistoryReplayMoves() {
  const moves = document.querySelector('#history-replay-moves');
  moves.replaceChildren();
  for (let index = 0; index < historyReplayMoves.length; index += 2) {
    const row = document.createElement('div');
    row.className = 'history-replay-move-row';
    const number = document.createElement('span');
    number.className = 'history-replay-move-number';
    number.textContent = `${Math.floor(index / 2) + 1}.`;
    row.append(number);
    for (let offset = 0; offset < 2 && index + offset < historyReplayMoves.length; offset += 1) {
      const ply = index + offset + 1;
      const move = historyReplayMoves[index + offset];
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = move.san;
      button.className = 'history-replay-move';
      button.setAttribute('aria-label', `${ply % 2 ? 'White' : 'Black'} move ${Math.ceil(ply / 2)}: ${move.san}`);
      if (historyReplayIndex === ply) button.classList.add('active');
      button.addEventListener('click', () => setHistoryReplayPosition(ply));
      row.append(button);
    }
    moves.append(row);
  }
}

function renderHistoryReplay() {
  renderHistoryReplayBoard();
  const position = document.querySelector('#history-replay-position');
  if (historyReplayIndex === 0) {
    position.textContent = 'Starting position';
  } else {
    const move = historyReplayMoves[historyReplayIndex - 1];
    position.textContent = `Move ${Math.ceil(historyReplayIndex / 2)} · ${move.color === 'w' ? 'White' : 'Black'} played ${move.san}`;
  }
  const seek = document.querySelector('#history-replay-seek');
  seek.max = String(historyReplayMoves.length);
  seek.value = String(historyReplayIndex);
  document.querySelector('#history-replay-first').disabled = historyReplayIndex === 0;
  document.querySelector('#history-replay-previous').disabled = historyReplayIndex === 0;
  document.querySelector('#history-replay-next').disabled = historyReplayIndex === historyReplayMoves.length;
  document.querySelector('#history-replay-last').disabled = historyReplayIndex === historyReplayMoves.length;
  const play = document.querySelector('#history-replay-play');
  play.textContent = historyReplayTimer === null ? '▶' : 'Ⅱ';
  play.setAttribute('aria-label', historyReplayTimer === null ? 'Play replay' : 'Pause replay');
  play.title = historyReplayTimer === null ? 'Play replay' : 'Pause replay';
  play.disabled = historyReplayMoves.length === 0 || historyReplayIndex === historyReplayMoves.length;
  renderHistoryReplayMoves();
}

function historyReplayBoardForFen(fen) {
  const size = String(fen ?? '').split(' ')[0]?.split('/').length || 8;
  if (size === 8) return new Chess(fen);
  const board = new window.OpenboardLargeChess(size);
  if (!board.load(fen)) throw new Error('The saved board size position is invalid.');
  return board;
}
function setHistoryReplayPosition(index) {
  stopHistoryReplay();
  historyReplayIndex = Math.max(0, Math.min(historyReplayMoves.length, index));
  document.querySelector('#history-replay-error').textContent = '';
  if (historyReplayPositionSnapshots.length === historyReplayMoves.length + 1) {
    const snapshot = historyReplayPositionSnapshots[historyReplayIndex];
    historyReplayGame = historyReplayBoardForFen(snapshot.fen);
    renderHistoryReplay();
    return;
  }
  const fullGame = new Chess(historyReplayInitialFen);
  for (let moveIndex = 0; moveIndex < historyReplayIndex; moveIndex += 1) {
    const move = historyReplayMoves[moveIndex];
    if (!fullGame.move({ from: move.from, to: move.to, promotion: move.promotion })) {
      throw new Error(`Could not replay move ${moveIndex + 1} (${move.san}).`);
    }
  }
  historyReplayGame = fullGame;
  renderHistoryReplay();
}

function openHistoryReplay(match, label) {
  stopHistoryReplay();
  historyReplayMoves = [];
  historyReplayGame = null;
  historyReplayInitialFen = '';
  historyReplayPositionSnapshots = [];
  historyReplayVariant = null;
  historyReplayIndex = 0;
  document.querySelector('#history-replay-title').textContent = label;
  document.querySelector('#history-replay-error').textContent = '';
  historyReplayVariant = match.variant && typeof match.variant === 'object'
    && Array.isArray(match.variant.customPieces)
    ? structuredClone(match.variant)
    : null;
  if (Array.isArray(match.positionSnapshots)
    && Array.isArray(match.moves)
    && match.positionSnapshots.length === match.moves.length + 1
    && match.positionSnapshots.every((snapshot) => typeof snapshot?.fen === 'string'
      && snapshot.pieceIds && typeof snapshot.pieceIds === 'object')
    && match.moves.every((move) => typeof move?.from === 'string'
      && typeof move.to === 'string'
      && typeof move.san === 'string'
      && (move.color === 'w' || move.color === 'b'))) {
    try {
      match.positionSnapshots.forEach((snapshot) => historyReplayBoardForFen(snapshot.fen));
    } catch (error) {
      document.querySelector('#history-replay-error').textContent =
        `This saved game's position history is invalid: ${error.message}`;
      document.querySelector('#history-replay').hidden = false;
      document.querySelector('#history-list').hidden = true;
      return;
    }
    historyReplayMoves = match.moves;
    historyReplayPositionSnapshots = match.positionSnapshots;
    historyReplayIndex = 0;
    historyReplayGame = historyReplayBoardForFen(historyReplayPositionSnapshots[0].fen);
    historyReplayInitialFen = historyReplayPositionSnapshots[0].fen;
    historyReplayFlipped = false;
    document.querySelector('#history-replay').hidden = false;
    document.querySelector('#history-list').hidden = true;
    renderHistoryReplay();
    return;
  }
  const replayGame = new Chess();
  if (!replayGame.load_pgn(match.pgn)) {
    const error = document.querySelector('#history-replay-error');
    error.textContent = 'This saved game contains moves that could not be replayed.';
    document.querySelector('#history-replay').hidden = false;
    document.querySelector('#history-list').hidden = true;
    return;
  }
  historyReplayMoves = replayGame.history({ verbose: true });
  while (replayGame.history().length) replayGame.undo();
  historyReplayGame = replayGame;
  historyReplayInitialFen = replayGame.fen();
  historyReplayIndex = 0;
  historyReplayFlipped = false;
  document.querySelector('#history-replay-title').textContent = label;
  document.querySelector('#history-replay-error').textContent = '';
  document.querySelector('#history-replay').hidden = false;
  document.querySelector('#history-list').hidden = true;
  renderHistoryReplay();
}

function playHistoryReplay() {
  if (historyReplayTimer !== null) {
    stopHistoryReplay();
    renderHistoryReplay();
    return;
  }
  if (historyReplayIndex >= historyReplayMoves.length) setHistoryReplayPosition(0);
  const interval = Number(document.querySelector('#history-replay-speed').value);
  historyReplayTimer = setInterval(() => {
    if (historyReplayIndex >= historyReplayMoves.length) {
      stopHistoryReplay();
      renderHistoryReplay();
      return;
    }
    if (historyReplayPositionSnapshots.length === historyReplayMoves.length + 1) {
      historyReplayIndex += 1;
      historyReplayGame = new Chess(historyReplayPositionSnapshots[historyReplayIndex].fen);
      if (historyReplayIndex === historyReplayMoves.length) stopHistoryReplay();
      renderHistoryReplay();
      return;
    }
    const move = historyReplayMoves[historyReplayIndex];
    if (!historyReplayGame.move({ from: move.from, to: move.to, promotion: move.promotion })) {
      stopHistoryReplay();
      document.querySelector('#history-replay-error').textContent =
        `Could not replay move ${historyReplayIndex + 1} (${move.san}).`;
      renderHistoryReplay();
      return;
    }
    historyReplayIndex += 1;
    if (historyReplayIndex === historyReplayMoves.length) stopHistoryReplay();
    renderHistoryReplay();
  }, interval);
  renderHistoryReplay();
}

async function loadGameHistory(type = activeHistoryType) {
  closeHistoryReplay();
  activeHistoryType = type;
  document.querySelectorAll('[data-history-kind]').forEach((button) => {
    const active = button.dataset.historyKind === type;
    button.classList.toggle('active', active);
    button.setAttribute('aria-selected', String(active));
  });
  const status = document.querySelector('#history-status');
  const signInButton = document.querySelector('#history-signin');
  signInButton.hidden = true;
  if (type === 'offline') {
    try {
      const saved = JSON.parse(localStorage.getItem(offlineGameHistoryStorageKey()) || '[]');
      if (!Array.isArray(saved)) throw new Error('Saved offline match history has an invalid format.');
      renderGameHistory(saved.filter((match) => match && typeof match.pgn === 'string'), type);
      status.textContent = 'Offline matches are stored in this browser and are separate from online matches.';
    } catch (error) {
      console.error('Could not load offline match history:', error);
      status.textContent = error.message || 'Could not load offline match history.';
      document.querySelector('#history-list').replaceChildren();
    }
    return;
  }
  if (!authSession?.access_token) {
    status.textContent = 'Sign in to load online matches saved to your account.';
    document.querySelector('#history-list').replaceChildren();
    signInButton.hidden = false;
    return;
  }
  status.textContent = 'Loading online matches…';
  try {
    const matches = await requestSocialApi('/social/history/online');
    renderGameHistory(Array.isArray(matches) ? matches : [], type);
    status.textContent = 'Online matches are saved to your account and are separate from offline matches.';
  } catch (error) {
    console.error('Could not load online match history:', error);
    status.textContent = error.message || 'Could not load online match history.';
    document.querySelector('#history-list').replaceChildren();
  }
}

function openGameHistory() {
  if (!document.querySelector('#history-dialog').open) {
    activeHistoryType = 'offline';
    document.querySelector('#history-dialog').showModal();
  }
  void loadGameHistory(activeHistoryType);
}

async function refreshSocialPanel() {
  if (activeSocialPanel === 'announcements') {
    renderAnnouncementItems(
      document.querySelector('#social-announcements-list'),
      announcements,
      'No announcements yet.',
    );
    document.querySelector('#social-panel-status').textContent = '';
    markAnnouncementsSeen();
    return;
  }
  if (!authSession?.access_token) {
    document.querySelectorAll('.social-panel-view').forEach((view) => { view.hidden = true; });
    document.querySelector('#social-signed-out').hidden = false;
    document.querySelector('#social-panel-status').textContent = '';
    document.querySelector('#social-panel-title').textContent = 'Sign in required';
    return;
  }
  document.querySelector('#social-panel-status').textContent = 'Refreshing…';
  try {
    const synced = await refreshSocialOverview();
    document.querySelector('#social-panel-status').textContent = synced === false && notificationStore.error
      ? notificationStore.error
      : '';
    if (activeSocialPanel === 'messages') renderSocialConversations();
  } catch (error) {
    console.error('Could not refresh social features:', error);
    document.querySelector('#social-panel-status').textContent = error.message || 'Social features are temporarily unavailable.';
  }
}

function openSocialPanel(panelName) {
  if (panelName === 'notifications') {
    openNotificationPanel('sidebar');
    return;
  }
  if (activeSocialPanel === panelName && !socialPanel.hidden) {
    closeSocialPanel();
    return;
  }
  closeNotificationPanel();
  showSocialView(panelName);
  socialPanel.hidden = false;
  document.querySelectorAll('[data-social-panel]').forEach((button) => {
    const active = button.dataset.socialPanel === panelName;
    button.setAttribute('aria-expanded', String(active));
  });
  if (panelName === 'settings') {
    document.querySelector('#dock-board-theme').value = boardThemeSelect.value;
    document.querySelector('#dock-piece-set').value = pieceSetSelect.value;
    document.querySelector('#dock-interface-theme').value = interfaceThemeSelect.value;
    document.querySelector('#dock-sound-toggle').checked = soundToggle.checked;
    document.querySelector('#dock-country-save').disabled = !authSession?.access_token;
    document.querySelector('#social-account-settings').textContent = authSession?.access_token
      ? `Account · ${authUsername || authSession.user?.email || 'signed in'}`
      : 'Sign in or create an account';
    document.querySelector('#dock-country-status').textContent = authSession?.access_token
      ? 'Choose the country flag shown beside your username.'
      : 'Sign in to set your profile country.';
    if (authSession?.access_token) {
      requestPlayerProfile().then((profile) => {
        document.querySelector('#dock-country-select').value = profile.countryCode || '';
      }).catch((error) => {
        console.error('Could not load profile country for settings:', error);
        document.querySelector('#dock-country-status').textContent = error.message || 'Could not load your profile country.';
      });
    } else {
      document.querySelector('#dock-country-select').value = '';
    }
  } else {
    refreshSocialPanel();
  }
}

function closeSocialPanel() {
  socialPanel.hidden = true;
  activeSocialPanel = '';
  document.querySelectorAll('[data-social-panel]').forEach((button) => {
    button.setAttribute('aria-expanded', 'false');
  });
}

async function respondToFriendRequest(requestId, accept) {
  document.querySelector('#social-panel-status').textContent = accept ? 'Adding friend…' : 'Declining request…';
  try {
    await requestSocialApi('/social/friends/respond', 'POST', { requestId, accept });
    await refreshSocialOverview();
    document.querySelector('#social-panel-status').textContent = accept ? 'Friend added.' : 'Request declined.';
    if (activeSocialTab === 'requests' && accept) selectSocialFriendsTab('friends');
  } catch (error) {
    console.error('Could not update friend request:', error);
    document.querySelector('#social-panel-status').textContent = error.message || 'Could not update friend request.';
  }
}

function selectSocialFriendsTab(tab) {
  activeSocialTab = tab;
  const friendsSelected = tab === 'friends';
  document.querySelectorAll('[data-friends-tab]').forEach((button) => {
    const active = button.dataset.friendsTab === tab;
    button.classList.toggle('active', active);
    button.setAttribute('aria-selected', String(active));
  });
  document.querySelector('#friend-request-form').hidden = !friendsSelected;
  document.querySelector('#social-friends-list').hidden = !friendsSelected;
  document.querySelector('#social-requests-list').hidden = friendsSelected;
}

async function sendFriendRequest(username) {
  document.querySelector('#social-panel-status').textContent = 'Searching for player…';
  try {
    const result = await requestSocialApi('/social/friends/request', 'POST', { username });
    await refreshSocialOverview();
    if (result.status === 'incoming') {
      selectSocialFriendsTab('requests');
      document.querySelector('#social-panel-status').textContent = 'This player already sent you a request. Review it in Requests.';
    } else if (result.status === 'already_friends') {
      document.querySelector('#social-panel-status').textContent = `You are already friends with @${username}.`;
    } else {
      document.querySelector('#social-panel-status').textContent = 'Friend request sent.';
    }
  } catch (error) {
    console.error('Could not send friend request:', error);
    document.querySelector('#social-panel-status').textContent = error.message || 'Could not send friend request.';
  }
}

async function openSocialConversation(friendId) {
  const friend = socialOverview.friends.find((entry) => entry.id === friendId);
  if (!friend) return;
  activeSocialConversation = friend;
  setCountryPlayerName(
    document.querySelector('#social-conversation-name'),
    friend.username,
    friend.countryCode,
  );
  document.querySelector('#social-conversation-list').hidden = true;
  const conversation = document.querySelector('#social-conversation');
  conversation.hidden = false;
  document.querySelector('#social-message-input').focus();
  await loadSocialMessages(friend);
}

async function loadSocialMessages(friend) {
  const list = document.querySelector('#social-message-list');
  list.replaceChildren();
  try {
    const messages = await requestSocialApi(`/social/messages/${encodeURIComponent(friend.id)}`);
    for (const message of messages) {
      const item = document.createElement('li');
      item.className = `social-message${message.senderId === authSession?.user?.id ? ' mine' : ''}`;
      const content = document.createElement('span');
      content.textContent = message.body;
      const timestamp = document.createElement('time');
      timestamp.dateTime = message.createdAt;
      const date = new Date(message.createdAt);
      timestamp.textContent = Number.isNaN(date.getTime())
        ? ''
        : date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      item.append(content, timestamp);
      list.append(item);
    }
    if (!messages.length) appendSocialEmpty(list, 'Say hello to start the conversation.');
    list.scrollTop = list.scrollHeight;
    await refreshSocialOverview();
  } catch (error) {
    console.error('Could not load direct messages:', error);
    document.querySelector('#social-panel-status').textContent = error.message || 'Could not load this conversation.';
  }
}

function runSidebarAction(action) {
  closeSidebar();
  if (action === 'computer') {
    navigateToAppPage();
    document.querySelector('#game').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } else if (action === 'online') openOnlineDialog('friends');
  else if (action === 'watch') openOnlineDialog('public');
  else if (action === 'watch-invite') openOnlineDialog('friends');
  else if (action === 'bots') botDirectory.showModal();
  else if (action === 'signup') openAccountDialog('signup');
  else if (action === 'login') openAccountDialog('signin');
  else if (action === 'profile') openProfilesPage();
  else if (action === 'profiles') openProfilesPage();
  else if (action === 'members') openCommunityMembers();
  else if (action === 'puzzle') startPuzzle();
  else if (action === 'daily-puzzle') startDailyPuzzle();
  else if (action === 'puzzle-next') startPuzzle();
  else if (action === 'puzzle-hint') showPuzzleHint();
  else if (action === 'tutorial') openBeginnerTutorial();
  else if (action === 'academy') openChessAcademy();
  else if (action === 'practice') openPracticeSetup();
  else if (action === 'rules') openChessRules();
  else if (action === 'analysis') openPositionAnalysis();
  else if (action === 'suggest') document.querySelector('#suggest-move').click();
  else if (action === 'variants') {
    if (onlineMode) showMessage('Custom rules are locked during a match', 'Set custom rules when creating a lobby. Current online-room rules cannot be changed mid-game.');
    else {
      customRulesDialogContext = 'game';
      populateCustomRulesForm();
      customRulesDialog.showModal();
    }
  }
  else if (action === 'history') openGameHistory();
  else if (action === 'opening-notes') {
    updateGameInsights();
    document.querySelector('#opening-notes-dialog').showModal();
    } else if (action === 'settings') {
    renderSoundSettings();
    soundSettingsDialog.showModal();
  } else if (action === 'display-settings') {
    renderDisplaySettings();
    displaySettingsDialog.showModal();
  } else if (action === 'coach') {
    hiddenPanels.insights = false;
    applyHiddenPanels();
    savePreferences();
    document.querySelector('.game-insights').scrollIntoView({ behavior: 'smooth', block: 'center' });
    showMessage('Coach notes', 'Move insights appear beside your move history after you play. Try Suggest a Move for a local position hint.');
  } else if (action === 'announcements') {
    openAnnouncementsDialog();
  } else if (action === 'help') {
    showMessage('Openboard help', 'Choose a menu section to find bots, online games, puzzles, move analysis, variants, and player profiles.');
  } else if (action === 'coming-soon') {
    showMessage('Not available yet', 'This feature is not part of Openboard yet.');
  }
}

document.querySelector('#opening-notes-close').addEventListener('click', () => {
  document.querySelector('#opening-notes-dialog').close();
});
document.querySelector('#opening-notes-show-board').addEventListener('click', () => {
  document.querySelector('#opening-notes-dialog').close();
  hiddenPanels.insights = false;
  applyHiddenPanels();
  savePreferences();
  document.querySelector('.game-insights').scrollIntoView({ behavior: 'smooth', block: 'center' });
});

document.querySelector('#menu-toggle').addEventListener('click', () => {
  const sidebar = document.querySelector('#site-sidebar');
  if (sidebar.classList.contains('open')) {
    closeSidebar();
    return;
  }
  document.querySelector('#sidebar-submenu').hidden = true;
  sidebar.classList.add('open');
  sidebar.setAttribute('aria-hidden', 'false');
  sidebar.inert = false;
  document.querySelector('#sidebar-backdrop').hidden = false;
  const menuToggle = document.querySelector('#menu-toggle');
  menuToggle.setAttribute('aria-expanded', 'true');
  menuToggle.setAttribute('aria-label', 'Close navigation menu');
  menuToggle.textContent = '×';
  document.body.classList.add('sidebar-open');
  document.querySelector('#sidebar-close').focus();
});
document.querySelector('#sidebar-close').addEventListener('click', closeSidebar);
document.querySelector('#sidebar-backdrop').addEventListener('click', closeSidebar);
document.querySelector('#site-sidebar').addEventListener('click', (event) => {
  if (event.target.closest('[data-close-submenu]')) {
    document.querySelector('#sidebar-submenu').hidden = true;
    document.querySelectorAll('.sidebar-section').forEach((button) => {
      button.classList.remove('active');
      button.setAttribute('aria-expanded', 'false');
    });
    return;
  }
  const sectionButton = event.target.closest('[data-menu-section]');
  if (sectionButton) {
    const section = sectionButton.dataset.menuSection;
    const submenu = document.querySelector('#sidebar-submenu');
    const isCurrentSection = sectionButton.classList.contains('active');
    document.querySelectorAll('.sidebar-section').forEach((button) => {
      const active = button === sectionButton && !(isCurrentSection && !submenu.hidden);
      button.classList.toggle('active', active);
      button.setAttribute('aria-expanded', String(active));
    });
    if (isCurrentSection && !submenu.hidden) {
      submenu.hidden = true;
    } else {
      renderSidebarSubmenu(section);
    }
    return;
  }
  const actionButton = event.target.closest('[data-menu-action]');
  if (actionButton && !actionButton.disabled) runSidebarAction(actionButton.dataset.menuAction);
});
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  const notificationPanel = document.querySelector('#notification-dropdown');
  if (notificationPanel && !notificationPanel.hidden) closeNotificationPanel();
  closeSidebar();
  if (drawnArrows.length || boardArrowDrag) {
    drawnArrows = [];
    boardArrowDrag = null;
    renderBoardArrows();
  }
});

function isCustomVariantActive() {
  return hasMultipleKings()
    || customRules.boardSize !== 8 || customRules.noDraws || customRules.customPieces.length > 0
    || hasInfectionPiece()
    || customRules.projectiles?.enabled === true
    || Object.entries(customRules.pieceMovements).some(([piece, sides]) => ['w', 'b'].some((color) => {
      const movements = Array.isArray(sides) ? sides : sides?.[color] ?? [piece];
      return movements.length !== 1 || movements[0] !== piece;
    }));
}

function hasMultipleKings() {
  const kingCounts = { w: 0, b: 0 };
  game.board().flat().forEach((piece) => {
    if (piece?.type === 'k') kingCounts[piece.color] += 1;
  });
  return kingCounts.w > 1 || kingCounts.b > 1;
}

function configureOnlineControls(active, spectating = false) {
  const localOnlySelectors = [
    '.game-heading',
    '.match-settings',
    '#browse-bots',
    '#online-open',
    '#piece-studio-open',
    '#custom-rules-open',
    '.game-panel > .panel-header',
    '.board-controls > .action-row',
    '.game-panel > .puzzle-progress',
    '.game-panel > .opponent-card',
    '.game-insights',
    '#practice-coach',
    '#suggest-move',
  ];
  for (const selector of localOnlySelectors) {
    const element = document.querySelector(selector);
    if (element) element.hidden = active;
  }
  document.querySelector('#offer-draw').hidden = active && (spectating || customRules.noDraws);
  document.querySelector('#play-color').disabled = active;
  document.querySelector('#time-control').disabled = active;
  document.querySelector('#difficulty').disabled = active;
  document.querySelector('#new-game').disabled = active;
  document.querySelector('#offer-draw').disabled = customRules.noDraws || (active && spectating);
  document.querySelector('#resign').disabled = active && spectating;
  document.querySelector('#flip').disabled = active;
  document.querySelector('#undo').disabled = active;
  document.querySelector('#redo').disabled = active;
  document.querySelector('#custom-rules-open').disabled = active;
  document.querySelector('#position-editor-open').disabled = active;
  document.querySelector('#online-position-editor-open').disabled = active && (onlineReady || spectating);
  document.querySelector('#suggest-move').hidden = active && spectating;
  updateOnlineSuggestionAvailability();
  document.querySelector('#opponent-card').hidden = active;
  document.querySelector('#opponent-name').textContent = active
    ? spectating ? 'Spectating' : 'Waiting for opponent'
    : bots[difficultySelect.value].name;
  document.querySelector('#opponent-description').hidden = active;
  document.querySelector('#opponent-strength').hidden = active;
  document.querySelector('#opponent-strength').textContent = 'Unrated';
  document.querySelector('.opponent-row').dataset.playerId = '';
  document.querySelector('.opponent-row .avatar').textContent = active ? '?' : '✦';
  document.querySelector('.human-row').dataset.playerId = '';
  document.querySelector('.panel-header .live-indicator').lastChild.textContent = active ? ' ONLINE' : ' LOCAL';
}

function setOnlineCreatePending(pending) {
  onlineCreatePending = pending;
  const disabled = pending || (onlineMode && Boolean(onlineRoomCode));
  document.querySelector('#online-host').disabled = disabled;
  document.querySelector('#online-create-public').disabled = disabled;
}

function renderOnlineChat(channel) {
  const list = document.querySelector(`#online-${channel === 'players' ? 'player' : 'spectator'}-chat-messages`);
  const messages = onlineChatHistory[channel];
  list.replaceChildren();
  if (!messages.length) {
    const empty = document.createElement('li');
    empty.className = 'online-chat-empty';
    empty.textContent = 'No messages yet.';
    list.append(empty);
    return;
  }
  for (const message of messages) {
    const item = document.createElement('li');
    item.className = 'online-chat-message';
    const name = document.createElement('strong');
    name.append(createCountryPlayerName(message.name, message.countryCode));
    const text = document.createElement('span');
    text.textContent = message.text;
    item.append(name, text);
    list.append(item);
  }
  list.scrollTop = list.scrollHeight;
}

function setOnlineChatHistory(histories) {
  onlineChatHistory = {
    players: Array.isArray(histories?.players)
      ? histories.players.filter((message) => typeof message?.name === 'string' && typeof message?.text === 'string').slice(-100)
      : [],
    spectators: Array.isArray(histories?.spectators)
      ? histories.spectators.filter((message) => typeof message?.name === 'string' && typeof message?.text === 'string').slice(-100)
      : [],
  };
  renderOnlineChat('players');
  renderOnlineChat('spectators');
}

function configureOnlineChat(active, spectating = false) {
  document.querySelector('#online-chats').hidden = !active;
  document.querySelector('#online-player-chat-form').hidden = spectating;
  document.querySelector('#online-spectator-chat-form').hidden = !spectating;
  if (!active) setOnlineChatHistory(null);
  updateOnlineChatAvailability();
}

function updateOnlineChatAvailability() {
  const enabled = onlineMode && Boolean(onlineRoomCode)
    && onlineSocket?.readyState === WebSocket.OPEN;
  for (const selector of ['#online-player-chat-input', '#online-spectator-chat-input']) {
    document.querySelector(selector).disabled = !enabled;
  }
  for (const selector of ['#online-player-chat-send', '#online-spectator-chat-send']) {
    document.querySelector(selector).disabled = !enabled;
  }
}

function setOnlineGameState(active, spectating = false, preserveVariant = false) {
  if (active && !onlineMode) {
    if (activeBotSessionId) persistActiveBotSession();
    activeBotSessionId = null;
  }
  if (active && !onlinePreviousRules) onlinePreviousRules = JSON.parse(JSON.stringify(customRules));
  if (active && onlinePreviousClock === null) {
    onlinePreviousClock = timeControlSelect.value;
    onlinePreviousColor = playerColor;
  }
  onlineMode = active;
  if (!active) activeInitialFen = '';
  onlineSpectating = active && spectating;
  gamePage.classList.toggle('is-online-game', onlineMode);
  gamePage.classList.toggle('is-spectating', onlineSpectating);
  document.querySelector('.game-panel').setAttribute(
    'aria-label',
    onlineSpectating ? 'Spectated game moves and chat' : 'Game controls and move history',
  );
  document.querySelector('#online-game-actions').hidden = !active;
  updateSpectatorCount(0);
  setOnlineCreatePending(onlineCreatePending);
  if (active) suggestedMove = null;
  configureOnlineChat(active, onlineSpectating);
  premoveQueue = [];
  premoveShot = null;
  selectedSquare = null;
  legalTargets = [];
  onlineReady = false;
  onlineIdentityVerified = false;
  onlinePendingRequest = null;
  if (active) {
    timeControlSelect.value = '0';
    configureOnlineControls(true, onlineSpectating);
  } else {
    if (onlinePreviousRules) {
      if (!preserveVariant) customRules = onlinePreviousRules;
      onlinePreviousRules = null;
      populateCustomRulesForm();
      updateCustomRulesSummary();
    }
    if (onlinePreviousClock !== null) timeControlSelect.value = onlinePreviousClock;
    if (onlinePreviousColor !== null) {
      playerColor = onlinePreviousColor;
      playColorSelect.value = playerColor;
      flipped = playerColor === 'b';
    }
    onlinePreviousClock = null;
    onlinePreviousColor = null;
    configureOnlineControls(false);
    difficultySelect.dispatchEvent(new Event('change'));
  }
  updateGameState();
  renderBoard();
  return true;
}

function applyOnlineMove(message) {
  if (reviewPly !== null) clearMoveReview();
  if (!onlineReady || (!onlineSpectating && message.color === playerColor)) return;
  if (message.color !== game.turn()) {
    updateOnlineStatus('The server sent a move out of turn. Rejoin this room to resynchronize.');
    return;
  }
  const quality = analyzeMoveQuality({ from: message.from, to: message.to, promotion: message.promotion ?? 'q' });
  const customPromotionId = typeof message.customPromotionId === 'string' ? message.customPromotionId : null;
  let appliedMove;
  try {
    appliedMove = makeGameMove({
      from: message.from,
      to: message.to,
      promotion: message.promotion ?? 'q',
      ...(customPromotionId ? { customPromotionId } : {}),
    });
  } catch (error) {
    console.error('Could not apply your opponent’s move:', error);
    updateOnlineStatus('The received move did not match this board. Disconnect and create a new room.');
    return;
  }
  if (onlineDrawOfferDialog.open) onlineDrawOfferDialog.close();
  if (message.fen && game.fen() !== message.fen) {
    if (hasInfectionPiece() || hasCrushPiece() || customRules.projectiles?.enabled) {
      if (!game.load(message.fen)) {
        updateOnlineStatus('The server position could not be loaded. Disconnect and rejoin this room.');
        return;
      }
      restoreStudioMovements();
    } else {
      console.error('Online board state did not match the server position.');
      updateOnlineStatus('Board state mismatch. Disconnect and create a new room.');
      return;
    }
  }
  infectedSquares = new Set(Array.isArray(message.infected) ? message.infected : []);
  recordMoveInsight(appliedMove, quality);
  registerClockMove();
  playMoveSound(appliedMove, 'opponent');
  selectedSquare = null;
  legalTargets = [];
  updateGameState();
  renderBoard();
  updateOnlineStatus(onlineSpectating
    ? `${message.san} played by ${message.color === 'w' ? 'White' : 'Black'}.`
    : `${message.san} played by your opponent.`);
  if (!onlineSpectating) playPendingPremove();
}

function applyOnlineShot(message) {
  if (reviewPly !== null) clearMoveReview();
  if (!onlineReady) return;
  if (!onlineSpectating && message.color === playerColor) return;
  if (customRules.projectiles?.enabled !== true) return;
  if (message.color !== game.turn() || !/^[a-z]+\d+$/.test(message.from || '')
    || !/^[a-z]+\d+$/.test(message.to || '')) {
    updateOnlineStatus('A projectile update did not match this board. Disconnect and rejoin the room.');
    return;
  }
  const victim = game.get(message.to);
  if (!victim || victim.color === message.color) return;
  const shooter = game.get(message.from);
  game.remove(message.to);
  if (typeof game.setCustomMovement === 'function') game.setCustomMovement(message.to, null);
  customMovementBySquare.delete(message.to);
  customPieceBySquare.delete(message.to);
  game.passTurn();
  recordProjectileShot(message.from, message.to, victim.type, shooter);
  if (message.fen && game.fen() !== message.fen) {
    if (!game.load(message.fen)) {
      updateOnlineStatus('The projectile update could not be loaded. Disconnect and rejoin the room.');
      return;
    }
    restoreStudioMovements();
  }
  infectedSquares = new Set(Array.isArray(message.infected) ? message.infected : []);
  selectedSquare = null;
  legalTargets = [];
  fireMode = false;
  playSound('capture');
  updateGameState();
  gameMessage.textContent = `Your opponent fired a projectile at ${message.to}.`;
  renderBoard();
}

function normalizeOnlineVariant(value) {
  if (!value || typeof value !== 'object' || ![8, 18].includes(Number(value.boardSize))
    || typeof value.noDraws !== 'boolean'
    || !value.pieceMovements || typeof value.pieceMovements !== 'object'
    || !Array.isArray(value.customPieces) || value.customPieces.length > 64) return null;
  const boardSize = Number(value.boardSize);
  const chaosRoster = boardSize === 18 && value.customPieces.length > 0
    && value.customPieces.every((piece) => typeof piece?.id === 'string' && piece.id.startsWith('chaos-'));
  if (boardSize === 18 && !chaosRoster) return null;
  const pieceMovements = {};
  const allowedTypes = ['p', 'n', 'b', 'r', 'q'];
  for (const type of allowedTypes) {
    const sides = value.pieceMovements[type];
    if (!sides || typeof sides !== 'object') return null;
    pieceMovements[type] = {};
    for (const color of ['w', 'b']) {
      const movements = sides[color];
      if (!Array.isArray(movements) || movements.length < 1 || movements.length > allowedTypes.length
        || movements.some((movement) => !allowedTypes.includes(movement))
        || new Set(movements).size !== movements.length) return null;
      pieceMovements[type][color] = [...movements];
    }
  }
  const customPieces = [];
  const ids = new Set();
  const replacementKeys = new Set();
  for (const piece of value.customPieces) {
    if (!piece || typeof piece.id !== 'string' || !piece.id || piece.id.length > 80 || ids.has(piece.id)
      || typeof piece.name !== 'string' || !piece.name || piece.name.length > 18
      || typeof piece.symbol !== 'string' || [...piece.symbol].length < 1 || [...piece.symbol].length > 4
      || !allowedTypes.includes(piece.replaces) || !['both', 'w', 'b'].includes(piece.color)) return null;
    if (piece.directOnly !== undefined && typeof piece.directOnly !== 'boolean') return null;
    ids.add(piece.id);
    if (!piece.directOnly && !chaosRoster) {
      for (const color of piece.color === 'both' ? ['w', 'b'] : [piece.color]) {
        const key = `${piece.replaces}:${color}`;
        if (replacementKeys.has(key)) return null;
        replacementKeys.add(key);
      }
    }
    if (piece.studio !== undefined) {
      const studio = studioMovementPatterns(piece.studio);
      if (!studio) return null;
      customPieces.push({
        id: piece.id,
        name: piece.name,
        symbol: piece.symbol,
        replaces: piece.replaces,
        color: piece.color,
        movements: [piece.replaces],
        ...(piece.directOnly ? { directOnly: true } : {}),
        ...(isPieceImageValue(piece.image) ? { image: piece.image } : {}),
        ...(isPieceImages(piece.images) ? { images: piece.images } : {}),
        studio,
      });
      continue;
    }
    if (piece.directOnly) return null;
    if (!Array.isArray(piece.movements) || piece.movements.length < 1 || piece.movements.length > allowedTypes.length
      || piece.movements.some((movement) => !allowedTypes.includes(movement))
      || new Set(piece.movements).size !== piece.movements.length) return null;
    customPieces.push({
      id: piece.id,
      name: piece.name,
      symbol: piece.symbol,
      replaces: piece.replaces,
      color: piece.color,
      movements: [...piece.movements],
    });
  }
  return {
    boardSize,
    noDraws: value.noDraws,
    ...(value.projectiles?.enabled === true ? { projectiles: { enabled: true } } : {}),
    pieceMovements,
    customPieces,
  };
}

function applyOnlineVariant(value) {
  const variant = normalizeOnlineVariant(value);
  if (!variant) throw new Error('This room has custom rules the current app cannot load. Update the app and rejoin.');
  customRules = variant;
  populateCustomRulesForm();
  updateCustomRulesSummary();
  if (onlineMode) configureOnlineControls(true, onlineSpectating);
}

function restoreOnlinePosition(message) {
  try {
    applyOnlineVariant(message.variant);
    activeInitialFen = typeof message.initialFen === 'string' ? message.initialFen : standardStartingFen;
    activeInitialPieceIds = message.initialPieceIds && typeof message.initialPieceIds === 'object'
      ? structuredClone(message.initialPieceIds)
      : {};
    lobbyStartingFen = activeInitialFen;
    lobbyStartingPieceIds = structuredClone(activeInitialPieceIds);
    startNewGame();
    const savedActions = Array.isArray(message.actions) && message.actions.length
      ? message.actions
      : (Array.isArray(message.moves) && message.moves.length
        ? message.moves.map((move) => ({ type: 'move', ...move }))
        : null);
    if (savedActions) {
      for (const action of savedActions) {
        replayGameAction(action.type === 'shot' ? { ...action, shot: true } : action);
      }
    } else if (typeof message.pgn === 'string' && message.pgn.trim() && !isCustomVariantActive()) {
      if (!game.load_pgn(message.pgn)) throw new Error('The saved online game could not be loaded.');
    } else if (typeof message.fen === 'string' && !game.load(message.fen)) {
      throw new Error('The saved online position could not be loaded.');
    }
    if (!savedActions) configureStartingPosition();
    if (message.fen && game.fen() !== message.fen) {
      if (!(customRules.projectiles?.enabled || hasInfectionPiece() || hasCrushPiece())
        || !game.load(message.fen)) {
        throw new Error('The restored game does not match the room server position.');
      }
      restoreStudioMovements();
    }
    updateGameState();
    renderBoard();
    return true;
  } catch (error) {
    console.error('Could not restore the online game position:', error);
    onlineReady = false;
    updateOnlineStatus('Could not restore this room position. Start a new room.');
    renderBoard();
    return false;
  }
}

function handleOnlineMessage(socket, message) {
  if (socket !== onlineSocket || !message || typeof message.type !== 'string') return;
  if (message.type === 'error') {
    if (onlineCreatePending) setOnlineCreatePending(false);
    if (resignationPending) resignationPending = false;
    if (rematchRequestPending) {
      rematchRequestPending = false;
      if (rematchRequestTimeout !== null) {
        window.clearTimeout(rematchRequestTimeout);
        rematchRequestTimeout = null;
      }
      document.querySelector('#game-over-rematch').disabled = false;
      document.querySelector('#game-over-rematch').textContent = 'Rematch';
      setGameOverStatus(message.message || 'The rematch request could not be sent.');
    }
    if (pendingRematchRequestId && gameOverDialog.open) {
      document.querySelector('#game-over-rematch').disabled = false;
      setGameOverStatus(message.message || 'The rematch action could not be completed.');
    }
    if (pendingRematchRequestId && rematchOfferDialog.open) {
      document.querySelector('#rematch-accept').disabled = false;
      document.querySelector('#rematch-decline').disabled = false;
      setGameOverStatus(message.message || 'The rematch request could not be completed.');
    }
    if (pendingRematchRequestId && !gameOverDialog.open && !rematchOfferDialog.open) {
      setGameOverStatus(message.message || 'The rematch action could not be completed.');
    }
    if (onlineMode) gameMessage.textContent = message.message || 'The room server rejected that action.';
    if (positionEditorDialog.open) {
      document.querySelector('#position-editor-status').textContent = message.message || 'The lobby position update was rejected.';
    }
    if (!onlineIdentityVerified) {
      onlinePendingRequest = null;
      updateOnlineStatus(message.message || 'Sign in to your Openboard account before using online play.');
      onlineSocket = null;
      socket.close();
      return;
    }
    if (/sign-in expired/i.test(message.message || '')) clearAuthSession();
    updateOnlineStatus(message.message || 'The room server rejected that action.');
    return;
  }
  if (message.type === 'authenticated') {
    onlineIdentityVerified = true;
    onlinePlayerName = message.username;
    onlinePlayerCountryCode = message.countryCode || null;
    authUsername = message.username;
    document.querySelector('#online-account-state').replaceChildren(
      document.createTextNode('Signed in as '),
      createCountryPlayerName(onlinePlayerName, message.countryCode),
    );
    document.querySelector('#online-auth-status').textContent = 'Account ready for online play.';
    if (onlinePendingRequest) {
      socket.send(JSON.stringify(onlinePendingRequest));
      onlinePendingRequest = null;
    }
    return;
  }
  if (message.type === 'public-rooms') {
    publicRooms = Array.isArray(message.rooms)
      ? message.rooms.filter((room) => typeof room?.code === 'string' && typeof room?.name === 'string')
        .map((room) => ({ ...room, locked: Boolean(room.locked), inProgress: Boolean(room.inProgress) }))
      : [];
    renderPublicRooms();
    const count = publicRooms.filter((room) => room.code !== onlineRoomCode).length;
    updateOnlineStatus(`Found ${count} other open ${count === 1 ? 'game' : 'games'}.`);
    return;
  }
  if (message.type === 'room-created') {
    setOnlineCreatePending(false);
    try {
      applyOnlineVariant(message.variant);
    } catch (error) {
      console.error('Could not apply the new room rules:', error);
      updateOnlineStatus(error.message);
      socket.send(JSON.stringify({ type: 'leave-room' }));
      return;
    }
    onlineRoomCode = message.code;
    activeInitialFen = typeof message.initialFen === 'string' ? message.initialFen : standardStartingFen;
    activeInitialPieceIds = message.initialPieceIds && typeof message.initialPieceIds === 'object'
      ? structuredClone(message.initialPieceIds)
      : {};
    lobbyStartingFen = activeInitialFen;
    lobbyStartingPieceIds = structuredClone(activeInitialPieceIds);
    currentOnlineGameId = message.gameId || null;
    if (message.playerProfiles?.w?.id) {
      document.querySelector('.human-row').dataset.playerId = message.playerProfiles.w.id;
    }
    saveOnlineRoomCode(onlineRoomCode);
    playerColor = message.color;
    onlineGameContext = {
      players: { w: onlinePlayerName, b: '' },
      profiles: message.playerProfiles || {},
      countries: { w: onlinePlayerCountryCode || null, b: null },
    };
    playColorSelect.value = playerColor;
    flipped = false;
    document.querySelector('#online-invite-code').textContent = onlineRoomCode;
    document.querySelector('#online-invite').hidden = false;
    setOnlineChatHistory({ players: message.playerChat, spectators: message.spectatorChat });
    updateOnlineChatAvailability();
    if (message.isPublic) {
      publicRooms = [{
        code: onlineRoomCode,
        name: message.lobbyName,
        variantLabel: message.variant?.boardSize === 18 ? 'Chess Wars · 18×18' : 'Standard chess',
        host: onlinePlayerName,
        ...(onlinePlayerCountryCode ? { hostCountryCode: onlinePlayerCountryCode } : {}),
        locked: Boolean(message.locked),
        inProgress: false,
        isYourGame: true,
        canJoin: false,
        canWatch: false,
        spectators: 0,
      }, ...publicRooms.filter((room) => room.code !== onlineRoomCode)];
    }
    startNewGame();
    updateOnlineStatus(message.isPublic
      ? 'Public lobby created. It is listed for signed-in players.'
      : 'Private lobby created. Share the invite code with your friend.');
    renderPublicRooms();
    renderBoard();
    persistCurrentOnlineGame({ keepExistingConfig: true });
    void sendProfileChallengeInvite(onlineRoomCode);
    onlineDialog.close();
    return;
  }
  if (message.type === 'room-position-updated') {
    activeInitialFen = message.initialFen;
    lobbyStartingFen = message.initialFen;
    activeInitialPieceIds = message.initialPieceIds && typeof message.initialPieceIds === 'object'
      ? structuredClone(message.initialPieceIds)
      : {};
    lobbyStartingPieceIds = structuredClone(activeInitialPieceIds);
    startNewGame();
    persistCurrentOnlineGame({ keepExistingConfig: true });
    positionEditorDialog.close();
    updateOnlineStatus('Lobby starting position updated. The next player will receive this exact board.');
    return;
  }
  if (message.type === 'left-room') {
    finishDisconnectOnlineGame(socket);
    return;
  }
  if (message.type === 'game-start') {
    onlineRoomCode = message.code;
    currentOnlineGameId = message.gameId || null;
    if (message.rematch) {
      if (gameOverDialog.open) gameOverDialog.close();
      if (rematchOfferDialog.open) rematchOfferDialog.close();
      pendingRematchRequestId = null;
      rematchRequestPending = false;
      incomingRematchOffer = false;
      document.querySelector('#game-over-dock').hidden = true;
      updateOnlineStatus('Rematch accepted. Starting a new game with colors switched.');
    }
    updateSpectatorCount(message.spectators);
    saveOnlineRoomCode(onlineRoomCode);
    if (onlineOpponentLeftDialog.open) onlineOpponentLeftDialog.close();
    document.querySelector('#online-wait-reconnect').hidden = false;
    onlineReady = true;
    playerColor = message.color === 'w' ? 'w' : 'b';
    if (onlineSpectating) {
      setOnlineChatHistory({ players: message.playerChat, spectators: message.spectatorChat });
      restoreOnlinePosition(message);
      renderSpectatorPlayers(message.players, message.playerCountries, message.playerProfiles);
      if (message.gameOver) finishOnlineGameFromServer(message);
      updateOnlineStatus(`Spectating ${message.players?.w || 'White'} vs ${message.players?.b || 'Black'}.`);
      renderBoard();
      onlineDialog.close();
      return;
    }
    const otherColor = playerColor === 'w' ? 'b' : 'w';
    setOnlineChatHistory({ players: message.playerChat, spectators: message.spectatorChat });
    updateOnlineChatAvailability();
    playColorSelect.value = playerColor;
    flipped = playerColor === 'b';
    if (!restoreOnlinePosition(message)) return;
    const localProfile = message.playerProfiles?.[playerColor];
    if (localProfile?.id) document.querySelector('.human-row').dataset.playerId = localProfile.id;
    const opponentProfile = message.playerProfiles?.[otherColor] || (
      typeof message.players?.[otherColor] === 'string'
        ? {
          username: message.players[otherColor],
          countryCode: message.playerCountries?.[otherColor],
          onlineElo: null,
        }
        : null
    );
    renderOnlineOpponentProfile(opponentProfile, otherColor);
    onlineGameContext = {
      players: message.players || {},
      profiles: message.playerProfiles || {},
      countries: message.playerCountries || {},
    };
    persistCurrentOnlineGame({ keepExistingConfig: true });
    if (message.gameOver) finishOnlineGameFromServer(message);
    updateOnlineStatus(`Connected to room ${onlineRoomCode}. You are ${playerColor === 'w' ? 'White' : 'Black'}.`);
    renderBoard();
    void acknowledgeJoinedGameChallenge();
    onlineDialog.close();
    return;
  }
  if (message.type === 'spectator-start') {
    onlineRoomCode = message.code;
    updateSpectatorCount(message.spectators);
    onlineReady = true;
    playerColor = 'w';
    playColorSelect.value = playerColor;
    flipped = false;
    setOnlineChatHistory({ players: message.playerChat, spectators: message.spectatorChat });
    updateOnlineChatAvailability();
    if (!restoreOnlinePosition(message)) return;
    renderSpectatorPlayers(message.players, message.playerCountries, message.playerProfiles);
    if (message.gameOver) finishOnlineGameFromServer(message);
    const watching = `${message.spectators || 1} ${message.spectators === 1 ? 'spectator' : 'spectators'}`;
    updateOnlineStatus(message.waiting
      ? `Watching room ${onlineRoomCode}. Waiting for the game to start · ${watching}.`
      : `Spectating ${message.players?.w || 'White'} vs ${message.players?.b || 'Black'} · ${watching}.`);
    renderBoard();
    onlineDialog.close();
    return;
  }
  if (message.type === 'spectator-count') {
    const watching = `${message.count} ${message.count === 1 ? 'spectator' : 'spectators'}`;
    updateSpectatorCount(message.count);
    updateOnlineStatus(onlineSpectating
      ? `Spectating · ${watching}.`
      : `Online game · ${watching}.`);
    return;
  }
  if (message.type === 'rating-updated') {
    if (onlineMode && !onlineSpectating && message.playerProfiles) {
      const opponentColor = playerColor === 'w' ? 'b' : 'w';
      renderOnlineOpponentProfile(message.playerProfiles[opponentColor], opponentColor);
    }
    updateOnlineStatus('Game result saved. Your online Elo estimate and profile record are updated.');
    if (!playerProfilePage.hidden) loadPlayerProfile(
      new URLSearchParams(location.search).get('username') || '',
    );
    return;
  }
  if (message.type === 'rating-update-failed') {
    updateOnlineStatus('The game ended, but the online rating could not be saved. Check that the server rating schema is installed.');
    return;
  }
  if (message.type === 'rating-not-counted') {
    updateOnlineStatus('Game ended before the first move, so it was not rated.');
    return;
  }
  if (message.type === 'game-ended') {
    if (message.gameId !== currentOnlineGameId) return;
    finishOnlineGameFromServer(message);
    return;
  }
  if (message.type === 'rematch-waiting') {
    pendingRematchRequestId = message.requestId;
    rematchRequestPending = false;
    incomingRematchOffer = false;
    if (rematchRequestTimeout !== null) {
      window.clearTimeout(rematchRequestTimeout);
      rematchRequestTimeout = null;
    }
    document.querySelector('#game-over-rematch').disabled = false;
    document.querySelector('#game-over-rematch').textContent = 'Cancel Request';
    setGameOverStatus('Rematch requested. Waiting for your opponent...');
    return;
  }
  if (message.type === 'rematch-offered') {
    document.querySelector('#rematch-accept').disabled = false;
    document.querySelector('#rematch-decline').disabled = false;
    pendingRematchRequestId = message.requestId;
    incomingRematchOffer = true;
    document.querySelector('#game-over-rematch').textContent = 'Respond to Rematch';
    document.querySelector('#rematch-offer-bubble').hidden = false;
    document.querySelector('#rematch-offer-message').textContent =
      `${message.name || 'Your opponent'} wants a rematch. Accept to start a new game with colors switched.`;
    if (gameOverDialog.open) {
      document.querySelector('#rematch-offer-bubble').hidden = true;
      if (!rematchOfferDialog.open) rematchOfferDialog.showModal();
    }
    setGameOverStatus('Your opponent requested a rematch.');
    return;
  }
  if (message.type === 'rematch-request-cancelled') {
    pendingRematchRequestId = null;
    rematchRequestPending = false;
    incomingRematchOffer = false;
    if (rematchRequestTimeout !== null) {
      window.clearTimeout(rematchRequestTimeout);
      rematchRequestTimeout = null;
    }
    setRematchOfferBubble(false);
    const rematchButton = document.querySelector('#game-over-rematch');
    rematchButton.disabled = false;
    rematchButton.textContent = 'Rematch';
    setGameOverStatus('Rematch request cancelled.');
    refreshRematchNotifications();
    return;
  }
  if (message.type === 'rematch-declined') {
    pendingRematchRequestId = null;
    rematchRequestPending = false;
    incomingRematchOffer = false;
    if (rematchRequestTimeout !== null) {
      window.clearTimeout(rematchRequestTimeout);
      rematchRequestTimeout = null;
    }
    setRematchOfferBubble(false);
    document.querySelector('#game-over-rematch').textContent = 'Rematch';
    setGameOverStatus('Your opponent declined the rematch.');
    refreshRematchNotifications();
    return;
  }
  if (message.type === 'rematch-declined-confirmed') {
    pendingRematchRequestId = null;
    rematchRequestPending = false;
    incomingRematchOffer = false;
    setRematchOfferBubble(false);
    document.querySelector('#rematch-accept').disabled = false;
    document.querySelector('#rematch-decline').disabled = false;
    document.querySelector('#game-over-rematch').textContent = 'Rematch';
    if (rematchOfferDialog.open) rematchOfferDialog.close();
    setGameOverStatus('You declined the rematch.');
    refreshRematchNotifications();
    return;
  }
  if (message.type === 'rematch-expired') {
    pendingRematchRequestId = null;
    rematchRequestPending = false;
    incomingRematchOffer = false;
    if (rematchRequestTimeout !== null) {
      window.clearTimeout(rematchRequestTimeout);
      rematchRequestTimeout = null;
    }
    setRematchOfferBubble(false);
    document.querySelector('#game-over-rematch').disabled = false;
    document.querySelector('#game-over-rematch').textContent = 'Rematch';
    document.querySelector('#rematch-accept').disabled = false;
    document.querySelector('#rematch-decline').disabled = false;
    document.querySelector('#game-over-rematch').textContent = 'Rematch';
    if (rematchOfferDialog.open) rematchOfferDialog.close();
    setGameOverStatus('The rematch request expired without a response.');
    refreshRematchNotifications();
    return;
  }
  if (message.type === 'rematch-cancelled' || message.type === 'rematch-opponent-left'
    || message.type === 'rematch-opponent-disconnected' || message.type === 'opponent-returned-to-menu'
    || message.type === 'opponent-disconnected') {
    pendingRematchRequestId = null;
    rematchRequestPending = false;
    incomingRematchOffer = false;
    if (rematchRequestTimeout !== null) {
      window.clearTimeout(rematchRequestTimeout);
      rematchRequestTimeout = null;
    }
    setRematchOfferBubble(false);
    document.querySelector('#game-over-rematch').textContent = 'Rematch';
    if (rematchOfferDialog.open) rematchOfferDialog.close();
    setGameOverStatus(message.message || (message.type === 'opponent-returned-to-menu'
      ? 'Your opponent returned to the menu.'
      : 'Your opponent disconnected.'));
    refreshRematchNotifications();
    return;
  }
  if (message.type === 'rematch-accepted') {
    pendingRematchRequestId = null;
    rematchRequestPending = false;
    incomingRematchOffer = false;
    if (rematchRequestTimeout !== null) {
      window.clearTimeout(rematchRequestTimeout);
      rematchRequestTimeout = null;
    }
    setRematchOfferBubble(false);
    if (rematchOfferDialog.open) rematchOfferDialog.close();
    setGameOverStatus('Your opponent accepted. Starting the rematch...');
    refreshRematchNotifications();
    return;
  }
  if (message.type === 'draw-offer-sent') {
    updateOnlineStatus('Draw offer sent. Waiting for your opponent.');
    return;
  }
  if (message.type === 'draw-offered') {
    if (onlineSpectating || customRules.noDraws) return;
    document.querySelector('#online-draw-offer-message').textContent =
      `${message.name || 'Your opponent'} offers a draw.`;
    if (!onlineDrawOfferDialog.open) onlineDrawOfferDialog.showModal();
    return;
  }
  if (message.type === 'draw-offer-declined') {
    if (onlineDrawOfferDialog.open) onlineDrawOfferDialog.close();
    updateOnlineStatus(message.reason === 'move'
      ? 'Your opponent declined the draw offer by continuing play.'
      : 'Your opponent declined the draw offer.');
    return;
  }
  if (message.type === 'draw-agreed') {
    if (onlineDrawOfferDialog.open) onlineDrawOfferDialog.close();
    if (onlineMode && !onlineSpectating) persistCurrentOnlineGame({ status: 'completed', result: '1/2-1/2', termination: 'draw', keepExistingConfig: true });
    markGameResult('draw', 0.5, 'draw');
    gameMessage.textContent = 'Draw by agreement.';
    updateOnlineStatus('Draw agreed. The game is over.');
    renderBoard();
    return;
  }
  if (message.type === 'chat-message') {
    if (message.channel !== 'players' && message.channel !== 'spectators') return;
    onlineChatHistory[message.channel].push(message);
    onlineChatHistory[message.channel] = onlineChatHistory[message.channel].slice(-100);
    renderOnlineChat(message.channel);
    return;
  }
  if (message.type === 'move') {
    applyOnlineMove(message);
    if (onlineMode && !onlineSpectating) {
      const record = persistCurrentOnlineGame({ lastMove: message.san || `${message.from}-${message.to}`, keepExistingConfig: true });
      if (message.color !== playerColor && game.turn() === playerColor && record) {
        showToast(`Your turn against @${record.opponent}.`, { actionLabel: 'View', action: () => openMyGamesPage('active') });
      }
    }
    return;
  }
  if (message.type === 'shot') {
    applyOnlineShot(message);
    if (onlineMode && !onlineSpectating) {
      const record = persistCurrentOnlineGame({ lastMove: `${message.from} → ${message.to}`, keepExistingConfig: true });
      if (message.color !== playerColor && game.turn() === playerColor && record) {
        showToast(`Your turn against @${record.opponent}.`, { actionLabel: 'View', action: () => openMyGamesPage('active') });
      }
    }
    return;
  }
  if (message.type === 'opponent-left') {
    const departureMessage = onlineSpectating
      ? 'A player disconnected. They can reconnect, or another player can take their seat and start a new game.'
      : 'Your opponent disconnected. They can reconnect, or another player can take their seat and start a new game.';
    document.querySelector('#online-opponent-left-message').textContent =
      `${departureMessage} A replacement starts from the initial board. Choose Keep waiting to stay in the room.`;
    if (!onlineOpponentLeftDialog.open) onlineOpponentLeftDialog.showModal();
    if (onlineSpectating) {
      updateOnlineStatus(departureMessage);
      gameMessage.textContent = 'A player disconnected.';
      renderBoard();
      return;
    }
    onlineReady = false;
    updateOnlineSuggestionAvailability();
    premoveQueue = [];
    premoveShot = null;
    updateOnlineStatus(departureMessage);
    gameMessage.textContent = 'Your opponent disconnected.';
    renderBoard();
    return;
  }
  if (message.type === 'resigned') {
    if (onlineSpectating) {
      gameResult = true;
      gameMessage.textContent = `${message.color === 'w' ? 'White' : 'Black'} resigned.`;
      updateOnlineStatus(`${message.color === 'w' ? 'White' : 'Black'} resigned.`);
      renderBoard();
      return;
    }
    premoveQueue = [];
    premoveShot = null;
    const youResigned = message.color === playerColor;
    if (onlineMode && !onlineSpectating) persistCurrentOnlineGame({
      status: 'completed',
      result: youResigned ? (playerColor === 'w' ? '0-1' : '1-0') : (playerColor === 'w' ? '1-0' : '0-1'),
      termination: 'resignation', keepExistingConfig: true,
    });
    markGameResult(youResigned ? 'defeat' : 'victory', youResigned ? 0 : 1, 'resignation');
    gameMessage.textContent = youResigned
      ? 'You resigned. Your opponent wins.'
      : 'Your opponent resigned. You win!';
    updateOnlineStatus(gameMessage.textContent);
    renderBoard();
    return;
  }
  if (message.type === 'room-ended') {
    onlineReady = false;
    updateOnlineSuggestionAvailability();
    updateOnlineChatAvailability();
    updateOnlineStatus('The game ended because both players disconnected.');
    gameMessage.textContent = 'The game is no longer active.';
    document.querySelector('#online-opponent-left-message').textContent =
      'The room expired and can no longer be rejoined. Return to the main screen.';
    document.querySelector('#online-wait-reconnect').hidden = true;
    if (!onlineOpponentLeftDialog.open) onlineOpponentLeftDialog.showModal();
    renderBoard();
  }
}

async function connectToOnlineRoom(action, roomCode = null, roomPassword = '', resumeGameId = null) {
  const isCreateAction = action === 'create' || action === 'create-public';
  if (onlineCreatePending) {
    updateOnlineStatus('Lobby creation is already in progress. Please wait for it to finish.');
    return;
  }
  if (isCreateAction && onlineMode && onlineRoomCode) {
    updateOnlineStatus(`You already have room ${onlineRoomCode} open. Disconnect from it before creating another lobby.`);
    return;
  }
  const chessWarsLobby = isChessWarsRules(customRules) && customRules.boardSize === chaosArmySize;
  if (isCreateAction && ((customRules.boardSize !== 8 && !chessWarsLobby) || (isChessWarsRules(customRules) && !chessWarsLobby))) {
    updateOnlineStatus('Online rooms support Normal Chess (8×8) and Chess Wars Conquest (18×18). Choose one of those chess types before creating a lobby.');
    return;
  }
  if (action === 'browse' && onlineSocket?.readyState === WebSocket.OPEN) {
    requestPublicRooms();
    return;
  }
  if (isCreateAction) setOnlineCreatePending(true);
  if (onlineSocket) {
    onlineSocket.close();
    onlineSocket = null;
  }
  let endpoint;
  try {
    const session = await getValidAuthSession();
    if (!session?.access_token) {
      if (isCreateAction) setOnlineCreatePending(false);
      updateOnlineStatus('Create an account and sign in before using online play.');
      document.querySelector('#online-email').focus();
      return;
    }
    if (!onlineServerUrl) throw new Error('The owner has not connected the online server yet.');
    endpoint = new URL(onlineServerUrl);
    if (!['ws:', 'wss:'].includes(endpoint.protocol)) throw new Error('Use a ws:// or wss:// server URL.');
    if (!endpoint.pathname || endpoint.pathname === '/') endpoint.pathname = '/ws';
  } catch (error) {
    if (isCreateAction) setOnlineCreatePending(false);
    updateOnlineStatus(error.message || 'Enter a valid online room server URL.');
    return;
  }
  let pendingRequest;
  if (isCreateAction) {
    const lobbyName = document.querySelector('#online-lobby-name').value.trim();
    if (!lobbyName) {
      setOnlineCreatePending(false);
      updateOnlineStatus('Enter a lobby name before creating it.');
      document.querySelector('#online-lobby-name').focus();
      return;
    }
    if (document.querySelector('#online-password-enabled').checked
      && !document.querySelector('#online-lobby-password').value) {
      setOnlineCreatePending(false);
      updateOnlineStatus('Enter a lobby password or turn off password protection.');
      document.querySelector('#online-lobby-password').focus();
      return;
    }
    const lobbySetup = onlineLobbyStartingSetup();
    pendingRequest = {
      type: action === 'create-public' ? 'create-public-room' : 'create-room',
      lobbyName,
      variant: customRules,
      initialFen: lobbySetup.fen,
      initialPieceIds: lobbySetup.pieceIds,
      metadata: buildChallengeMetadata(),
      password: document.querySelector('#online-password-enabled').checked
        ? document.querySelector('#online-lobby-password').value
        : '',
    };
  } else if (action === 'join' || action === 'join-public' || action === 'watch') {
    pendingRequest = {
      type: action === 'join-public' ? 'join-public-room' : action === 'watch' ? 'spectate-room' : 'join-room',
      code: roomCode ?? document.querySelector('#online-room-code').value.trim(),
      ...(resumeGameId && /^[0-9a-f-]{36}$/i.test(resumeGameId) ? { gameId: resumeGameId } : {}),
      password: roomPassword || (
        document.querySelector('#online-password-enabled').checked
          ? document.querySelector('#online-lobby-password').value
          : ''
      ),
    };
  } else {
    pendingRequest = { type: 'list-public-rooms' };
  }
  if (action !== 'browse' && !setOnlineGameState(true, action === 'watch')) {
    if (isCreateAction) setOnlineCreatePending(false);
    return;
  }
  onlinePendingRequest = pendingRequest;
  updateOnlineStatus(action === 'browse' ? 'Connecting to the room server…' : 'Connecting to room server…');
  const socket = new WebSocket(endpoint);
  onlineSocket = socket;
  onlineIdentityVerified = false;
  let connectionFailed = false;
  socket.addEventListener('open', () => {
    if (socket !== onlineSocket) return;
    socket.send(JSON.stringify({ type: 'authenticate', accessToken: authSession.access_token }));
  });
  socket.addEventListener('message', (event) => {
    try {
      handleOnlineMessage(socket, JSON.parse(event.data));
    } catch (error) {
      console.error('Could not process online room message:', error);
      updateOnlineStatus('The room server sent an unreadable response.');
    }
  });
  socket.addEventListener('error', () => {
    connectionFailed = true;
    if (isCreateAction) setOnlineCreatePending(false);
    updateOnlineStatus('Could not reach the online room server. It may be waking from its free hosting sleep period; try again in a minute.');
  });
  socket.addEventListener('close', () => {
    if (isCreateAction) setOnlineCreatePending(false);
    if (socket !== onlineSocket) return;
    onlineReady = false;
    if (rematchRequestPending) {
      rematchRequestPending = false;
      if (rematchRequestTimeout !== null) {
        window.clearTimeout(rematchRequestTimeout);
        rematchRequestTimeout = null;
      }
      const rematchButton = document.querySelector('#game-over-rematch');
      rematchButton.disabled = false;
      rematchButton.textContent = 'Rematch';
      setGameOverStatus('Disconnected before the server confirmed the rematch request. Reconnect and try again.');
    }
    updateOnlineSuggestionAvailability();
    updateOnlineChatAvailability();
    premoveQueue = [];
    premoveShot = null;
    selectedSquare = null;
    legalTargets = [];
    if (!connectionFailed) updateOnlineStatus('The room server closed the connection. Check that the server is running and that the URL is correct.');
    renderBoard();
  });
}

function disconnectOnlineGame() {
  const socket = onlineSocket;
  if (socket?.readyState === WebSocket.OPEN && onlineRoomCode) {
    document.querySelector('#online-leave-confirm').disabled = true;
    socket.send(JSON.stringify({ type: 'leave-room' }));
    onlineLeaveTimeout = window.setTimeout(() => finishDisconnectOnlineGame(socket), 3000);
    return;
  }
  finishDisconnectOnlineGame(socket);
}

function finishDisconnectOnlineGame(socket = onlineSocket, preserveCompletedGame = false) {
  if (socket !== onlineSocket) return;
  if (onlineMode && onlineRoomCode && !preserveCompletedGame) {
    persistCurrentOnlineGame({ keepExistingConfig: true });
  }
  if (onlineLeaveTimeout !== null) {
    window.clearTimeout(onlineLeaveTimeout);
    onlineLeaveTimeout = null;
  }
  if (onlineDialog.open) onlineDialog.close();
  if (onlineLeaveDialog.open) onlineLeaveDialog.close();
  if (onlineOpponentLeftDialog.open) onlineOpponentLeftDialog.close();
  document.querySelector('#online-wait-reconnect').hidden = false;
  document.querySelector('#online-leave-confirm').disabled = false;
  onlineSocket = null;
  onlineRoomCode = null;
  currentOnlineGameId = null;
  onlineReady = false;
  onlineIdentityVerified = false;
  onlinePendingRequest = null;
  premoveQueue = [];
  premoveShot = null;
  localStorage.removeItem(onlineRoomStorageKey);
  setOnlineCreatePending(false);
  if (socket?.readyState === WebSocket.OPEN) socket.close(1000, 'Left the online lobby.');
  setOnlineGameState(false, false, preserveCompletedGame);
  lobbyStartingFen = null;
  lobbyStartingPieceIds = null;
  updateOnlineStartingPositionSummary();
  document.querySelector('#online-invite').hidden = true;
  updateOnlineStatus('Disconnected. You are back on the main chess screen.');
  if (!preserveCompletedGame) startNewGame();
  else document.querySelector('#menu-toggle').click();
}

function gameOverDetails(score, termination) {
  const outcomes = {
    checkmate: [
      ['Victory', 'Checkmate!', 'Congratulations! You successfully checkmated your opponent.'],
      ['Defeat', 'Checkmate', 'Your king was checkmated. Review the game and try again.'],
    ],
    resignation: [
      ['Victory', 'Opponent Resigned', 'Your opponent resigned the game. You win!'],
      ['Defeat', 'You Resigned', 'You resigned the game. Better luck next time!'],
    ],
    stalemate: [
      ['Draw', 'Stalemate', 'Neither player is in check, but the player to move has no legal moves.'],
      ['Defeat', 'Stalemate', 'Your custom rules count stalemate as a loss.'],
    ],
    threefold: [
      ['Draw', 'Threefold Repetition', 'The same position occurred three times, so the game is drawn.'],
      ['Draw', 'Threefold Repetition', 'The same position occurred three times, so the game is drawn.'],
    ],
    fiftyMove: [
      ['Draw', '50-Move Rule', 'Fifty moves passed without a pawn move or capture.'],
      ['Draw', '50-Move Rule', 'Fifty moves passed without a pawn move or capture.'],
    ],
    insufficient: [
      ['Draw', 'Insufficient Material', 'Neither side has enough material to force checkmate.'],
      ['Draw', 'Insufficient Material', 'Neither side has enough material to force checkmate.'],
    ],
    draw: [
      ['Draw', 'Draw by Agreement', 'Both players agreed to end the game in a draw.'],
      ['Draw', 'Draw by Agreement', 'Both players agreed to end the game in a draw.'],
    ],
    time: [
      ['Victory', 'Won on Time', 'Your opponent ran out of time. You win!'],
      ['Defeat', 'Time Expired', 'Your clock ran out. Better luck next time!'],
    ],
  };
  const isDraw = score === 0.5;
  if (termination === 'stalemate' && !isDraw) {
    return score === 1
      ? { result: 'victory', label: 'Victory', title: 'Won by Stalemate', description: 'Your opponent has no legal moves. Your custom rules count stalemate as a loss.' }
      : { result: 'defeat', label: 'Defeat', title: 'Stalemate', description: 'You have no legal moves. Your custom rules count stalemate as a loss.' };
  }
  const pair = outcomes[termination] ?? outcomes.draw;
  const details = pair[isDraw ? 0 : score === 1 ? 0 : 1];
  return { result: details[0].toLowerCase(), label: details[0], title: details[1], description: details[2] };
}

function showGameOver(score, termination) {
  const details = gameOverDetails(score, termination);
  gameOverDialog.dataset.result = details.result;
  document.querySelector('#game-over-result').textContent = details.label;
  document.querySelector('#game-over-title').textContent = details.title;
  document.querySelector('#game-over-description').textContent = details.description;
  document.querySelector('#game-over-icon').textContent = details.result === 'victory' ? '♛'
    : details.result === 'defeat' ? '♟' : '½';
  document.querySelector('#game-over-status').hidden = true;
  document.querySelector('#game-over-status').textContent = '';
  document.querySelector('#game-over-rematch').hidden = onlineSpectating;
  document.querySelector('#game-over-rematch').disabled = false;
  document.querySelector('#game-over-dock-rematch').hidden = onlineSpectating;
  document.querySelector('#game-over-dock').hidden = false;
  if (!gameOverDialog.open) gameOverDialog.showModal();
}

function setGameOverStatus(message) {
  const status = document.querySelector('#game-over-status');
  status.textContent = message;
  status.hidden = !message;
}

function setRematchOfferBubble(visible) {
  document.querySelector('#rematch-offer-bubble').hidden = !visible;
}

function refreshRematchNotifications() {
  if (!authSession?.access_token) return;
  void refreshSocialOverview().catch((error) => {
    console.error('Could not refresh rematch notifications:', error);
  });
}

function resetRematchUi() {
  pendingRematchRequestId = null;
  rematchRequestPending = false;
  incomingRematchOffer = false;
  if (rematchRequestTimeout !== null) {
    window.clearTimeout(rematchRequestTimeout);
    rematchRequestTimeout = null;
  }
  const rematchButton = document.querySelector('#game-over-rematch');
  rematchButton.textContent = 'Rematch';
  rematchButton.disabled = false;
  document.querySelector('#rematch-accept').disabled = false;
  document.querySelector('#rematch-decline').disabled = false;
  setRematchOfferBubble(false);
  setGameOverStatus('');
}

function finishOnlineGameFromServer(message) {
  if (!onlineMode || message.gameId !== currentOnlineGameId || !message.termination) return;
  const score = onlineSpectating ? 0.5
    : playerColor === 'w' ? message.whiteScore : 1 - message.whiteScore;
  gameMessage.textContent = message.termination === 'resignation'
    ? score === 1 ? 'Your opponent resigned. You win!' : 'You resigned. Your opponent wins.'
    : message.termination === 'checkmate'
      ? score === 1 ? 'Checkmate! You win!' : 'Checkmate. Your opponent wins.'
      : `Game ended: ${gameOverDetails(score, message.termination).title}.`;
  if (!onlineSpectating) {
    markGameResult(score === 1 ? 'victory' : score === 0 ? 'defeat' : 'draw', score, message.termination);
  } else {
    gameResult = true;
  }
  if (!onlineSpectating) {
    persistCurrentOnlineGame({
      status: 'completed',
      result: score === 1 ? (playerColor === 'w' ? '1-0' : '0-1') : score === 0 ? (playerColor === 'w' ? '0-1' : '1-0') : '1/2-1/2',
      termination: message.termination, keepExistingConfig: true,
    });
  }
  renderBoard();
}

function markGameResult(soundEvent = 'draw', humanScore = null, termination = 'draw') {
  if (reviewPly !== null) clearMoveReview();
  if (gameResult) return;
  const selectedOpponent = bots[difficultySelect.value];
  if (selectedOpponent?.catBot && !onlineMode && !onlineSpectating) {
    const resultKind = soundEvent === 'victory' ? 'loss' : soundEvent === 'defeat' ? 'win' : 'draw';
    showCatBotDialogue(selectedOpponent, null, `result:${resultKind}`);
  }
  gameResult = true;
  const score = humanScore ?? (soundEvent === 'victory' ? 1 : soundEvent === 'defeat' ? 0 : 0.5);
  if (!onlineMode && !onlineSpectating) {
    recordOfflineRating(score);
    recordOfflineMatch(score, termination);
    completeActiveBotSession(score, termination);
  }
  if (practiceMode) updatePracticeCoach('result');
  stopActiveSound();
  playSound(soundEvent);
  if (!onlineSpectating) showGameOver(score, termination);
}

function startNewGame(options = {}) {
  const resumeSession = options?.resumeSession || null;
  if (!resumeSession && !onlineMode && !onlineSpectating && activeBotSessionId) {
    persistActiveBotSession();
  }
  drawnArrows = [];
  updateCatBubbleVisibility();
  boardArrowDrag = null;
  arrowBoardFen = '';
  clearMoveReview();
  reviewExitAt = 0;
  if (gameOverDialog.open) gameOverDialog.close();
  document.querySelector('#game-over-dock').hidden = true;
  if (resignConfirmDialog.open) resignConfirmDialog.close();
  if (rematchOfferDialog.open) rematchOfferDialog.close();
  resetRematchUi();
  resignationPending = false;
  const requestedSize = Number(customRules.boardSize) || 8;
  const sizeStartingFen = (fen) => (typeof fen === 'string' && fen.split(' ')[0]?.split('/').length === requestedSize
    ? fen
    : '');
  const presetArmy = presetArmyFor(customRules);
  const warMode = chessWarsModeForRules(customRules) ?? chessWarsModeForChessType(currentChessType);
  const warPieceCap = chessWarsPieceCapForRules(customRules);
  const startArmy = presetArmy ?? (warMode && Number(customRules.boardSize) === warMode.boardSize
    ? chessWarsArmySetup(warMode.id)
    : null);
  const rawSelectedFen = sizeStartingFen(selectedStartingFen);
  const customSizeFen = rawSelectedFen && fenSidesWithinPieceCap(rawSelectedFen, warPieceCap) ? rawSelectedFen : '';
  let configuredStartingFen;
  let configuredStartingPieceIds;
  if (resumeSession) {
    configuredStartingFen = typeof resumeSession.initialFen === 'string' && resumeSession.initialFen
      ? resumeSession.initialFen
      : standardStartingFen;
    configuredStartingPieceIds = structuredClone(resumeSession.initialPieceIds ?? {});
  } else if (onlineMode) {
    if (sizeStartingFen(activeInitialFen)) {
      configuredStartingFen = activeInitialFen;
      configuredStartingPieceIds = structuredClone(activeInitialPieceIds ?? {});
    } else if (sizeStartingFen(lobbyStartingFen)) {
      configuredStartingFen = lobbyStartingFen;
      configuredStartingPieceIds = structuredClone(lobbyStartingPieceIds ?? {});
    } else if (customSizeFen) {
      configuredStartingFen = customSizeFen;
      configuredStartingPieceIds = structuredClone(selectedStartingPieceIds ?? {});
    } else if (startArmy) {
      configuredStartingFen = startArmy.fen;
      configuredStartingPieceIds = structuredClone(startArmy.pieceIds);
    } else {
      configuredStartingFen = standardStartingFen;
      configuredStartingPieceIds = {};
    }
  } else {
    configuredStartingFen = customSizeFen || startArmy?.fen || standardStartingFen;
    configuredStartingPieceIds = customSizeFen
      ? structuredClone(selectedStartingPieceIds)
      : startArmy && configuredStartingFen === startArmy.fen
        ? structuredClone(startArmy.pieceIds)
        : configuredStartingFen !== standardStartingFen ? structuredClone(selectedStartingPieceIds) : {};
  }
  if (requestedSize !== activeBoardSize) {
    game = requestedSize === 8 ? new Chess() : new window.OpenboardLargeChess(requestedSize);
    activeBoardSize = requestedSize;
  }
  if (onlineMode && !onlineReady && onlineSocket) {
    game.reset();
    activeInitialFen = configuredStartingFen;
    activeInitialPieceIds = structuredClone(configuredStartingPieceIds);
    if (activeInitialFen !== standardStartingFen && !game.load(activeInitialFen)) {
      throw new Error('The selected custom starting position could not be loaded.');
    }
    offlineRatingRecorded = false;
    configureStartingPosition();
    gameResult = false;
    resetMoveInsights();
    suggestedMove = null;
    premoveQueue = [];
    premoveShot = null;
    selectedSquare = null;
    legalTargets = [];
    aiThinking = false;
    redoMoves = [];
    gameStateHistory = [];
    infectedSquares = new Set();
    fireMode = false;
    updateGameState();
    renderBoard();
    return;
  }
  stopActiveSound();
  gameToken += 1;
  cancelSuggestionSearch();
  clearActiveWorkerWatchdog();
  if (activeWorker) {
    activeWorker.terminate();
    activeWorker = null;
  }
  game.reset();
  activeInitialFen = configuredStartingFen;
  activeInitialPieceIds = structuredClone(configuredStartingPieceIds);
  if (activeInitialFen !== standardStartingFen && !game.load(activeInitialFen)) {
    throw new Error('The selected custom starting position could not be loaded.');
  }
  offlineRatingRecorded = false;
  configureStartingPosition();
  gameResult = false;
  analysisMode = false;
  puzzleMode = false;
  resetMoveInsights();
  suggestedMove = null;
  premoveQueue = [];
  premoveShot = null;
  selectedSquare = null;
  legalTargets = [];
  aiThinking = false;
  redoMoves = [];
  const startingMs = Number(timeControlSelect.value) * 1000;
  clock = { w: startingMs, b: startingMs };
  clockWarningPlayed = { w: false, b: false };
  lastClockTick = Date.now();
  botActionLog = [];
  lastAppliedMoveRecord = null;
  if (!onlineMode && !onlineSpectating) activeBotSessionId = null;
  if (resumeSession) {
    restoreBotGameSessionState(resumeSession);
    registerBotGameSession(resumeSession);
  } else if (!onlineMode && !onlineSpectating && options.registerBotSession !== false) {
    registerBotGameSession();
  }
  updateGameState();
  renderBoard();
  if (clockInterval) window.clearInterval(clockInterval);
  clockInterval = window.setInterval(tickClock, 250);
  if (!onlineMode && activeBotSessionId) persistActiveBotSession();
  playSound('game-start');
  const selectedOpponent = bots[difficultySelect.value];
  if (selectedOpponent?.catBot) beginCatSpeech(selectedOpponent);
  beginCatChatSession(selectedOpponent);
  if (game.turn() !== playerColor && !onlineMode) beginBotTurn();
}

function updateColorLabels() {
  if (onlineSpectating) {
    document.querySelector('#human-color-tag').textContent = 'WHITE';
    document.querySelector('#opponent-color-tag').textContent = 'BLACK';
    document.querySelector('#human-color-label').textContent = 'White';
    document.querySelector('#human-captured-pieces').setAttribute('aria-label', 'Pieces captured by White');
    document.querySelector('#opponent-captured-pieces').setAttribute('aria-label', 'Pieces captured by Black');
    document.querySelector('#opponent-description').hidden = true;
    document.querySelector('#opponent-strength').hidden = true;
    return;
  }
  document.querySelector('#human-color-label').textContent = `${playerColor === 'w' ? 'White' : 'Black'} · ${game.turn() === playerColor ? 'Your move' : aiThinking ? 'Opponent thinking' : 'Game in progress'}`;
  document.querySelector('#human-captured-pieces').setAttribute('aria-label', 'Pieces captured by you');
  document.querySelector('#opponent-captured-pieces').setAttribute('aria-label', 'Pieces captured by your opponent');
  document.querySelector('#human-color-tag').textContent = playerColor === 'w' ? 'WHITE' : 'BLACK';
  document.querySelector('#opponent-color-tag').textContent = playerColor === 'w' ? 'BLACK' : 'WHITE';
  document.querySelector('.human-row .player-details strong').textContent = 'You';
  document.querySelector('.human-row .avatar').textContent = 'Y';
  const isHumanOpponent = onlineMode;
  document.querySelector('#opponent-description').hidden = isHumanOpponent;
  document.querySelector('#opponent-strength').hidden = false;
}

function createOnlinePlayerName(profile) {
  const label = document.createElement('span');
  label.className = 'country-player-name';
  const flag = createCountryFlag(profile.countryCode);
  if (flag) {
    label.append(flag);
  } else {
    const globe = document.createElement('span');
    globe.className = 'country-player-globe';
    globe.setAttribute('role', 'img');
    globe.setAttribute('aria-label', 'Country not set');
    globe.textContent = '🌐';
    label.append(globe);
  }
  const name = document.createElement('span');
  name.textContent = `@${profile.username}`;
  label.append(name);
  return label;
}

function renderOnlineOpponentProfile(profile, color) {
  const nameElement = document.querySelector('#opponent-name');
  const description = document.querySelector('#opponent-description');
  const strength = document.querySelector('#opponent-strength');
  description.hidden = true;
  strength.hidden = false;
  if (!profile || typeof profile.username !== 'string' || !profile.username
    || (profile.id && profile.id === authSession?.user?.id)) {
    nameElement.textContent = 'Opponent profile unavailable';
    strength.textContent = 'Unrated';
    document.querySelector('.opponent-row .avatar').textContent = '?';
    document.querySelector('.opponent-row').dataset.playerId = '';
    return;
  }
  nameElement.replaceChildren(createOnlinePlayerName(profile));
  document.querySelector('.opponent-row .avatar').textContent = [...profile.username][0].toUpperCase();
  document.querySelector('.opponent-row').dataset.playerId = profile.id || '';
  strength.textContent = Number.isInteger(profile.onlineElo)
    ? `ELO: ${profile.onlineElo.toLocaleString()}`
    : 'Unrated';
  document.querySelector('#opponent-color-tag').textContent = color === 'w' ? 'WHITE' : 'BLACK';
}

function renderSpectatorPlayers(players, playerCountries = {}, playerProfiles = {}) {
  playerCountries = playerCountries || {};
  playerProfiles = playerProfiles || {};
  const rows = [
    { row: document.querySelector('.opponent-row'), profile: playerProfiles.b, name: players?.b, countryCode: playerCountries.b, color: 'Black' },
    { row: document.querySelector('.human-row'), profile: playerProfiles.w, name: players?.w, countryCode: playerCountries.w, color: 'White' },
  ];
  for (const { row, profile, name, countryCode, color } of rows) {
    const playerName = row.querySelector('.player-details strong');
    const playerProfile = profile || (name ? {
      username: name,
      countryCode,
    } : null);
    playerName.replaceChildren(playerProfile
      ? createOnlinePlayerName(playerProfile)
      : document.createTextNode(color));
    row.dataset.playerId = playerProfile?.id || '';
    const avatar = row.querySelector('.avatar');
    avatar.textContent = name ? [...name][0].toUpperCase() : color[0];
    avatar.setAttribute('aria-label', `${color} player`);
  }
  document.querySelector('#opponent-description').hidden = true;
  document.querySelector('#opponent-strength').hidden = false;
  document.querySelector('#human-color-label').textContent = 'White';
  document.querySelector('#opponent-color-tag').textContent = 'BLACK';
  document.querySelector('#human-color-tag').textContent = 'WHITE';
}

function updateClockDisplay() {
  const enabled = Number(timeControlSelect.value) > 0;
  const showClock = (selector, color) => {
    const element = document.querySelector(selector);
    element.hidden = !enabled;
    const remaining = Math.max(0, clock[color]);
    element.textContent = `${Math.floor(remaining / 60000).toString().padStart(2, '0')}:${Math.floor((remaining % 60000) / 1000).toString().padStart(2, '0')}`;
    element.classList.toggle('clock-low', enabled && remaining <= 10000);
  };
  showClock('#human-clock', playerColor);
  showClock('#opponent-clock', playerColor === 'w' ? 'b' : 'w');
}

function tickClock() {
  if (!Number(timeControlSelect.value) || !game.history().length || isGameOver() || gameResult || analysisMode || puzzleMode) {
    lastClockTick = Date.now();
    return;
  }
  const now = Date.now();
  const activeColor = game.turn();
  clock[activeColor] = Math.max(0, clock[activeColor] - (now - lastClockTick));
  lastClockTick = now;
  updateClockDisplay();
  if (!onlineMode && !onlineSpectating && activeBotSessionId && now - lastBotClockCheckpointAt >= 5000) {
    lastBotClockCheckpointAt = now;
    persistActiveBotSession();
  }
  if (clock[activeColor] <= 10000 && !clockWarningPlayed[activeColor]) {
    clockWarningPlayed[activeColor] = true;
    playSound('clock-warning');
  }
  if (clock[activeColor] === 0) {
      markGameResult(activeColor === playerColor ? 'defeat' : 'victory', activeColor === playerColor ? 0 : 1, 'time');
    gameMessage.textContent = activeColor === playerColor ? 'Time expired. You lose on time.' : 'The opponent ran out of time. You win!';
    renderBoard();
  }
}

function registerClockMove() {
  lastClockTick = Date.now();
}

function playSound(id, preview = false) {
  const sound = soundManifest[id];
  if (!soundToggle.checked || audioSettings.muted || (!preview && !audioSettings.events[id])
    || !sound?.available || !sound.source || !audioUnlocked) return;
  try {
    stopActiveSound();
    const audio = new Audio(sound.source);
    audio.preload = 'auto';
    audio.volume = audioSettings.masterVolume * audioSettings.effectsVolume;
    activeSound = audio;
    audio.addEventListener('ended', () => {
      if (activeSound === audio) activeSound = null;
    }, { once: true });
    audio.addEventListener('error', () => {
      if (activeSound === audio) activeSound = null;
      console.error(`The browser could not decode ${sound.source}.`);
    }, { once: true });
    const playback = audio.play();
    if (playback?.catch) playback.catch((error) => {
      if (error.name === 'NotAllowedError') {
        audioUnlocked = false;
        document.querySelector('#sound-status').textContent = 'Interact with the page to enable audio playback.';
      } else {
        console.error(`Could not play ${id} sound:`, error);
      }
    });
  } catch (error) {
    console.error(`Could not play ${id} sound:`, error);
  }
}

function stopActiveSound() {
  if (!activeSound) return;
  activeSound.pause();
  activeSound.currentTime = 0;
  activeSound = null;
}

function playMoveSound(move, side) {
  const sound = isCheckmate() ? 'checkmate'
    : isDraw() ? 'draw'
      : isCheck() ? 'check'
        : move.flags.includes('p') || move.customPromotion ? 'promotion'
          : move.flags.includes('k') || move.flags.includes('q') ? 'castle'
            : move.captured ? 'capture'
              : side === 'opponent' ? 'move-opponent' : 'move-self';
  playSound(sound);
}

function beginBotTurn() {
  startBotTurn();
}

function renderBotDirectory() {
  const search = document.querySelector('#bot-search').value.trim().toLowerCase();
  const category = document.querySelector('#bot-category').value;
  botDirectoryGrid.replaceChildren();
  Object.entries(bots)
    .filter(([, bot]) => {
      const categoryMatches = category === 'all'
        || (category === 'CAT_BOTS' ? bot.catBot === true : bot.difficulty === category);
      const searchable = `${bot.name} ${bot.description} ${bot.difficulty} ${bot.trait || ''} ${bot.catBot ? 'cat feline personality' : ''}`;
      return categoryMatches && searchable.toLowerCase().includes(search);
    })
    .forEach(([id, bot]) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `directory-bot${id === difficultySelect.value ? ' active' : ''}`;
      const identity = document.createElement('span');
      identity.className = 'directory-bot-avatar';
      identity.style.setProperty('--bot-color', bot.color || botAvatarColors[Object.keys(bots).indexOf(id) % botAvatarColors.length]);
      if (bot.portrait) {
        const portrait = document.createElement('img');
        portrait.src = bot.portrait;
        portrait.alt = `${bot.name} cat portrait`;
        portrait.loading = 'lazy';
        identity.append(portrait);
        identity.classList.add('has-portrait');
      } else {
        identity.textContent = bot.name[0];
      }
      const copy = document.createElement('span');
      copy.className = 'directory-bot-copy';
      const name = document.createElement('strong');
      name.textContent = bot.name;
      const tagline = document.createElement('small');
      tagline.textContent = bot.catBot
        ? `${bot.difficulty} · ${botStrengthLabel(bot)} · ${bot.trait}`
        : `${bot.difficulty} · ${botStrengthLabel(bot)}`;
      const description = document.createElement('span');
      description.className = 'directory-bot-description';
      description.textContent = bot.description;
      copy.append(name, tagline, description);
      card.append(identity, copy);
      card.addEventListener('click', () => {
        difficultySelect.value = id;
        difficultySelect.dispatchEvent(new Event('change'));
        botDirectory.close();
      });
      botDirectoryGrid.append(card);
    });
  if (!botDirectoryGrid.childElementCount) {
    const empty = document.createElement('p');
    empty.className = 'directory-empty';
    empty.textContent = 'No opponents match that search.';
    botDirectoryGrid.append(empty);
  }
}

document.querySelector('#browse-bots').addEventListener('click', () => {
  renderBotDirectory();
  botDirectory.showModal();
});
document.querySelector('#close-bot-directory').addEventListener('click', () => botDirectory.close());
document.querySelector('#bot-search').addEventListener('input', renderBotDirectory);
document.querySelector('#bot-category').addEventListener('change', renderBotDirectory);
document.querySelector('#studio-game-import').addEventListener('click', () => {
  const pieceId = document.querySelector('#studio-game-piece').value;
  const piece = getSavedStudioPieces().find((candidate) => candidate.id === pieceId);
  if (!piece) {
    showMessage('Choose a saved piece', 'Save a piece in the Custom Piece Studio and select it here first.');
    return;
  }
  const studio = studioMovementPatterns(piece);
  if (!studio) {
    showMessage('This piece cannot be used in a game', 'Royal pieces and invalid movement definitions cannot replace a non-king piece. Edit the definition in Custom Piece Studio and save it again.');
    return;
  }
  editingCustomPieces = readCustomPieceRows();
  const choice = nextCustomPieceReplacement(editingCustomPieces, studio.promotion ? 'p' : null);
  if (!choice) {
    showMessage('Custom piece limit', 'You can create one custom replacement for each non-king piece type per side.');
    return;
  }
  editingCustomPieces.push({
    id: `studio-piece-${piece.id}-${Date.now()}`,
    name: piece.name.trim().slice(0, 18) || 'Custom piece',
    symbol: [...piece.symbol.trim()][0] || '✦',
    movements: [choice.replaces],
    replaces: choice.replaces,
    color: choice.color,
    ...(piece.image ? { image: piece.image } : {}),
    studio,
  });
  renderCustomPieceEditor();
});
document.querySelector('#custom-rules-open-studio').addEventListener('click', () => {
  customRulesDialog.close();
  document.querySelector('#piece-studio-open').click();
});

document.querySelector('#new-game').addEventListener('click', () => {
  if (!practiceMode) {
    practiceGame = false;
    activePracticeOpening = null;
    practiceOpeningOnBook = false;
    practiceCoachHome.append(practiceCoachElement);
    practiceCoachElement.hidden = true;
    document.querySelector('#custom-rules-open').disabled = onlineMode;
    startNewGame();
    return;
  }
  practiceLastHumanMove = null;
  practiceLastBotMove = null;
  suggestedMove = null;
  startNewGame();
  updatePracticeCoach('start');
});
document.querySelector('#undo').addEventListener('click', () => {
  if (reviewPly !== null) clearMoveReview();
  if (!gameStateHistory.length) return;
  // The player can take back their move while the engine is still thinking.
  // Stop the search first. Then remove only the player's move (one ply), so
  // the player gets the turn back at once.
  const engineWasThinking = aiThinking;
  if (engineWasThinking) cancelBotTurn();
  premoveQueue = [];
  premoveShot = null;
  const undoCount = engineWasThinking ? 1 : 2;
  for (let count = 0; count < undoCount && gameStateHistory.length; count += 1) {
    const undone = undoGameMove();
    if (undone) redoMoves.push(undone);
  }
  insightGeneration += 1;
  moveInsights.length = game.history().length;
  gameResult = false;
  suggestedMove = null;
  selectedSquare = null;
  legalTargets = [];
  updateGameState();
  renderBoard();
  resumeBotTurn();
  if (!onlineMode && activeBotSessionId) persistActiveBotSession();
  speakCatRewind();
});
document.querySelector('#redo').addEventListener('click', () => {
  if (reviewPly !== null) clearMoveReview();
  if (aiThinking || redoMoves.length === 0) return;
  for (let count = 0; count < 2 && redoMoves.length; count += 1) {
    const action = redoMoves.pop();
    replayGameAction(action);
    if (action?.shot) noteBotAction({ type: 'shot', from: action.from, to: action.to });
    else noteBotAction({ type: 'move', from: action.from, to: action.to, promotion: action.promotion ?? 'q', ...(action.customPromotionId ? { customPromotionId: action.customPromotionId } : {}) });
  }
  gameResult = false;
  suggestedMove = null;
  if (!onlineMode) ensureActiveBotSession();
  updateGameState();
  renderBoard();
  resumeBotTurn();
  if (!onlineMode && activeBotSessionId) persistActiveBotSession();
  speakCatRewind();
});
document.querySelector('#flip').addEventListener('click', () => {
  flipped = !flipped;
  renderBoard();
});
document.querySelector('#fire-projectile').addEventListener('click', () => {
  if (customRules.projectiles?.enabled !== true) return;
  if (gameResult || (!analysisMode && !puzzleMode && !canQueuePremove() && (aiThinking || game.turn() !== playerColor))) return;
  if (!fireMode && selectedSquare && pieceHasProjectile(selectedSquare)) {
    fireMode = true;
    legalTargets = [...projectileTargetSquares(selectedSquare)];
    gameMessage.textContent = legalTargets.length
      ? 'Fire mode. Choose a highlighted enemy piece. Click the shooter again to cancel.'
      : 'Fire mode. No enemy piece is in range or in a firing line from this square.';
    renderBoard();
    return;
  }
  fireMode = !fireMode;
  selectedSquare = null;
  legalTargets = [];
  gameMessage.textContent = fireMode
    ? 'Fire mode. Highlighted pieces can fire. Dots show where shots can go. Click a piece to see its targets.'
    : 'Fire mode off.';
  renderBoard();
});
difficultySelect.addEventListener('change', () => {
  if (!practiceMode) practiceGame = false;
  const bot = bots[difficultySelect.value];
  maxEngineTimeSetting.hidden = !bot.unrestricted;
  document.querySelector('#opponent-name').textContent = bot.name;
  document.querySelector('#opponent-description').textContent = bot.description;
  document.querySelector('#opponent-strength').textContent = botStrengthLabel(bot);
  document.querySelector('#bot-profile-name').textContent = bot.name;
  document.querySelector('#bot-profile-description').textContent = bot.description;
  document.querySelector('#bot-profile-rating').textContent = botStrengthLabel(bot);
  document.querySelector('#bot-difficulty').textContent = bot.difficulty;
  const avatar = document.querySelector('#bot-avatar');
  avatar.replaceChildren();
  avatar.classList.toggle('has-portrait', Boolean(bot.idleGif));
  avatar.style.setProperty('--bot-color', bot.color || botAvatarColors[Object.keys(bots).indexOf(difficultySelect.value) % botAvatarColors.length]);
  if (bot.idleGif) {
    const portrait = document.createElement('img');
    portrait.src = bot.idleGif;
    portrait.alt = `${bot.name} animated cat portrait`;
    avatar.append(portrait);
  } else {
    avatar.textContent = bot.name.slice(0, 1);
  }
  const personality = document.querySelector('#bot-profile-personality');
  personality.hidden = !bot.catBot;
  personality.textContent = bot.catBot ? `PERSONALITY · ${bot.trait}` : '';
  const details = document.querySelector('#cat-personality-details');
  details.hidden = !bot.catBot || !bot.personality;
  if (bot.personality) {
    document.querySelector('#cat-personality-temperament').textContent = bot.personality.temperament;
    document.querySelector('#cat-personality-likes').textContent = bot.personality.likes;
    document.querySelector('#cat-personality-habits').textContent = bot.personality.habits;
    document.querySelector('#cat-personality-voice').textContent = bot.personality.voice;
  }
  document.querySelector('.bot-rating span').textContent = bot.mysteryRating ? 'RATING' : 'PLAY STYLE';
  if (!bot.catBot) document.querySelector('#cat-bot-dialogue').hidden = true;
  else beginCatSpeech(bot);
  beginCatChatSession(bot);
  if (botDirectory.open) renderBotDirectory();
  if (!onlineMode && !onlineSpectating && !analysisMode && !puzzleMode && !tutorialDemoGame
    && !gameResult && game.history().length === 0) {
    if (!activeBotSessionId) registerBotGameSession();
    else {
      const existing = botGameSessions.find((entry) => entry.id === activeBotSessionId);
      if (existing?.status === 'active' && (existing.moveCount ?? existing.moves?.length ?? 0) === 0) {
        persistActiveBotSession({
          opponentId: difficultySelect.value,
          opponent: bot.name,
          opponentName: bot.name,
          opponentDisplayName: bot.name,
          opponentType: botOpponentType(bot),
          botPersonality: botPersonalitySnapshot(difficultySelect.value, bot),
          engineIdentity: botEngineConfig(bot).engine,
          difficulty: bot.difficulty,
          engineConfig: botEngineConfig(bot),
        });
      }
    }
  }
});

document.querySelector('#cat-chat-form')?.addEventListener('submit', (event) => {
  event.preventDefault();
  const input = document.querySelector('#cat-chat-input');
  sendCatChatMessage(input.value);
  input.value = '';
  input.focus();
});
document.querySelectorAll('[data-cat-chat-prompt]').forEach((button) => {
  button.addEventListener('click', () => sendCatChatMessage(button.dataset.catChatPrompt));
});

function savePreferences() {
  try {
    localStorage.setItem('openboard-preferences', JSON.stringify({
      bot: difficultySelect.value,
      color: playerColor,
      clock: timeControlSelect.value,
      maxEngineTime: maxEngineTimeSelect.value,
      theme: boardThemeSelect.value,
      pieceSet: pieceSetSelect.value,
      interfaceTheme: interfaceThemeSelect.value,
      sound: soundToggle.checked,
      audioSettings,
      hiddenPanels,
      boardSizePercent,
      autoFitBoard,
      customRules,
      selectedStartingFen,
      selectedStartingPieceIds,
      chessType: currentChessType,
    }));
  } catch (error) {
    console.error('Could not save preferences:', error);
  }
}

function renderSoundSettings() {
  const eventList = document.querySelector('#sound-event-list');
  eventList.replaceChildren();
  for (const [id, sound] of Object.entries(soundManifest)) {
    const row = document.createElement('div');
    row.className = `sound-event-row${sound.available ? '' : ' unavailable'}`;
    const label = document.createElement('label');
    label.className = 'sound-event-label';
    const toggle = document.createElement('input');
    toggle.type = 'checkbox';
    toggle.checked = sound.available && audioSettings.events[id] !== false;
    toggle.disabled = !sound.available;
    toggle.dataset.soundEvent = id;
    const copy = document.createElement('span');
    const title = document.createElement('strong');
    title.textContent = sound.label;
    const note = document.createElement('small');
    note.textContent = sound.available ? sound.source.split('/').at(-1) : sound.note;
    copy.append(title, note);
    label.append(toggle, copy);
    const preview = document.createElement('button');
    preview.type = 'button';
    preview.className = 'secondary-button sound-preview-button';
    preview.textContent = 'Preview';
    preview.disabled = !sound.available;
    preview.dataset.soundPreview = id;
    preview.setAttribute('aria-label', `Preview ${sound.label} sound`);
    row.append(label, preview);
    eventList.append(row);
  }
  document.querySelector('#sound-mute').checked = audioSettings.muted;
  document.querySelector('#master-volume').value = String(Math.round(audioSettings.masterVolume * 100));
  document.querySelector('#effects-volume').value = String(Math.round(audioSettings.effectsVolume * 100));
  document.querySelector('#master-volume-output').value = `${Math.round(audioSettings.masterVolume * 100)}%`;
  document.querySelector('#effects-volume-output').value = `${Math.round(audioSettings.effectsVolume * 100)}%`;
}

difficultySelect.addEventListener('change', savePreferences);
maxEngineTimeSelect.addEventListener('change', savePreferences);
playColorSelect.addEventListener('change', () => {
  practiceGame = false;
  playerColor = playColorSelect.value;
  flipped = playerColor === 'b';
  savePreferences();
  startNewGame();
});
timeControlSelect.addEventListener('change', () => {
  practiceGame = false;
  savePreferences();
  startNewGame();
});
const visualStyles = Array.isArray(window.OpenboardVisualStyles) && window.OpenboardVisualStyles.length
  ? window.OpenboardVisualStyles
  : [
      { id: 'meadow', name: 'Meadow', category: 'Natural & Classic', light: '#e8e9d8', dark: '#78965f', frame: '#26342d', hue: '82', saturation: '1.55', texture: 'wood' },
      { id: 'glacier', name: 'Glacier', category: 'Natural & Classic', light: '#e4e9ef', dark: '#7593ad', frame: '#263746', hue: '210', saturation: '1.7', texture: 'frost' },
      { id: 'walnut', name: 'Walnut', category: 'Natural & Classic', light: '#ead9bd', dark: '#a76d45', frame: '#352820', hue: '28', saturation: '1.8', texture: 'wood' },
    ];
const legacyBoardThemes = { classic: 'meadow', blue: 'glacier', walnut: 'walnut' };
function findVisualStyle(styleId) {
  const key = legacyBoardThemes[styleId] || styleId;
  return visualStyles.find((style) => style.id === key) || visualStyles[0];
}
const pieceCollectionFilters = { query: '', category: 'all' };
function pieceAutoCollection() {
  const autoId = pieceStyleCatalog.autoMap?.[boardThemeSelect?.value] || pieceStyleCollections[0]?.id;
  return pieceStyleById.get(autoId) || pieceStyleCollections[0] || pieceStyleCatalog.original || null;
}
function pieceCollectionCategoryName(style) {
  if (!style) return 'Collection';
  if (style.id === 'supplied') return 'Default collection';
  const category = (pieceStyleCatalog.categories || []).find((item) => item.id === style.category);
  return category?.name || (style.source === 'themed-pack' ? 'Themed Piece Packs' : 'Piece collection');
}
function pieceCollectionThemeNames(style) {
  return (style?.matchThemes || [])
    .map((id) => visualStyles.find((theme) => theme.id === id)?.name)
    .filter(Boolean);
}
function pieceCollectionSampleUrls(style) {
  if (!style || !style.assetBase) return [];
  const slugs = style.kind === 'partial' ? ['king', 'knight']
    : style.source === 'material-skin' ? ['hound', 'archer', 'king', 'pawn']
    : ['king', 'dragon'];
  const urls = [];
  for (const slug of slugs) {
    urls.push(pieceCollectionAssetUrl(style, 'White', 'white', slug, '3'));
    urls.push(pieceCollectionAssetUrl(style, 'Black', 'black', slug, '3'));
  }
  return urls;
}
function pieceCollectionSearchText(style, extra = '') {
  return [
    style.name,
    style.id,
    style.category,
    pieceCollectionCategoryName(style),
    style.source,
    style.description,
    ...pieceCollectionThemeNames(style),
    extra,
  ].filter(Boolean).join(' ').toLowerCase();
}
function pieceCollectionPreviewTheme(style) {
  const match = (style?.matchThemes || []).map((id) => visualStyles.find((theme) => theme.id === id)).find(Boolean);
  return match || findVisualStyle(boardThemeSelect?.value);
}
function updatePieceCollectionCardStates() {
  const dialog = document.querySelector('#piece-collections-dialog');
  if (!dialog) return;
  const selected = pieceSetSelect.value;
  for (const card of dialog.querySelectorAll('.piece-collection-card')) {
    const active = card.dataset.collectionId === selected;
    card.classList.toggle('selected', active);
    card.setAttribute('aria-pressed', String(active));
  }
}
function updateFeaturedPreview(value = pieceSetSelect.value, styleOverride = null) {
  const preview = document.querySelector('#piece-collection-preview-image');
  if (!preview) return;
  const label = document.querySelector('#piece-collection-preview-category');
  const name = document.querySelector('#piece-collection-preview-name');
  const desc = document.querySelector('#piece-collection-preview-desc');
  const meta = document.querySelector('#piece-collection-preview-meta');
  const isAuto = value === 'auto' && !styleOverride;
  const style = styleOverride || (isAuto ? pieceAutoCollection() : value === 'supplied' ? pieceStyleCatalog.original : pieceStyleById.get(value));
  if (!style) return;
  preview.src = style.preview || '';
  preview.alt = `${style.name} preview`;
  if (label) {
    label.textContent = isAuto ? 'AUTO MATCH · BOARD THEME' : value === 'supplied' && !styleOverride
      ? 'DEFAULT COLLECTION'
      : `COLLECTION · ${pieceCollectionCategoryName(style).toUpperCase()}`;
  }
  if (name) name.textContent = isAuto ? `Auto · ${style.name}` : style.name;
  if (desc) {
    desc.textContent = style.description || 'Original Openboard chess artwork for every piece type.';
  }
  if (meta) {
    const boardName = findVisualStyle(boardThemeSelect.value).name;
    if (isAuto) {
      meta.textContent = `Follows the board style: ${boardName}. Manual picks stay fixed when you change the board.`;
    } else if (style.id === 'supplied') {
      meta.textContent = `${style.pieces.length} piece types · White and Black artwork · Default`;
    } else if (style.kind === 'partial') {
      meta.textContent = '12 core piece types in this style. Other piece types use the original artwork.';
    } else {
      const matchNames = pieceCollectionThemeNames(style);
      meta.textContent = `${style.pieces.length} piece types · White and Black artwork${matchNames.length ? ` · Good with ${matchNames.slice(0, 3).join(', ')}` : ''}`;
    }
  }
}
function applyPieceCollectionFilters() {
  const dialog = document.querySelector('#piece-collections-dialog');
  if (!dialog) return;
  const cards = [...dialog.querySelectorAll('.piece-collection-card')];
  let visible = 0;
  for (const card of cards) {
    const categoryOk = pieceCollectionFilters.category === 'all' || card.dataset.category === pieceCollectionFilters.category;
    const queryOk = !pieceCollectionFilters.query || card.dataset.search.includes(pieceCollectionFilters.query);
    const show = categoryOk && queryOk;
    card.hidden = !show;
    if (show) visible += 1;
  }
  const count = document.querySelector('#piece-collection-count');
  if (count) count.textContent = `Showing ${visible} of ${cards.length} collections`;
  const empty = document.querySelector('#piece-collection-empty');
  if (empty) empty.hidden = visible > 0;
}
function renderPieceCollectionCategoryButtons() {
  const wrap = document.querySelector('#piece-collection-categories');
  if (!wrap) return;
  wrap.replaceChildren();
  const filters = [
    { id: 'all', label: 'All' },
    { id: 'auto', label: 'Auto match' },
    { id: 'original', label: 'Original' },
    ...(pieceStyleCatalog.categories || []).map((category) => ({ id: category.id, label: category.name })),
  ];
  for (const filter of filters) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'piece-collection-chip';
    button.dataset.filter = filter.id;
    button.textContent = filter.label;
    button.setAttribute('aria-pressed', String(pieceCollectionFilters.category === filter.id));
    button.addEventListener('click', () => {
      pieceCollectionFilters.category = filter.id;
      for (const chip of wrap.querySelectorAll('button')) {
        chip.setAttribute('aria-pressed', String(chip.dataset.filter === filter.id));
      }
      applyPieceCollectionFilters();
    });
    wrap.append(button);
  }
}
function buildPieceCollectionCard({ value, style, category, title, subtitle, extraSearch = '' }) {
  const card = document.createElement('button');
  card.type = 'button';
  card.className = 'piece-collection-card';
  card.dataset.collectionId = value;
  card.dataset.category = category;
  card.dataset.search = pieceCollectionSearchText(style, `${title} ${subtitle} ${extraSearch}`);
  const samples = document.createElement('span');
  samples.className = 'piece-collection-samples';
  const theme = value === 'auto' ? findVisualStyle(boardThemeSelect?.value) : pieceCollectionPreviewTheme(style);
  samples.style.background = `linear-gradient(135deg, ${theme.light}, ${theme.dark})`;
  for (const url of pieceCollectionSampleUrls(style)) {
    const image = document.createElement('img');
    image.src = url;
    image.alt = '';
    image.loading = 'lazy';
    image.decoding = 'async';
    image.draggable = false;
    samples.append(image);
  }
  const copy = document.createElement('span');
  copy.className = 'piece-collection-card-copy';
  const strong = document.createElement('strong');
  strong.textContent = title;
  const meta = document.createElement('span');
  meta.className = 'piece-collection-card-meta';
  meta.textContent = subtitle;
  copy.append(strong, meta);
  card.append(samples, copy);
  card.addEventListener('click', () => {
    if (pieceSetSelect.value === value) {
      updateFeaturedPreview(value);
      return;
    }
    pieceSetSelect.value = value;
    pieceSetSelect.dispatchEvent(new Event('change', { bubbles: true }));
  });
  card.addEventListener('mouseenter', () => updateFeaturedPreview(value, value === 'auto' ? null : style));
  card.addEventListener('focus', () => updateFeaturedPreview(value, value === 'auto' ? null : style));
  card.addEventListener('mouseleave', () => {
    if (document.querySelector('#piece-collections-dialog')?.open) updateFeaturedPreview();
  });
  card.addEventListener('blur', () => {
    if (document.querySelector('#piece-collections-dialog')?.open) updateFeaturedPreview();
  });
  return card;
}
function renderPieceCollectionCards() {
  const grid = document.querySelector('#piece-collection-grid');
  if (!grid) return;
  grid.replaceChildren();
  const original = pieceStyleCatalog.original || { id: 'supplied', name: 'Original Openboard Pieces', assetBase: './pieces', kind: 'complete', pieces: pieceStyleCatalog.pieces || [], preview: './piece-styles/previews/supplied.png', description: 'Original Openboard artwork for all 48 piece types.' };
  const autoStyle = pieceAutoCollection();
  const boardName = findVisualStyle(boardThemeSelect?.value).name;
  grid.append(
    buildPieceCollectionCard({
      value: 'auto',
      style: autoStyle || original,
      category: 'auto',
      title: 'Auto · Match board theme',
      subtitle: `Now: ${autoStyle?.name || original.name} for ${boardName}`,
      extraSearch: 'auto automatic match board theme',
    }),
    buildPieceCollectionCard({
      value: 'supplied',
      style: original,
      category: 'original',
      title: original.name || 'Original Openboard Pieces',
      subtitle: 'Default collection · 48 piece types',
      extraSearch: 'supplied default original',
    }),
    ...pieceStyleCollections.map((style) => buildPieceCollectionCard({
      value: style.id,
      style,
      category: style.category,
      title: style.name,
      subtitle: `${pieceCollectionCategoryName(style)}${style.kind === 'partial' ? ' · 12 pieces + fallback' : ''}`,
    })),
  );
  applyPieceCollectionFilters();
  updatePieceCollectionCardStates();
}
function updatePieceCollectionSummary() {
  const note = document.querySelector('#piece-collections-summary');
  if (!note) return;
  const selected = pieceSetSelect?.value || 'supplied';
  const style = selectedPieceCollection();
  if (!style) {
    note.textContent = 'Browse and preview piece collections ↗';
    return;
  }
  if (selected === 'auto') {
    note.textContent = `Auto match: ${style.name} for ${findVisualStyle(boardThemeSelect.value).name} ↗`;
  } else if (selected === 'supplied') {
    note.textContent = 'Original Openboard Pieces · 48 piece types, White and Black ↗';
  } else {
    note.textContent = `${style.name} · ${style.kind === 'partial' ? '12 core pieces + original fallback' : `${style.pieces.length} piece types, White and Black`} ↗`;
  }
}
function openPieceCollectionsDialog() {
  const dialog = document.querySelector('#piece-collections-dialog');
  if (!dialog) return;
  renderPieceCollectionCards();
  updatePieceCollectionSummary();
  updateFeaturedPreview();
  if (!dialog.open) {
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
  }
}
function populatePieceSetOptions() {
  const categories = pieceStyleCatalog.categories || [];
  for (const select of [pieceSetSelect, document.querySelector('#dock-piece-set')]) {
    if (!select) continue;
    const previous = select.value;
    select.replaceChildren();
    select.append(
      new Option('Original Openboard Pieces', 'supplied'),
      new Option('Auto · Match board theme', 'auto'),
    );
    for (const category of categories) {
      const styles = pieceStyleCollections.filter((style) => style.category === category.id);
      if (!styles.length) continue;
      const group = document.createElement('optgroup');
      group.label = category.name;
      for (const style of styles) {
        group.append(new Option(`${style.name}${style.kind === 'partial' ? ' · 12 pieces + fallback' : ''}`, style.id));
      }
      select.append(group);
    }
    select.value = [...select.options].some((option) => option.value === previous) ? previous : 'supplied';
  }
}
function initPieceCollectionsUi() {
  const dialog = document.querySelector('#piece-collections-dialog');
  if (!dialog) return;
  document.querySelector('#piece-collections-open')?.addEventListener('click', openPieceCollectionsDialog);
  document.querySelector('#dock-piece-collections-open')?.addEventListener('click', openPieceCollectionsDialog);
  document.querySelector('#piece-collections-close')?.addEventListener('click', () => dialog.close());
  document.querySelector('#piece-collections-done')?.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => updateFeaturedPreview());
  document.querySelector('#piece-collection-search')?.addEventListener('input', (event) => {
    pieceCollectionFilters.query = event.target.value.trim().toLowerCase();
    applyPieceCollectionFilters();
  });
  renderPieceCollectionCategoryButtons();
}
function populateBoardThemeOptions() {
  const categories = new Map();
  for (const style of visualStyles) {
    if (!categories.has(style.category)) categories.set(style.category, []);
    categories.get(style.category).push(style);
  }
  for (const select of [boardThemeSelect, document.querySelector('#dock-board-theme')]) {
    if (!select) continue;
    select.replaceChildren();
    for (const [category, styles] of categories) {
      const group = document.createElement('optgroup');
      group.label = category;
      for (const style of styles) {
        const option = document.createElement('option');
        option.value = style.id;
        option.textContent = style.name;
        group.append(option);
      }
      select.append(group);
    }
  }
}
function applyBoardStyle(styleId) {
  const style = findVisualStyle(styleId);
  const activeCollection = selectedPieceCollection();
  document.body.dataset.boardTheme = style.id;
  document.body.dataset.boardTexture = style.texture || 'none';
  document.body.dataset.pieceSet = pieceSetSelect?.value || 'supplied';
  document.body.dataset.pieceStyle = activeCollection?.id || 'supplied';
  document.body.style.setProperty('--light-square', style.light);
  document.body.style.setProperty('--dark-square', style.dark);
  document.body.style.setProperty('--board-frame', style.frame);
  // Board themes only change the board. Piece artwork keeps its own colors.
  document.body.style.setProperty('--piece-white-filter', 'none');
  document.body.style.setProperty('--piece-black-filter', 'none');
}
populateBoardThemeOptions();
populatePieceSetOptions();
initPieceCollectionsUi();
updatePieceCollectionSummary();
boardThemeSelect.addEventListener('change', () => applyBoardStyle(boardThemeSelect.value));
boardThemeSelect.addEventListener('change', () => {
  document.body.dataset.boardTheme = boardThemeSelect.value;
  applyBoardStyle(boardThemeSelect.value);
  savePreferences();
  if (pieceSetSelect.value === 'auto') {
    renderBoard();
    renderCapturedPieces();
  }
  updatePieceCollectionSummary();
  const dialog = document.querySelector('#piece-collections-dialog');
  if (dialog?.open) {
    renderPieceCollectionCards();
    updateFeaturedPreview();
  }
});
interfaceThemeSelect.addEventListener('change', () => {
  document.body.dataset.interfaceTheme = interfaceThemeSelect.value;
  savePreferences();
});
pieceSetSelect.addEventListener('change', () => {
  applyBoardStyle(boardThemeSelect.value);
  savePreferences();
  renderBoard();
  renderCapturedPieces();
  updatePieceCollectionSummary();
  const dialog = document.querySelector('#piece-collections-dialog');
  if (dialog?.open) {
    updatePieceCollectionCardStates();
    updateFeaturedPreview();
  }
});
soundToggle.addEventListener('change', () => {
  if (!soundToggle.checked) stopActiveSound();
  savePreferences();
});
function applyHiddenPanels() {
  document.body.classList.toggle('hide-opponent-card', hiddenPanels.opponentCard);
  document.body.classList.toggle('hide-move-list', hiddenPanels.moveList);
  document.body.classList.toggle('hide-insights', hiddenPanels.insights);
  document.body.classList.toggle('hide-panel-footer', hiddenPanels.panelFooter);
  if (autoFitBoard) fitBoardToWindow(false);
}

function applyBoardMaxWidth(percent) {
  document.querySelector('#game-page').style.setProperty('--board-max-width', `${(660 * percent) / 100}px`);
}

function setBoardSizeValue(percent) {
  const numeric = Number(percent);
  boardSizePercent = Math.min(200, Math.max(35, Math.round((Number.isFinite(numeric) ? numeric : 100) / 5) * 5));
  applyBoardMaxWidth(boardSizePercent);
  const range = document.querySelector('#board-size-range');
  if (range) range.value = String(boardSizePercent);
  const output = document.querySelector('#board-size-output');
  if (output) output.value = `${boardSizePercent}%`;
}

function fitBoardToWindow(save = true) {
  const playArea = document.querySelector('#game');
  const frame = playArea.querySelector('.board-frame');
  if (!frame || !playArea.clientWidth || !frame.offsetHeight) return;
  let best = 35;
  for (let percent = 200; percent >= 35; percent -= 5) {
    applyBoardMaxWidth(percent);
    const rect = playArea.getBoundingClientRect();
    const fitsWidth = document.documentElement.scrollWidth <= window.innerWidth + 1;
    const fitsHeight = rect.bottom + window.scrollY <= window.innerHeight + 1;
    if (fitsWidth && fitsHeight) {
      best = percent;
      break;
    }
  }
  setBoardSizeValue(best);
  if (save) savePreferences();
}

const displayPanelInputs = {
  opponentCard: '#show-opponent-card',
  moveList: '#show-move-list',
  insights: '#show-opening-insights',
  panelFooter: '#show-panel-footer',
};

function renderDisplaySettings() {
  for (const [key, selector] of Object.entries(displayPanelInputs)) {
    document.querySelector(selector).checked = !hiddenPanels[key];
  }
  if (autoFitBoard) fitBoardToWindow(false);
  document.querySelector('#board-size-range').value = String(boardSizePercent);
  document.querySelector('#board-size-output').value = `${boardSizePercent}%`;
  document.querySelector('#auto-fit-board').checked = autoFitBoard;
}

document.querySelector('#display-settings-open').addEventListener('click', () => {
  renderDisplaySettings();
  displaySettingsDialog.showModal();
});
document.querySelector('#close-display-settings').addEventListener('click', () => displaySettingsDialog.close());
document.querySelector('#display-settings-done').addEventListener('click', () => displaySettingsDialog.close());
for (const [key, selector] of Object.entries(displayPanelInputs)) {
  document.querySelector(selector).addEventListener('change', (event) => {
    hiddenPanels[key] = !event.target.checked;
    applyHiddenPanels();
    savePreferences();
  });
}
document.querySelector('#board-size-range').addEventListener('input', (event) => {
  autoFitBoard = false;
  document.querySelector('#auto-fit-board').checked = false;
  setBoardSizeValue(Number(event.target.value));
  savePreferences();
});
document.querySelector('#fit-board-now').addEventListener('click', () => {
  autoFitBoard = false;
  document.querySelector('#auto-fit-board').checked = false;
  fitBoardToWindow();
});
document.querySelector('#reset-board-size').addEventListener('click', () => {
  autoFitBoard = false;
  document.querySelector('#auto-fit-board').checked = false;
  setBoardSizeValue(100);
  savePreferences();
});
document.querySelector('#auto-fit-board').addEventListener('change', (event) => {
  autoFitBoard = event.target.checked;
  if (autoFitBoard) fitBoardToWindow(false);
  savePreferences();
});
window.addEventListener('resize', () => {
  if (!autoFitBoard) return;
  if (boardFitFrame !== null) cancelAnimationFrame(boardFitFrame);
  boardFitFrame = requestAnimationFrame(() => {
    boardFitFrame = null;
    fitBoardToWindow(false);
  });
});
document.querySelector('#sound-settings-open').addEventListener('click', () => {
  renderSoundSettings();
  soundSettingsDialog.showModal();
});
document.querySelector('#close-sound-settings').addEventListener('click', () => soundSettingsDialog.close());
document.querySelector('#sound-settings-done').addEventListener('click', () => soundSettingsDialog.close());
document.querySelector('#sound-mute').addEventListener('change', (event) => {
  audioSettings.muted = event.target.checked;
  if (audioSettings.muted) stopActiveSound();
  savePreferences();
});
document.querySelector('#master-volume').addEventListener('input', (event) => {
  audioSettings.masterVolume = Number(event.target.value) / 100;
  document.querySelector('#master-volume-output').value = `${event.target.value}%`;
  savePreferences();
});
document.querySelector('#effects-volume').addEventListener('input', (event) => {
  audioSettings.effectsVolume = Number(event.target.value) / 100;
  document.querySelector('#effects-volume-output').value = `${event.target.value}%`;
  savePreferences();
});
document.querySelector('#sound-event-list').addEventListener('change', (event) => {
  const id = event.target.dataset.soundEvent;
  if (!id) return;
  audioSettings.events[id] = event.target.checked;
  savePreferences();
});
document.querySelector('#sound-event-list').addEventListener('click', (event) => {
  const preview = event.target.closest('[data-sound-preview]');
  if (!preview) return;
  playSound(preview.dataset.soundPreview, true);
});

function unlockAudio() {
  audioUnlocked = true;
  document.querySelector('#sound-status').textContent = 'Audio enabled. Preview an available sound or continue your game.';
}
document.addEventListener('pointerdown', unlockAudio, { once: true });
document.addEventListener('keydown', unlockAudio, { once: true });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    stopActiveSound();
    if (!onlineMode && !onlineSpectating && activeBotSessionId) persistActiveBotSession();
  }
});
window.addEventListener('pagehide', () => {
  stopActiveSound();
  if (!onlineMode && !onlineSpectating && activeBotSessionId) persistActiveBotSession();
});
window.addEventListener('beforeunload', (event) => {
  if (!onlineMode || !onlineRoomCode) return;
  event.preventDefault();
  event.returnValue = '';
});

function showMessage(title, text) {
  document.querySelector('#message-title').textContent = title;
  document.querySelector('#message-text').textContent = text;
  messageDialog.showModal();
}

document.querySelector('#online-open').addEventListener('click', () => {
  openOnlineDialog('friends');
});
document.querySelector('#online-close').addEventListener('click', () => onlineDialog.close());
document.querySelector('#account-close').addEventListener('click', () => accountDialog.close());
document.querySelector('#online-continue').addEventListener('click', () => {
  accountDialog.close();
  openOnlineDialog('friends');
});
document.querySelector('#online-go-account').addEventListener('click', () => {
  onlineDialog.close();
  openAccountDialog('signin');
});
document.querySelector('#profiles-back').addEventListener('click', () => navigateToAppPage());
document.querySelector('#profile-back-to-community').addEventListener('click', () => navigateToAppPage('profiles'));
document.querySelector('#community-member-search').addEventListener('submit', (event) => {
  event.preventDefault();
  loadCommunityMembers();
});
document.querySelector('#community-members-refresh').addEventListener('click', loadCommunityMembers);
document.querySelector('#profile-search-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const username = document.querySelector('#profile-search-input').value.trim();
  if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) {
    document.querySelector('#profile-card').hidden = true;
    document.querySelector('#profile-status').textContent = 'Usernames must be 3–20 letters, numbers, or underscores.';
    return;
  }
  openPlayerProfile(username);
});
populateCountryOptions();
document.querySelector('#profile-country-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const status = document.querySelector('#profile-status');
  const countryCode = document.querySelector('#profile-country-select').value;
  if (!countryCode) {
    status.textContent = 'Choose a country or region first.';
    return;
  }
  const button = event.currentTarget.querySelector('button[type="submit"]');
  button.disabled = true;
  status.textContent = 'Saving your profile…';
  try {
    await updateOwnProfile({
      countryCode,
      bio: document.querySelector('#profile-bio-input').value.trim(),
      ...(pendingAvatarData !== null ? { avatarData: pendingAvatarData } : {}),
    });
    pendingAvatarData = null;
    await loadPlayerProfile();
  } catch (error) {
    console.error('Could not update profile:', error);
    status.textContent = error.message || 'Could not save your profile.';
  } finally {
    button.disabled = false;
  }
});
document.querySelector('#profile-avatar-file').addEventListener('change', async (event) => {
  const [file] = event.currentTarget.files || [];
  if (!file) return;
  const note = document.querySelector('#profile-avatar-note');
  note.textContent = 'Preparing image…';
  try {
    pendingAvatarData = await compressProfileImage(file);
    const image = document.querySelector('#profile-avatar-image');
    image.src = pendingAvatarData;
    image.hidden = false;
    note.textContent = 'Image ready. Save profile to publish it.';
  } catch (error) {
    console.error('Could not prepare profile image:', error);
    note.textContent = error.message || 'Could not prepare this image.';
    event.currentTarget.value = '';
  }
});
document.querySelector('#profile-avatar-remove').addEventListener('click', () => {
  pendingAvatarData = '';
  const image = document.querySelector('#profile-avatar-image');
  image.removeAttribute('src');
  image.hidden = true;
  document.querySelector('#profile-avatar-note').textContent = 'Profile picture will be removed when you save.';
});
document.querySelector('#profile-add-friend').addEventListener('click', async () => {
  if (!currentViewedProfile?.username) return;
  if (!authSession?.access_token) {
    openAccountDialog('signin');
    return;
  }
  const status = document.querySelector('#profile-status');
  if (isCurrentUserProfile(currentViewedProfile)) {
    status.textContent = 'You cannot add yourself as a friend.';
    renderProfileActions(currentViewedProfile, true);
    return;
  }
  const incoming = socialOverview.incomingRequests.find((request) => (
    request.username.toLowerCase() === currentViewedProfile.username.toLowerCase()
  ));
  const alreadyFriend = socialOverview.friends.some((friend) => (
    (currentViewedProfile.id && friend.id === currentViewedProfile.id)
    || friend.username.toLowerCase() === currentViewedProfile.username.toLowerCase()
  ));
  if (!incoming && alreadyFriend) {
    renderProfileActions(currentViewedProfile, false);
    status.textContent = `You are already friends with @${currentViewedProfile.username}.`;
    return;
  }
  status.textContent = incoming ? 'Accepting friend request…' : 'Sending friend request…';
  try {
    let result = { status: 'accepted' };
    if (incoming) {
      await requestSocialApi('/social/friends/respond', 'POST', { requestId: incoming.id, accept: true });
    } else {
      result = await requestSocialApi('/social/friends/request', 'POST', { username: currentViewedProfile.username });
    }
    await refreshSocialOverview();
    renderProfileActions(currentViewedProfile, false);
    status.textContent = incoming || result.status === 'accepted'
      ? `You are now friends with @${currentViewedProfile.username}.`
      : result.status === 'already_friends'
        ? `You are already friends with @${currentViewedProfile.username}.`
        : result.status === 'incoming'
          ? `@${currentViewedProfile.username} already sent you a request. Open Friends → Requests to accept it.`
          : result.status === 'pending'
            ? `A friend request to @${currentViewedProfile.username} is already pending.`
            : `Friend request sent to @${currentViewedProfile.username}.`;
  } catch (error) {
    console.error('Could not update profile friendship:', error);
    status.textContent = error.message || 'Could not update friend request.';
  }
});
document.querySelector('#profile-block').addEventListener('click', async () => {
  if (!currentViewedProfile?.username) return;
  if (!authSession?.access_token) {
    openAccountDialog('signin');
    return;
  }
  if (isCurrentUserProfile(currentViewedProfile)) {
    document.querySelector('#profile-status').textContent = 'You cannot block yourself.';
    renderProfileActions(currentViewedProfile, true);
    return;
  }
  const blocked = socialOverview.blockedUsers.some((entry) => entry.id === currentViewedProfile.id);
  const action = blocked ? 'unblock' : 'block';
  if (!window.confirm(`${blocked ? 'Unblock' : 'Block'} @${currentViewedProfile.username}?`)) return;
  const status = document.querySelector('#profile-status');
  status.textContent = `${blocked ? 'Unblocking' : 'Blocking'} player…`;
  try {
    await requestSocialApi('/social/blocks', 'POST', {
      username: currentViewedProfile.username,
      block: !blocked,
    });
    await refreshSocialOverview();
    renderProfileActions(currentViewedProfile, false);
    status.textContent = blocked
      ? `@${currentViewedProfile.username} was unblocked.`
      : `@${currentViewedProfile.username} was blocked and removed from your friends.`;
  } catch (error) {
    console.error('Could not update blocked players:', error);
    status.textContent = error.message || 'Could not update the block.';
  }
});
document.querySelector('#profile-challenge').addEventListener('click', challengeProfilePlayer);
document.querySelector('#challenge-close').addEventListener('click', () => {
  profileChallengeUsername = '';
  document.querySelector('#challenge-dialog').close();
});
document.querySelector('#challenge-play-now').addEventListener('click', () => {
  if (!profileChallengeUsername) return;
  const username = profileChallengeUsername;
  document.querySelector('#challenge-dialog').close();
  document.querySelector('#online-status').textContent =
    `Create a private lobby to challenge @${username}. Their inbox will receive the join invitation.`;
  openOnlineDialog('friends');
});
document.querySelector('#challenge-schedule-toggle').addEventListener('click', () => {
  const form = document.querySelector('#challenge-schedule-form');
  form.hidden = false;
  const dateInput = document.querySelector('#challenge-scheduled-at');
  const minDate = new Date(Date.now() + 60_000 - new Date().getTimezoneOffset() * 60_000);
  dateInput.min = minDate.toISOString().slice(0, 16);
  dateInput.focus();
});
document.querySelector('#challenge-schedule-form').addEventListener('submit', sendScheduledProfileChallenge);
document.querySelector('#history-close').addEventListener('click', () => document.querySelector('#history-dialog').close());
document.querySelector('#history-dialog').addEventListener('close', closeHistoryReplay);
document.querySelector('#history-replay-close').addEventListener('click', closeHistoryReplay);
document.querySelector('#history-replay-first').addEventListener('click', () => setHistoryReplayPosition(0));
document.querySelector('#history-replay-previous').addEventListener('click', () => setHistoryReplayPosition(historyReplayIndex - 1));
document.querySelector('#history-replay-next').addEventListener('click', () => setHistoryReplayPosition(historyReplayIndex + 1));
document.querySelector('#history-replay-last').addEventListener('click', () => setHistoryReplayPosition(historyReplayMoves.length));
document.querySelector('#history-replay-play').addEventListener('click', playHistoryReplay);
document.querySelector('#history-replay-seek').addEventListener('input', (event) => {
  setHistoryReplayPosition(Number(event.currentTarget.value));
});
document.querySelector('#history-replay-speed').addEventListener('change', () => {
  if (historyReplayTimer === null) return;
  stopHistoryReplay();
  playHistoryReplay();
});
document.querySelector('#history-replay-flip').addEventListener('click', () => {
  historyReplayFlipped = !historyReplayFlipped;
  renderHistoryReplayBoard();
});
document.querySelectorAll('[data-history-kind]').forEach((button) => {
  button.addEventListener('click', () => void loadGameHistory(button.dataset.historyKind));
});
document.querySelector('#history-signin').addEventListener('click', () => openAccountDialog('signin'));
document.querySelector('#dock-country-save').addEventListener('click', async () => {
  const countryCode = document.querySelector('#dock-country-select').value;
  const status = document.querySelector('#dock-country-status');
  if (!countryCode) {
    status.textContent = 'Choose a country or region first.';
    return;
  }
  const button = document.querySelector('#dock-country-save');
  button.disabled = true;
  status.textContent = 'Saving country and flag…';
  try {
    await updateOwnProfile({ countryCode });
    status.textContent = 'Country flag saved to your public profile.';
    if (new URLSearchParams(location.search).get('page') === 'profiles'
      && !new URLSearchParams(location.search).has('username')) {
      await loadPlayerProfile();
    }
  } catch (error) {
    console.error('Could not save profile country:', error);
    status.textContent = error.message || 'Could not save your country.';
  } finally {
    button.disabled = false;
  }
});
document.querySelectorAll('[data-social-panel]').forEach((button) => {
  button.addEventListener('click', () => openSocialPanel(button.dataset.socialPanel));
});
document.querySelector('#social-panel-close').addEventListener('click', closeSocialPanel);
document.querySelector('#announcements-close').addEventListener('click', () => {
  document.querySelector('#announcements-dialog').close();
});
document.querySelector('#announcements-done').addEventListener('click', () => {
  document.querySelector('#announcements-dialog').close();
});
document.querySelector('#announcement-popup-close').addEventListener('click', dismissAnnouncementPopup);
document.querySelector('#announcement-popup-dismiss').addEventListener('click', dismissAnnouncementPopup);
document.querySelector('#announcement-popup-dialog').addEventListener('cancel', markAnnouncementsSeen);
document.querySelector('#announcement-popup-all').addEventListener('click', () => {
  dismissAnnouncementPopup();
  openAnnouncementsDialog();
});
document.querySelector('#social-refresh').addEventListener('click', refreshSocialPanel);
document.querySelector('#social-signin').addEventListener('click', () => openAccountDialog('signin'));
document.querySelector('#friend-request-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const input = document.querySelector('#friend-request-username');
  const username = input.value.trim();
  if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) {
    document.querySelector('#social-panel-status').textContent =
      'Usernames must be 3–20 letters, numbers, or underscores.';
    return;
  }
  sendFriendRequest(username).then(() => { input.value = ''; });
});
document.querySelectorAll('[data-friends-tab]').forEach((button) => {
  button.addEventListener('click', () => selectSocialFriendsTab(button.dataset.friendsTab));
});
document.querySelector('#social-conversation-back').addEventListener('click', () => {
  activeSocialConversation = null;
  document.querySelector('#social-conversation').hidden = true;
  document.querySelector('#social-conversation-list').hidden = false;
});
document.querySelector('#social-compose-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!activeSocialConversation) return;
  const input = document.querySelector('#social-message-input');
  const text = input.value.trim();
  if (!text || text.length > 1000) return;
  const sendButton = event.currentTarget.querySelector('button');
  sendButton.disabled = true;
  try {
    await requestSocialApi('/social/messages', 'POST', {
      username: activeSocialConversation.username,
      text,
    });
    input.value = '';
    await loadSocialMessages(activeSocialConversation);
  } catch (error) {
    console.error('Could not send direct message:', error);
    document.querySelector('#social-panel-status').textContent = error.message || 'Could not send your message.';
  } finally {
    sendButton.disabled = false;
    input.focus();
  }
});
document.querySelector('#dock-board-theme').addEventListener('change', (event) => {
  boardThemeSelect.value = event.target.value;
  boardThemeSelect.dispatchEvent(new Event('change', { bubbles: true }));
});
document.querySelector('#dock-piece-set').addEventListener('change', (event) => {
  pieceSetSelect.value = event.target.value;
  pieceSetSelect.dispatchEvent(new Event('change', { bubbles: true }));
});
document.querySelector('#dock-interface-theme').addEventListener('change', (event) => {
  interfaceThemeSelect.value = event.target.value;
  interfaceThemeSelect.dispatchEvent(new Event('change', { bubbles: true }));
});
document.querySelector('#dock-sound-toggle').addEventListener('change', (event) => {
  soundToggle.checked = event.target.checked;
  soundToggle.dispatchEvent(new Event('change', { bubbles: true }));
});
document.querySelector('#social-sound-settings').addEventListener('click', () => {
  renderSoundSettings();
  soundSettingsDialog.showModal();
});
document.querySelector('#social-account-settings').addEventListener('click', () => {
  openAccountDialog('signin');
});
setInterval(() => {
  if (!socialPanel.hidden && activeSocialPanel !== 'settings' && authSession?.access_token) {
    refreshSocialPanel();
  }
}, 30_000);
window.addEventListener('popstate', renderAppPage);
document.querySelector('#online-leave-game').addEventListener('click', () => onlineLeaveDialog.showModal());
document.querySelector('#online-leave-cancel').addEventListener('click', () => onlineLeaveDialog.close());
document.querySelector('#online-leave-confirm').addEventListener('click', disconnectOnlineGame);
document.querySelector('#online-return-main').addEventListener('click', disconnectOnlineGame);
document.querySelector('#online-wait-reconnect').addEventListener('click', () => onlineOpponentLeftDialog.close());
document.querySelector('#online-friends-tab').addEventListener('click', () => selectOnlineTab('friends'));
document.querySelector('#online-public-tab').addEventListener('click', () => selectOnlineTab('public'));
document.querySelector('#online-host').addEventListener('click', () => connectToOnlineRoom('create'));
document.querySelector('#online-create-public').addEventListener('click', () => connectToOnlineRoom('create-public'));
document.querySelector('#online-refresh-rooms').addEventListener('click', requestPublicRooms);
document.querySelector('#online-join').addEventListener('click', () => connectToOnlineRoom('join'));
document.querySelector('#online-watch').addEventListener('click', () => connectToOnlineRoom('watch'));
document.querySelector('#online-disconnect').addEventListener('click', () => {
  if (onlineMode) onlineLeaveDialog.showModal();
  else onlineDialog.close();
});
for (const channel of ['player', 'spectator']) {
  document.querySelector(`#online-${channel}-chat-form`).addEventListener('submit', (event) => {
    event.preventDefault();
    const input = document.querySelector(`#online-${channel}-chat-input`);
    const text = input.value.trim();
    if (!text) return;
    if (!onlineMode || !onlineRoomCode || onlineSocket?.readyState !== WebSocket.OPEN) {
      updateOnlineStatus('Connect to a room before sending a chat message.');
      return;
    }
    onlineSocket.send(JSON.stringify({ type: 'chat-send', text }));
    input.value = '';
  });
}
document.querySelector('#online-auth-submit').addEventListener('click', submitOnlineAuth);
document.querySelector('#online-auth-reset').addEventListener('click', requestPasswordReset);
document.querySelector('#online-auth-mode').addEventListener('click', () => {
  authMode = authMode === 'signup' ? 'signin' : 'signup';
  document.querySelector('#online-account-password').setAttribute(
    'autocomplete',
    authMode === 'signup' ? 'new-password' : 'current-password',
  );
  updateAccountUI(authMode === 'signup'
    ? 'Create an account. We will email you a confirmation link to verify your address.'
    : 'Sign in with your email or username and password.');
});
document.querySelector('#online-auth-signout').addEventListener('click', signOutOnlineAccount);
for (const field of ['#online-username', '#online-email', '#online-account-password', '#online-recovery-code']) {
  document.querySelector(field).addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !document.querySelector('#online-auth-submit').hidden) submitOnlineAuth();
  });
}
document.querySelector('#online-password-enabled').addEventListener('change', (event) => {
  const passwordField = document.querySelector('#online-lobby-password-field');
  passwordField.hidden = !event.currentTarget.checked;
  document.querySelector('#online-lobby-password').required = event.currentTarget.checked;
});
onlineDialog.addEventListener('close', () => {
  if (publicRoomsTimer) clearInterval(publicRoomsTimer);
  publicRoomsTimer = null;
});
onlineDialog.addEventListener('toggle', () => {
  if (!onlineDialog.open || publicRoomsTimer) return;
  publicRoomsTimer = setInterval(() => {
    if (!document.querySelector('#online-public-panel').hidden) requestPublicRooms();
  }, 15_000);
});
document.querySelector('#online-copy-code').addEventListener('click', async () => {
  if (!onlineRoomCode) return;
  try {
    await navigator.clipboard.writeText(onlineRoomCode);
    updateOnlineStatus('Invite code copied. Send it to your opponent.');
  } catch (error) {
    console.error('Could not copy the online invite code:', error);
    updateOnlineStatus(`Invite code: ${onlineRoomCode}. Select and copy it manually.`);
  }
});
if (!onlineServerUrl && !['localhost', '127.0.0.1', '::1'].includes(location.hostname)) {
  updateOnlineStatus('The owner has not connected the online server yet.');
}
async function sendOnlineChallengeFromDialog() {
  const input = document.querySelector('#online-challenge-username');
  const username = input?.value.trim() || '';
  if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) {
    updateOnlineStatus('Enter an opponent username with 3–20 letters, numbers, or underscores.');
    input?.focus();
    return;
  }
  if (isCurrentUserUsername(username)) {
    updateOnlineStatus('You cannot challenge yourself.');
    return;
  }
  if (!authSession?.access_token) {
    openAccountDialog('signin');
    return;
  }
  const lobbyInput = document.querySelector('#online-lobby-name');
  if (!lobbyInput.value.trim()) lobbyInput.value = `Challenge vs ${username}`.slice(0, 40);
  profileChallengeUsername = username;
  await connectToOnlineRoom('create');
}

function refreshNotificationDropdown() {
  const dropdown = document.querySelector('#notification-dropdown');
  const bell = document.querySelector('#notification-bell');
  if (!dropdown || !bell) return;
  const open = !dropdown.hidden;
  const sidebarOpen = open && dropdown.dataset.placement === 'sidebar';
  bell.setAttribute('aria-expanded', String(open && !sidebarOpen));
  const dockButton = document.querySelector('[data-social-panel="notifications"]');
  if (dockButton) dockButton.setAttribute('aria-expanded', String(sidebarOpen));
}
function closeNotificationPanel() {
  const dropdown = document.querySelector('#notification-dropdown');
  if (!dropdown) return;
  dropdown.hidden = true;
  dropdown.dataset.placement = 'topbar';
  refreshNotificationDropdown();
}
function openNotificationPanel(placement = 'topbar') {
  const dropdown = document.querySelector('#notification-dropdown');
  if (!dropdown) return;
  const targetPlacement = placement === 'sidebar' ? 'sidebar' : 'topbar';
  if (!dropdown.hidden && dropdown.dataset.placement === targetPlacement) {
    closeNotificationPanel();
    return;
  }
  if (targetPlacement === 'sidebar') closeSocialPanel();
  else closeSocialPanel();
  dropdown.dataset.placement = targetPlacement;
  dropdown.hidden = false;
  refreshNotificationDropdown();
  renderNotificationPanels();
  ensureNotificationRealtime();
  void syncNotificationCenter();
}

let hubRefreshBusy = false;
async function refreshOnlineHub() {
  if (!authSession?.access_token || document.hidden || hubRefreshBusy) return;
  hubRefreshBusy = true;
  try {
    await syncNotificationCenter();
    if (!document.querySelector('#my-games-page')?.hidden) {
      await refreshServerOnlineGames();
      renderMyGamesPage();
    }
  } catch (error) {
    console.warn('Could not refresh online game hub:', error);
  } finally {
    hubRefreshBusy = false;
  }
}

document.querySelector('#sidebar-my-games')?.addEventListener('click', () => openMyGamesPage('active'));
document.querySelector('#sidebar-challenges')?.addEventListener('click', () => openChallengesPage('received'));
document.querySelectorAll('[data-my-games-tab]').forEach((button) => {
  button.addEventListener('click', () => {
    myGamesTab = button.dataset.myGamesTab;
    renderMyGamesPage();
  });
});
document.querySelectorAll('[data-challenges-tab]').forEach((button) => {
  button.addEventListener('click', () => {
    challengesTab = button.dataset.challengesTab;
    renderChallengesPage();
  });
});
document.querySelectorAll('[data-my-games-filter]').forEach((button) => {
  button.addEventListener('click', () => {
    myGamesFilter = ['all', 'online', 'bot'].includes(button.dataset.myGamesFilter) ? button.dataset.myGamesFilter : 'all';
    renderMyGamesPage();
  });
});
document.querySelector('#my-games-back')?.addEventListener('click', () => {
  closeMyGamesPage();
  if (new URLSearchParams(location.search).has('page')) {
    history.replaceState(null, '', location.pathname);
  }
});
document.querySelector('#my-games-new-challenge')?.addEventListener('click', () => openOnlineDialog('friends'));
document.querySelector('#my-games-open-challenges')?.addEventListener('click', () => openChallengesPage('received'));
document.querySelector('#challenges-new-challenge')?.addEventListener('click', () => openOnlineDialog('friends'));
document.querySelector('#challenges-open-my-games')?.addEventListener('click', () => openMyGamesPage('active'));
document.querySelector('#challenges-back')?.addEventListener('click', () => {
  closeChallengesPage();
  if (new URLSearchParams(location.search).has('page')) history.replaceState(null, '', location.pathname);
});
document.querySelector('#notification-bell')?.addEventListener('click', () => openNotificationPanel('topbar'));
document.querySelector('#notification-dropdown-close')?.addEventListener('click', closeNotificationPanel);
document.querySelector('#notification-mark-all')?.addEventListener('click', () => { void markAllNotificationsRead(); });
document.querySelector('#notification-view-challenges')?.addEventListener('click', () => {
  closeNotificationPanel();
  openChallengesPage('received');
});
document.querySelector('#notification-view-all')?.addEventListener('click', () => {
  closeNotificationPanel();
  openMyGamesPage('active');
});
document.addEventListener('click', (event) => {
  const dropdown = document.querySelector('#notification-dropdown');
  if (!dropdown || dropdown.hidden) return;
  if (event.target.closest('#notification-dropdown') || event.target.closest('#notification-bell') || event.target.closest('[data-social-panel="notifications"]')) return;
  closeNotificationPanel();
});
document.querySelector('#challenge-popup-hide')?.addEventListener('click', hideChallengePopup);
document.querySelector('#online-challenge-send')?.addEventListener('click', () => void sendOnlineChallengeFromDialog());
playColorSelect?.addEventListener('change', updateOnlineChallengeSummary);
timeControlSelect?.addEventListener('change', updateOnlineChallengeSummary);
setInterval(() => void refreshOnlineHub(), 8000);
window.addEventListener('focus', () => void refreshOnlineHub());
window.addEventListener('online', () => {
  ensureNotificationRealtime();
  void refreshOnlineHub();
});
window.addEventListener('beforeunload', stopNotificationRealtime);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) void refreshOnlineHub();
});

initializeAuthSession();
renderAppPage();
updateMyGamesBadge();
renderTopbarNotifications();
try {
  const savedRoomCode = localStorage.getItem(onlineRoomStorageKey);
  if (savedRoomCode && /^[A-Z0-9]{6}$/.test(savedRoomCode)) {
    document.querySelector('#online-room-code').value = savedRoomCode;
  }
} catch (error) {
  console.error('Could not restore the saved online invite code:', error);
}
document.querySelector('#resign').addEventListener('click', () => {
  if (onlineSpectating || gameResult || isGameOver() || resignationPending) return;
  resignConfirmDialog.showModal();
});

document.querySelector('#resign-cancel').addEventListener('click', () => resignConfirmDialog.close());
document.querySelector('#resign-confirm').addEventListener('click', () => {
  if (resignationPending || gameResult || isGameOver()) {
    resignConfirmDialog.close();
    return;
  }
  resignationPending = true;
  resignConfirmDialog.close();
  if (onlineMode) {
    if (!onlineReady || onlineSocket?.readyState !== WebSocket.OPEN) {
      resignationPending = false;
      updateOnlineStatus('The room is not connected. Reconnect before resigning.');
      return;
    }
    onlineSocket.send(JSON.stringify({ type: 'resign' }));
    updateOnlineStatus('Resigning… waiting for the room server.');
    return;
  }
  resignationPending = false;
  markGameResult('defeat', 0, 'resignation');
  gameMessage.textContent = 'You resigned. The opponent wins.';
  renderBoard();
});

document.querySelector('#game-over-rematch').addEventListener('click', () => {
  const button = document.querySelector('#game-over-rematch');
  if (incomingRematchOffer) {
    if (!rematchOfferDialog.open) rematchOfferDialog.showModal();
    return;
  }
  if (!onlineMode) {
    gameOverDialog.close();
    startNewGame();
    return;
  }
  if (!onlineReady || onlineSocket?.readyState !== WebSocket.OPEN || !currentOnlineGameId) {
    setGameOverStatus('The room is disconnected. Reconnect before requesting a rematch.');
    return;
  }
  if (pendingRematchRequestId) {
    onlineSocket.send(JSON.stringify({
      type: 'rematch-cancel',
      gameId: currentOnlineGameId,
      requestId: pendingRematchRequestId,
    }));
    button.disabled = true;
    return;
  }
  if (rematchRequestPending) return;
  rematchRequestPending = true;
  button.disabled = true;
  button.textContent = 'Sending…';
  setGameOverStatus('Sending rematch request...');
  rematchRequestTimeout = window.setTimeout(() => {
    if (!rematchRequestPending) return;
    rematchRequestPending = false;
    rematchRequestTimeout = null;
    button.disabled = false;
    button.textContent = 'Rematch';
    setGameOverStatus('The server did not confirm the rematch request. Check your connection and try again.');
  }, 12_000);
  onlineSocket.send(JSON.stringify({ type: 'rematch-request', gameId: currentOnlineGameId }));
});

document.querySelector('#game-over-menu').addEventListener('click', () => {
  gameOverDialog.close();
  document.querySelector('#game-over-dock').hidden = true;
  if (onlineMode) {
    if (onlineSocket?.readyState === WebSocket.OPEN) {
      onlineSocket.send(JSON.stringify({ type: 'leave-room' }));
    }
    finishDisconnectOnlineGame(onlineSocket, true);
  } else {
    document.querySelector('#menu-toggle').click();
  }
});

document.querySelector('#game-over-close').addEventListener('click', () => {
  gameOverDialog.close();
});

document.querySelector('#game-over-dock-results').addEventListener('click', () => {
  if (!gameResult) return;
  if (!gameOverDialog.open) gameOverDialog.showModal();
});

document.querySelector('#game-over-dock-rematch').addEventListener('click', () => {
  if (!gameResult) return;
  if (incomingRematchOffer) {
    setRematchOfferBubble(false);
    if (!rematchOfferDialog.open) rematchOfferDialog.showModal();
    return;
  }
  if (!onlineMode) {
    startNewGame();
    return;
  }
  if (!gameOverDialog.open) gameOverDialog.showModal();
  document.querySelector('#game-over-rematch').click();
});

document.querySelector('#game-over-dock-menu').addEventListener('click', () => {
  document.querySelector('#game-over-menu').click();
});

document.querySelector('#rematch-offer-bubble').addEventListener('click', () => {
  if (!pendingRematchRequestId || onlineSocket?.readyState !== WebSocket.OPEN) return;
  setRematchOfferBubble(false);
  if (!rematchOfferDialog.open) rematchOfferDialog.showModal();
});

document.querySelector('#rematch-offer-later').addEventListener('click', () => {
  if (rematchOfferDialog.open) rematchOfferDialog.close();
  setRematchOfferBubble(Boolean(pendingRematchRequestId));
});

document.querySelector('#rematch-accept').addEventListener('click', () => {
  if (!pendingRematchRequestId || !currentOnlineGameId
    || onlineSocket?.readyState !== WebSocket.OPEN) return;
  document.querySelector('#rematch-accept').disabled = true;
  document.querySelector('#rematch-decline').disabled = true;
  onlineSocket.send(JSON.stringify({
    type: 'rematch-response',
    requestId: pendingRematchRequestId,
    gameId: currentOnlineGameId,
    accept: true,
  }));
  setGameOverStatus('Accepting rematch...');
});

document.querySelector('#rematch-decline').addEventListener('click', () => {
  if (!pendingRematchRequestId || !currentOnlineGameId
    || onlineSocket?.readyState !== WebSocket.OPEN) {
    rematchOfferDialog.close();
    return;
  }
  onlineSocket.send(JSON.stringify({
    type: 'rematch-response',
    requestId: pendingRematchRequestId,
    gameId: currentOnlineGameId,
    accept: false,
  }));
});

rematchOfferDialog.addEventListener('cancel', (event) => {
  event.preventDefault();
  rematchOfferDialog.close();
  setRematchOfferBubble(Boolean(pendingRematchRequestId));
});

document.querySelector('#offer-draw').addEventListener('click', () => {
  if (customRules.noDraws || !game.history().length || isGameOver() || gameResult) return;
  if (onlineMode) {
    if (onlineSpectating) return;
    if (onlineSocket?.readyState !== WebSocket.OPEN) {
      updateOnlineStatus('The room server is disconnected. Reconnect before offering a draw.');
      return;
    }
    onlineSocket.send(JSON.stringify({ type: 'offer-draw' }));
    return;
  }
  const materialBalance = game.board().flat().filter(Boolean).reduce((score, piece) => {
    const pieceScore = pieceValues[piece.type] * (piece.color === playerColor ? 1 : -1);
    return score + pieceScore;
  }, 0);
  const accepted = Math.abs(materialBalance) < 150;
  showMessage('Draw offer', accepted ? 'The bot accepts your draw offer.' : 'The bot declines. The game continues.');
  if (accepted) {
    markGameResult('draw', 0.5, 'draw');
    gameMessage.textContent = 'Draw by agreement.';
    renderBoard();
  }
});

function respondToOnlineDrawOffer(accept) {
  if (onlineSocket?.readyState === WebSocket.OPEN) {
    onlineSocket.send(JSON.stringify({ type: 'draw-response', accept }));
  }
  onlineDrawOfferDialog.close();
}

document.querySelector('#online-draw-offer-accept').addEventListener('click', () => {
  respondToOnlineDrawOffer(true);
});
document.querySelector('#online-draw-offer-decline').addEventListener('click', () => {
  respondToOnlineDrawOffer(false);
});
onlineDrawOfferDialog.addEventListener('cancel', (event) => {
  event.preventDefault();
  respondToOnlineDrawOffer(false);
});

document.querySelector('#export-pgn').addEventListener('click', async () => {
  const pgn = game.pgn() || 'No moves have been played yet.';
  const exportField = document.querySelector('#game-export');
  exportField.value = pgn;
  exportField.hidden = false;
  showMessage('Game PGN', pgn);
  try {
    if (navigator.clipboard?.writeText && window.isSecureContext) await navigator.clipboard.writeText(pgn);
  } catch (error) {
    console.error('Could not copy PGN to clipboard:', error);
  }
});

function positionEditorSnapshot() {
  return {
    board: structuredClone(positionEditorBoard),
    pieceIds: structuredClone(positionEditorPieceIds),
    turn: positionEditorTurn,
    castling: positionEditorCastling,
    enPassant: positionEditorEnPassant,
    halfmove: positionEditorHalfmove,
    fullmove: positionEditorFullmove,
  };
}

function savePositionEditorUndo() {
  positionEditorUndo.push(positionEditorSnapshot());
  if (positionEditorUndo.length > 100) positionEditorUndo.shift();
  positionEditorRedo = [];
}

function restorePositionEditorSnapshot(snapshot) {
  positionEditorBoard = structuredClone(snapshot.board);
  positionEditorBoardSize = positionEditorBoard.length;
  positionEditorPieceIds = structuredClone(snapshot.pieceIds ?? {});
  positionEditorTurn = snapshot.turn;
  positionEditorCastling = snapshot.castling;
  positionEditorEnPassant = snapshot.enPassant;
  positionEditorHalfmove = snapshot.halfmove;
  positionEditorFullmove = snapshot.fullmove;
  positionEditorSource = null;
  positionEditorLastValidation = null;
  renderPositionEditor();
}

function positionEditorFen() {
  const parsedHalfmove = Number(document.querySelector('#position-halfmove').value);
  const parsedFullmove = Number(document.querySelector('#position-fullmove').value);
  if (!Number.isInteger(parsedHalfmove) || parsedHalfmove < 0 || parsedHalfmove > 999
    || !Number.isInteger(parsedFullmove) || parsedFullmove < 1 || parsedFullmove > 9999) {
    throw new Error('Halfmove clock must be 0–999 and fullmove number must be 1–9999.');
  }
  positionEditorHalfmove = parsedHalfmove;
  positionEditorFullmove = parsedFullmove;
  positionEditorTurn = document.querySelector('#position-turn').value;
  const editorSize = positionEditorSize();
  const checkedCastling = [...document.querySelectorAll('.position-castling input:checked')]
    .map((input) => input.value).join('');
  positionEditorCastling = editorSize === 8
    ? checkedCastling
    : [...checkedCastling].filter((right) => positionEditorCastlingSupports(right)).join('');
  positionEditorEnPassant = document.querySelector('#position-en-passant').value.trim().toLowerCase();
  if (positionEditorEnPassant && editorSize !== 8) {
    throw new Error('En passant targets are not supported on boards larger than 8×8. Leave the field blank.');
  }
  if (positionEditorEnPassant && !/^[a-h][36]$/.test(positionEditorEnPassant)) {
    throw new Error('En passant must be an empty square on rank 3 or 6, or left blank.');
  }
  return window.OpenboardPositionSetup.createFen(
    positionEditorBoard,
    positionEditorTurn,
    positionEditorCastling,
    positionEditorEnPassant,
    positionEditorHalfmove,
    positionEditorFullmove,
  );
}

function defaultPositionFen(size) {
  if (size === 8) return standardStartingFen;
  return new window.OpenboardLargeChess(size).fen();
}

function positionEditorSize() {
  return positionEditorBoardSize;
}

function boardFileIndex(name) {
  let value = 0;
  for (const character of name) value = value * 26 + character.charCodeAt(0) - 96;
  return value - 1;
}

function boardFileName(file) {
  let value = file + 1;
  let name = '';
  while (value > 0) {
    value -= 1;
    name = String.fromCharCode(97 + (value % 26)) + name;
    value = Math.floor(value / 26);
  }
  return name;
}

function boardSquareIndices(square, size) {
  const match = /^([a-z]+)([1-9]\d*)$/.exec(square);
  if (!match) return null;
  const row = size - Number(match[2]);
  const file = boardFileIndex(match[1]);
  return file >= 0 && file < size && row >= 0 && row < size ? { row, file } : null;
}

function setPositionEditorFen(fen, pieceIds = {}, { allowResize = false } = {}) {
  const decoded = window.OpenboardPositionSetup.decodeFen(fen);
  if (!allowResize && decoded.board.length !== positionEditorSize()) {
    throw new Error(`This FEN has ${decoded.board.length} ranks. Select a ${decoded.board.length}×${decoded.board.length} board in Custom rules before loading it.`);
  }
  positionEditorBoardSize = decoded.board.length;
  positionEditorBoard = decoded.board;
  positionEditorPieceIds = pieceIds && typeof pieceIds === 'object' && !Array.isArray(pieceIds)
    ? structuredClone(pieceIds)
    : {};
  positionEditorTurn = decoded.turn;
  positionEditorCastling = decoded.castling;
  positionEditorEnPassant = decoded.enPassant;
  positionEditorHalfmove = decoded.halfmove;
  positionEditorFullmove = decoded.fullmove;
  positionEditorSource = null;
  positionEditorLastValidation = null;
  renderPositionEditor();
}

function positionEditorIndices(square) {
  return boardSquareIndices(square, positionEditorSize());
}

function positionEditorSquare(row, file) {
  return `${boardFileName(file)}${positionEditorSize() - row}`;
}

function positionEditorCustomPieceAt(square, piece) {
  const isMatchingReplacement = (definition) => definition?.replaces === piece.type
    && (definition.color === 'both' || definition.color === piece.color);
  const explicitId = positionEditorPieceIds[square] ?? piece.customId;
  const explicitDefinition = customRules.customPieces.find((definition) => definition.id === explicitId);
  if (explicitDefinition && (explicitDefinition.studio
    ? explicitDefinition.color === 'both' || explicitDefinition.color === piece.color
    : isMatchingReplacement(explicitDefinition))) return explicitDefinition;
  // A generated preset army lists every custom unit by square; other pieces
  // stay normal pieces in the board editor too.
  if (presetArmyFor(customRules)) return null;
  return customRules.customPieces.find((definition) => !definition.directOnly && isMatchingReplacement(definition));
}

function positionEditorCastlingSupports(right) {
  const size = positionEditorSize();
  const coreOffset = (size - 8) / 2;
  if (!Number.isInteger(coreOffset) || coreOffset < 0) return false;
  const rightInfo = { K: ['w', 'k'], Q: ['w', 'q'], k: ['b', 'k'], q: ['b', 'q'] }[right];
  if (!rightInfo) return false;
  const [color, side] = rightInfo;
  const rank = color === 'w' ? 1 : size;
  const kingSquare = `${boardFileName(coreOffset + 4)}${rank}`;
  const rookSquare = `${boardFileName(coreOffset + (side === 'k' ? 7 : 0))}${rank}`;
  const kingIndices = positionEditorIndices(kingSquare);
  const rookIndices = positionEditorIndices(rookSquare);
  const king = positionEditorBoard[kingIndices.row]?.[kingIndices.file];
  const rook = positionEditorBoard[rookIndices.row]?.[rookIndices.file];
  return king?.type === 'k' && king.color === color && rook?.type === 'r' && rook.color === color;
}

function renderPositionEditor() {
  const boardElement = document.querySelector('#position-editor-board');
  const editorSize = positionEditorSize();
  const displayRows = [...Array(editorSize).keys()];
  const displayFiles = [...Array(editorSize).keys()];
  if (positionEditorFlipped) {
    displayRows.reverse();
    displayFiles.reverse();
  }
  boardElement.style.setProperty('--position-board-size', editorSize);
  boardElement.dataset.size = String(editorSize);
  boardElement.replaceChildren();
  for (const displayRow of displayRows) {
    for (const displayFile of displayFiles) {
      const row = positionEditorFlipped ? editorSize - 1 - displayRow : displayRow;
      const file = positionEditorFlipped ? editorSize - 1 - displayFile : displayFile;
      const square = positionEditorSquare(row, file);
      const piece = positionEditorBoard[row][file];
      const customDefinition = piece ? positionEditorCustomPieceAt(square, piece) : null;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `position-editor-square${(row + file) % 2 ? ' dark' : ''}`;
      button.dataset.square = square;
      button.setAttribute('role', 'gridcell');
      button.setAttribute('aria-label', `${square}${piece ? ` ${piece.color === 'w' ? 'White' : 'Black'} ${customDefinition?.name ?? piece.type}` : ' empty'}`);
      button.classList.toggle('selected', positionEditorSource === square);
      button.draggable = Boolean(piece);
      if (piece) {
        button.append(createPieceElement(piece, customDefinition, 'position-piece-image'));
      }
      button.addEventListener('click', () => handlePositionEditorSquare(square));
      button.addEventListener('dragstart', (event) => {
        if (!piece) return;
        positionEditorSource = square;
        event.dataTransfer.setData('text/plain', square);
        event.dataTransfer.effectAllowed = 'move';
      });
      button.addEventListener('dragover', (event) => {
        event.preventDefault();
        button.classList.add('drag-over');
      });
      button.addEventListener('dragleave', () => button.classList.remove('drag-over'));
      button.addEventListener('drop', (event) => {
        event.preventDefault();
        button.classList.remove('drag-over');
        const from = event.dataTransfer.getData('text/plain');
        if (from && from !== square) movePositionEditorPiece(from, square);
      });
      boardElement.append(button);
    }
  }
  const whiteCount = positionEditorBoard.flat().filter((piece) => piece?.color === 'w').length;
  const blackCount = positionEditorBoard.flat().filter((piece) => piece?.color === 'b').length;
  const pieceCap = positionEditorPieceCap();
  document.querySelector('#position-editor-counts').textContent =
    `White ${whiteCount} · Black ${blackCount} · Total ${whiteCount + blackCount}${pieceCap === null ? '' : ` · Limit ${pieceCap} per side`} · ${positionEditorTurn === 'w' ? 'White' : 'Black'} to move`;
  document.querySelector('#position-fen').value = window.OpenboardPositionSetup.createFen(
    positionEditorBoard, positionEditorTurn, positionEditorCastling,
    positionEditorEnPassant, positionEditorHalfmove, positionEditorFullmove,
  );
  document.querySelector('#position-turn').value = positionEditorTurn;
  document.querySelector('#position-en-passant').value = positionEditorEnPassant;
  document.querySelector('#position-halfmove').value = String(positionEditorHalfmove);
  document.querySelector('#position-fullmove').value = String(positionEditorFullmove);
  for (const input of document.querySelectorAll('.position-castling input')) {
    input.checked = positionEditorCastling.includes(input.value);
    input.disabled = !positionEditorCastlingSupports(input.value);
  }
  const validation = document.querySelector('#position-editor-validity');
  validation.textContent = positionEditorLastValidation === null
    ? 'Not validated yet. Preview or start to check this position.'
    : positionEditorLastValidation.length
      ? positionEditorLastValidation.join(' ')
      : 'Position is valid and ready to play.';
  document.querySelector('#position-undo').disabled = positionEditorUndo.length === 0;
  document.querySelector('#position-redo').disabled = positionEditorRedo.length === 0;
  document.querySelector('#position-editor-title').textContent = positionEditorContext === 'online'
    ? 'Customize Lobby Board'
    : 'Customize Board';
  document.querySelector('#position-apply').textContent = positionEditorContext === 'online'
    ? 'Use position for lobby'
    : 'Use position & start game';
  document.querySelector('#position-use-lobby').hidden = positionEditorContext === 'online';
}

function positionEditorPieceCap() {
  const mode = chessWarsModeForRules(customRules);
  return mode && positionEditorSize() === mode.boardSize ? mode.piecesPerSide : null;
}

function handlePositionEditorSquare(square) {
  const indices = positionEditorIndices(square);
  if (positionEditorTool === 'remove') {
    savePositionEditorUndo();
    positionEditorBoard[indices.row][indices.file] = null;
    delete positionEditorPieceIds[square];
    positionEditorSource = null;
  } else if (positionEditorTool) {
    const pieceCap = positionEditorPieceCap();
    const existingPiece = positionEditorBoard[indices.row]?.[indices.file];
    if (pieceCap !== null && existingPiece?.color !== positionEditorTool.color) {
      const toolCount = positionEditorBoard.flat().filter((piece) => piece?.color === positionEditorTool.color).length;
      if (toolCount >= pieceCap) {
        const mode = chessWarsModeForRules(customRules);
        document.querySelector('#position-editor-status').textContent =
          `${mode?.name ?? 'Chess Wars'} allows at most ${pieceCap} pieces per side. Remove a ${positionEditorTool.color === 'w' ? 'White' : 'Black'} piece before placing another.`;
        return;
      }
    }
    savePositionEditorUndo();
    positionEditorBoard[indices.row][indices.file] = { ...positionEditorTool };
    if (positionEditorTool.customId) positionEditorPieceIds[square] = positionEditorTool.customId;
    else delete positionEditorPieceIds[square];
    positionEditorSource = null;
  } else if (positionEditorSource) {
    if (positionEditorSource === square) {
      positionEditorSource = null;
      renderPositionEditor();
      return;
    }
    movePositionEditorPiece(positionEditorSource, square);
    return;
  } else if (positionEditorBoard[indices.row][indices.file]) {
    positionEditorSource = square;
  }
  positionEditorLastValidation = null;
  renderPositionEditor();
}

function movePositionEditorPiece(from, to) {
  const source = positionEditorIndices(from);
  const destination = positionEditorIndices(to);
  if (!source || !destination) return;
  const piece = positionEditorBoard[source.row][source.file];
  if (!piece) return;
  savePositionEditorUndo();
  positionEditorBoard[destination.row][destination.file] = piece;
  positionEditorBoard[source.row][source.file] = null;
  if (positionEditorPieceIds[from]) positionEditorPieceIds[to] = positionEditorPieceIds[from];
  else delete positionEditorPieceIds[to];
  delete positionEditorPieceIds[from];
  positionEditorSource = null;
  positionEditorLastValidation = null;
  renderPositionEditor();
}

function renderPositionEditorPalette() {
  const palette = document.querySelector('#position-piece-palette');
  palette.replaceChildren();
  for (const color of ['w', 'b']) {
    for (const type of window.OpenboardPositionSetup.types) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'position-piece-option';
      button.append(createPieceElement({ type, color }, null, 'position-piece-image'));
      button.title = `${color === 'w' ? 'White' : 'Black'} ${type}`;
      button.setAttribute('aria-label', button.title);
      button.setAttribute('aria-pressed', String(!positionEditorTool?.customId
        && positionEditorTool?.type === type && positionEditorTool?.color === color));
      button.addEventListener('click', () => {
        positionEditorTool = positionEditorTool?.type === type && positionEditorTool?.color === color
          && !positionEditorTool?.customId
          ? null
          : { type, color };
        positionEditorSource = null;
        renderPositionEditorPalette();
      });
      palette.append(button);
    }
  }
  const customPalette = document.querySelector('#position-custom-piece-palette');
  customPalette.replaceChildren();
  for (const definition of customRules.customPieces.filter((candidate) => !candidate.directOnly)) {
    const colors = definition.color === 'both' ? ['w', 'b'] : [definition.color];
    for (const color of colors) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'position-piece-option position-custom-piece-option';
      const definitionImage = pieceImageFor(definition, color);
      if (definitionImage) {
        const thumbnail = document.createElement('img');
        thumbnail.className = 'position-piece-image';
        thumbnail.src = definitionImage;
        thumbnail.alt = '';
        containEditorPieceImage(button, thumbnail);
        button.append(thumbnail);
      } else {
        button.textContent = definition.symbol;
        button.style.fontFamily = pieceTheme.fontFamily;
      }
      button.title = `${color === 'w' ? 'White' : 'Black'} ${definition.name}`;
      button.setAttribute('aria-label', button.title);
      button.setAttribute('aria-pressed', String(positionEditorTool?.customId === definition.id
        && positionEditorTool?.color === color));
      button.addEventListener('click', () => {
        positionEditorTool = positionEditorTool?.customId === definition.id
          && positionEditorTool?.color === color
          ? null
          : { type: definition.replaces, color, customId: definition.id };
        positionEditorSource = null;
        renderPositionEditorPalette();
      });
      customPalette.append(button);
    }
  }
  document.querySelector('#position-custom-piece-empty').hidden = customPalette.childElementCount > 0;
  document.querySelector('#position-custom-rules-open').hidden = onlineMode;

  const studioPalette = document.querySelector('#position-studio-piece-palette');
  studioPalette.replaceChildren();
  for (const piece of getSavedStudioPieces()) {
    const studio = studioMovementPatterns(piece);
    if (!studio) continue;
    for (const color of ['w', 'b']) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'position-piece-option position-custom-piece-option';
      const studioImage = pieceImageFor(piece, color);
      if (studioImage) {
        const thumbnail = document.createElement('img');
        thumbnail.className = 'position-piece-image';
        thumbnail.src = studioImage;
        thumbnail.alt = '';
        containEditorPieceImage(button, thumbnail);
        button.append(thumbnail);
      } else {
        button.textContent = [...piece.symbol.trim()][0] || '✦';
        button.style.fontFamily = pieceTheme.fontFamily;
      }
      button.title = `${color === 'w' ? 'White' : 'Black'} ${piece.name}`;
      button.setAttribute('aria-label', button.title);
      const selectedId = positionEditorTool?.customId;
      const selectedDefinition = customRules.customPieces.find((definition) => definition.id === selectedId);
      button.setAttribute('aria-pressed', String(selectedDefinition?.studio
        && selectedDefinition.name === piece.name
        && positionEditorTool?.color === color
        && JSON.stringify(selectedDefinition.studio) === JSON.stringify(studio)));
      button.addEventListener('click', () => {
        const id = positionStudioPieceRuleId(piece.id);
        let definition = customRules.customPieces.find((candidate) => candidate.id === id);
        const currentDefinition = {
          id,
          name: piece.name.trim().slice(0, 18) || 'Custom piece',
          symbol: [...piece.symbol.trim()][0] || '✦',
          replaces: 'n',
          color: 'both',
          movements: ['n'],
          directOnly: true,
          ...(isPieceImageValue(piece.image) ? { image: piece.image } : {}),
          ...(isPieceImages(piece.images) ? { images: piece.images } : {}),
          studio,
        };
        if (!definition) {
          if (customRules.customPieces.length >= customPieceDefinitionLimit(customRules)) {
            document.querySelector('#position-editor-status').textContent =
              'This ruleset already has the maximum allowed custom pieces. Remove one in Custom rules before adding another.';
            return;
          }
          definition = currentDefinition;
          customRules.customPieces.push(definition);
          updateCustomRulesSummary();
          savePreferences();
        } else if (JSON.stringify(definition) !== JSON.stringify(currentDefinition)) {
          Object.assign(definition, currentDefinition);
          updateCustomRulesSummary();
          savePreferences();
        }
        positionEditorTool = positionEditorTool?.customId === definition.id
          ? null
          : { type: 'n', color, customId: definition.id };
        positionEditorSource = null;
        document.querySelector('#position-editor-status').textContent = '';
        renderPositionEditorPalette();
      });
      studioPalette.append(button);
    }
  }
  document.querySelector('#position-studio-piece-empty').hidden = studioPalette.childElementCount > 0;
}

function positionStudioPieceRuleId(pieceId) {
  let hash = 2166136261;
  for (const character of pieceId) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return `studio-${(hash >>> 0).toString(36)}`;
}

function getSavedPositions() {
  try {
    const saved = JSON.parse(localStorage.getItem(savedPositionsStorageKey) || '[]');
    return Array.isArray(saved) ? saved.filter((entry) => entry && typeof entry.name === 'string'
      && typeof entry.fen === 'string') : [];
  } catch (error) {
    console.error('Could not load saved board positions:', error);
    return [];
  }
}

function renderSavedPositions() {
  const select = document.querySelector('#position-saved-list');
  const saved = getSavedPositions();
  select.replaceChildren(new Option('Choose a saved position', ''));
  saved.forEach((entry, index) => select.add(new Option(entry.name, String(index))));
}

function validPositionPieceIds(fen, pieceIds, variant = customRules) {
  if (!pieceIds || typeof pieceIds !== 'object' || Array.isArray(pieceIds)) return false;
  let board;
  try {
    board = window.OpenboardPositionSetup.decodeFen(fen).board;
  } catch {
    return false;
  }
  const size = board.length;
  if (Object.keys(pieceIds).length > size * size) return false;
  return Object.entries(pieceIds).every(([square, id]) => {
    if (typeof id !== 'string') return false;
    const indices = boardSquareIndices(square, size);
    if (!indices) return false;
    const piece = board[indices.row][indices.file];
    const definition = variant.customPieces.find((candidate) => candidate.id === id);
    return Boolean(piece && definition
      && (definition.color === 'both' || definition.color === piece.color)
      && (definition.studio || definition.replaces === piece.type));
  });
}

function normalizePositionVariant(value) {
  if (!value || typeof value !== 'object'
    || !playableBoardSizes.includes(Number(value.boardSize))
    || typeof value.noDraws !== 'boolean' || !value.pieceMovements
    || typeof value.pieceMovements !== 'object' || !Array.isArray(value.customPieces)
    || value.customPieces.length > 64) return null;
  const pieceMovements = {};
  for (const type of Object.keys(defaultCustomRules.pieceMovements)) {
    const sides = value.pieceMovements[type];
    if (!sides || typeof sides !== 'object') return null;
    pieceMovements[type] = {};
    for (const color of ['w', 'b']) {
      const movements = sides[color];
      if (!Array.isArray(movements) || movements.length < 1 || movements.length > 5
        || movements.some((movement) => !['p', 'n', 'b', 'r', 'q'].includes(movement))
        || new Set(movements).size !== movements.length) return null;
      pieceMovements[type][color] = [...movements];
    }
  }
  const customPieces = [];
  const presetRoster = value.customPieces.length > 0
    && value.customPieces.every((piece) => typeof piece?.id === 'string' && piece.id.startsWith('chaos-'));
  const replacementKeys = new Set();
  const ids = new Set();
  for (const piece of value.customPieces) {
    if (!piece || typeof piece.id !== 'string' || !piece.id || piece.id.length > 80
      || ids.has(piece.id) || typeof piece.name !== 'string' || !piece.name.trim() || piece.name.length > 18
      || typeof piece.symbol !== 'string' || ![...piece.symbol].length || [...piece.symbol].length > 4
      || !['p', 'n', 'b', 'r', 'q'].includes(piece.replaces)
      || !['both', 'w', 'b'].includes(piece.color)) return null;
    if (piece.directOnly !== undefined && typeof piece.directOnly !== 'boolean') return null;
    ids.add(piece.id);
    if (!piece.directOnly && !presetRoster) {
      for (const color of piece.color === 'both' ? ['w', 'b'] : [piece.color]) {
        const key = `${piece.replaces}:${color}`;
        if (replacementKeys.has(key)) return null;
        replacementKeys.add(key);
      }
    }
    if (piece.studio !== undefined) {
      const studio = studioMovementPatterns(piece.studio);
      if (!studio) return null;
      customPieces.push({
        id: piece.id,
        name: piece.name.trim(),
        symbol: [...piece.symbol][0],
        replaces: piece.replaces,
        color: piece.color,
        movements: [piece.replaces],
        ...(piece.directOnly ? { directOnly: true } : {}),
        ...(isPieceImageValue(piece.image) ? { image: piece.image } : {}),
        ...(isPieceImages(piece.images) ? { images: piece.images } : {}),
        studio,
      });
    } else {
      if (piece.directOnly) return null;
      if (!Array.isArray(piece.movements) || !piece.movements.length || piece.movements.length > 5
        || piece.movements.some((movement) => !['p', 'n', 'b', 'r', 'q'].includes(movement))
        || new Set(piece.movements).size !== piece.movements.length) return null;
      customPieces.push({
        id: piece.id,
        name: piece.name.trim(),
        symbol: [...piece.symbol][0],
        replaces: piece.replaces,
        color: piece.color,
        movements: [...piece.movements],
      });
    }
  }
  const boardSize = playableBoardSizes.includes(Number(value.boardSize)) ? Number(value.boardSize) : 8;
  const warMode = typeof value.warMode === 'string' && chessWarsModeById.has(value.warMode)
    ? value.warMode
    : presetRoster ? chessWarsModeByBoardSize.get(boardSize)?.id : undefined;
  const warPawnStartRows = value.warPawnStartRows
    && Number.isInteger(value.warPawnStartRows.w) && Number.isInteger(value.warPawnStartRows.b)
    ? { w: value.warPawnStartRows.w, b: value.warPawnStartRows.b } : undefined;
  return {
    boardSize,
    noDraws: value.noDraws,
    ...(value.projectiles?.enabled === true ? {
      projectiles: { enabled: true },
    } : {}),
    pieceMovements,
    customPieces,
    ...(warMode ? { warMode } : {}),
    ...(warPawnStartRows ? { warPawnStartRows } : {}),
  };
}

function openPositionEditor(context = 'game') {
  if (onlineMode && (context !== 'online' || onlineReady || onlineSpectating)) {
    showMessage('Board setup unavailable', 'A board cannot be changed after an online match has started. A lobby host can update its setup before another player joins.');
    return;
  }
  positionEditorContext = context;
  positionEditorFlipped = false;
  positionEditorTool = null;
  positionEditorSource = null;
  positionEditorUndo = [];
  positionEditorRedo = [];
  positionEditorLastValidation = null;
  positionEditorBoardSize = context === 'online'
    ? supportedOnlineBoardSize()
    : (playableBoardSizes.includes(Number(customRules.boardSize)) ? Number(customRules.boardSize) : 8);
  const onlinePresetArmy = context === 'online'
    && positionEditorBoardSize === chaosArmySize && isChessWarsRules(customRules)
    ? chessWarsArmySetup('war-conquest')
    : null;
  const presetArmy = context === 'online' ? onlinePresetArmy : presetArmyFor(customRules);
  const fenMatchesEditor = (fen) => typeof fen === 'string' && fen
    && fen.split(' ')[0]?.split('/').length === positionEditorBoardSize;
  const preferredFen = context === 'online'
    ? [onlineMode ? activeInitialFen : '', lobbyStartingFen, selectedStartingFen].find(fenMatchesEditor) || ''
    : selectedStartingFen;
  const hasPreferredFen = Boolean(preferredFen) && fenMatchesEditor(preferredFen);
  const presetFen = presetArmy && presetArmy.rules.boardSize === positionEditorBoardSize ? presetArmy : null;
  const selectedFen = hasPreferredFen
    ? preferredFen
    : presetFen ? presetFen.fen : defaultPositionFen(positionEditorBoardSize);
  const onlinePreferredIds = (preferredFen === activeInitialFen && onlineMode
    ? activeInitialPieceIds
    : preferredFen === lobbyStartingFen
      ? lobbyStartingPieceIds
      : selectedStartingPieceIds) ?? {};
  const selectedPieceIds = context === 'online'
    ? hasPreferredFen ? onlinePreferredIds : presetFen ? presetFen.pieceIds : selectedStartingPieceIds
    : hasPreferredFen ? selectedStartingPieceIds : presetFen ? presetFen.pieceIds : selectedStartingPieceIds;
  setPositionEditorFen(selectedFen, selectedPieceIds, { allowResize: true });
  document.querySelector('#position-editor-status').textContent = '';
  renderPositionEditorPalette();
  renderSavedPositions();
  positionEditorDialog.showModal();
}

function validatePositionEditor() {
  try {
    const fen = positionEditorFen();
    positionEditorLastValidation = window.OpenboardPositionSetup.validateFen(Chess, fen);
    if (!positionEditorLastValidation.length && !validPositionPieceIds(fen, positionEditorPieceIds)) {
      positionEditorLastValidation.push('A custom piece identity no longer matches its square, color, or active custom-piece rules.');
    }
    const pieceCap = positionEditorPieceCap();
    if (pieceCap !== null) {
      const counts = { w: 0, b: 0 };
      positionEditorBoard.flat().forEach((piece) => {
        if (piece && counts[piece.color] !== undefined) counts[piece.color] += 1;
      });
      const mode = chessWarsModeForRules(customRules);
      for (const color of ['w', 'b']) {
        if (counts[color] > pieceCap) {
          positionEditorLastValidation.push(`${mode?.name ?? 'Chess Wars'} allows at most ${pieceCap} pieces per side; ${color === 'w' ? 'White' : 'Black'} has ${counts[color]}.`);
        }
      }
    }
    document.querySelector('#position-editor-status').textContent = positionEditorLastValidation.length
      ? positionEditorLastValidation.join(' ')
      : 'Position is valid.';
    renderPositionEditor();
    return { fen, errors: positionEditorLastValidation };
  } catch (error) {
    positionEditorLastValidation = [error.message];
    document.querySelector('#position-editor-status').textContent = error.message;
    renderPositionEditor();
    return { fen: null, errors: positionEditorLastValidation };
  }
}

function applyPositionEditor() {
  const { fen, errors } = validatePositionEditor();
  if (errors.length || !fen) return;
  if (positionEditorContext === 'online') {
    if (onlineMode) {
      if (!onlineSocket || onlineSocket.readyState !== WebSocket.OPEN || !onlineRoomCode) {
        document.querySelector('#position-editor-status').textContent = 'The lobby server is not connected; reconnect before changing its position.';
        return;
      }
      onlineSocket.send(JSON.stringify({
        type: 'update-room-position',
        initialFen: fen,
        initialPieceIds: positionEditorPieceIds,
      }));
      document.querySelector('#position-editor-status').textContent = 'Updating the lobby setup…';
      return;
    }
    lobbyStartingFen = fen;
    lobbyStartingPieceIds = structuredClone(positionEditorPieceIds);
    updateOnlineStartingPositionSummary();
  } else {
    selectedStartingFen = fen === standardStartingFen ? '' : fen;
    selectedStartingPieceIds = structuredClone(positionEditorPieceIds);
    rememberChessTypeState();
    savePreferences();
    startNewGame();
  }
  positionEditorDialog.close();
}

function loadPreferences() {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem('openboard-preferences') || '{}');
  } catch (error) {
    console.error('Could not load saved preferences:', error);
  }
  if (bots[saved.bot]) difficultySelect.value = saved.bot;
  maxEngineTimeSetting.hidden = !bots[difficultySelect.value]?.unrestricted;
  if (['30000', '60000', '120000', '300000'].includes(String(saved.maxEngineTime))) {
    maxEngineTimeSelect.value = String(saved.maxEngineTime);
  }
  if (saved.color === 'b' || saved.color === 'w') playerColor = saved.color;
  if (['0', '60', '180', '300', '600'].includes(String(saved.clock))) timeControlSelect.value = String(saved.clock);
  const savedStyle = findVisualStyle(saved.theme);
  if (saved.theme && savedStyle.id === (legacyBoardThemes[saved.theme] || saved.theme)) boardThemeSelect.value = savedStyle.id;
  populatePieceSetOptions();
  const validPieceSets = new Set(['supplied', 'auto', ...pieceStyleCollections.map((style) => style.id)]);
  const savedPieceSet = typeof saved.pieceSet === 'string' && validPieceSets.has(saved.pieceSet) ? saved.pieceSet : 'supplied';
  pieceSetSelect.value = savedPieceSet;
  const dockPieceSet = document.querySelector('#dock-piece-set');
  if (dockPieceSet) dockPieceSet.value = savedPieceSet;
  applyBoardStyle(boardThemeSelect.value);
  updatePieceCollectionSummary();
  if (['dark', 'light'].includes(saved.interfaceTheme)) interfaceThemeSelect.value = saved.interfaceTheme;
  if (typeof saved.selectedStartingFen === 'string' && saved.selectedStartingFen.length <= 512) {
    const errors = window.OpenboardPositionSetup.validateFen(Chess, saved.selectedStartingFen);
    if (!errors.length) selectedStartingFen = saved.selectedStartingFen;
  }
  if (typeof saved.sound === 'boolean') soundToggle.checked = saved.sound;
  const savedHidden = saved.hiddenPanels ?? {};
  hiddenPanels = {
    opponentCard: savedHidden.opponentCard === true,
    moveList: savedHidden.moveList === true,
    insights: savedHidden.insights === true,
    panelFooter: savedHidden.panelFooter === true,
  };
  autoFitBoard = saved.autoFitBoard === true;
  setBoardSizeValue(Number.isFinite(Number(saved.boardSizePercent)) ? Number(saved.boardSizePercent) : 100);
  applyHiddenPanels();
  requestAnimationFrame(() => {
    if (autoFitBoard) fitBoardToWindow(false);
  });
  const savedAudio = saved.audioSettings ?? {};
  const savedEventSettings = savedAudio.events ?? {};
  audioSettings = {
    muted: savedAudio.muted === true,
    masterVolume: Number.isFinite(savedAudio.masterVolume) ? Math.min(1, Math.max(0, savedAudio.masterVolume)) : defaultAudioSettings.masterVolume,
    effectsVolume: Number.isFinite(savedAudio.effectsVolume) ? Math.min(1, Math.max(0, savedAudio.effectsVolume)) : defaultAudioSettings.effectsVolume,
    events: { ...defaultAudioSettings.events },
  };
  for (const [id, sound] of Object.entries(soundManifest)) {
    if (sound.available && typeof savedEventSettings[id] === 'boolean') audioSettings.events[id] = savedEventSettings[id];
  }
  if (saved.customRules && typeof saved.customRules === 'object') {
    const validMovement = (type) => ['p', 'n', 'b', 'r', 'q'].includes(type);
    const customPieceMovements = ['p', 'n', 'b', 'r', 'q', 'k'];
    const normalizeMovements = (movements, fallback, allowed = ['p', 'n', 'b', 'r', 'q']) => {
      const values = Array.isArray(movements) ? movements : [movements];
      const normalized = [...new Set(values.filter((type) => allowed.includes(type)))];
      return normalized.length ? normalized : fallback;
    };
    const pieceMovements = {};
    const savedMovements = saved.customRules.pieceMovements ?? {};
    for (const type of Object.keys(defaultCustomRules.pieceMovements)) {
      const savedSideRules = savedMovements[type];
      if (Array.isArray(savedSideRules)) {
        pieceMovements[type] = { w: normalizeMovements(savedSideRules, [type]), b: normalizeMovements(savedSideRules, [type]) };
      } else {
        pieceMovements[type] = {
          w: normalizeMovements(savedSideRules?.w ?? savedSideRules?.both, [type]),
          b: normalizeMovements(savedSideRules?.b ?? savedSideRules?.both, [type]),
        };
      }
    }
    if (!saved.customRules.pieceMovements && saved.customRules.pawnMovement) {
      const legacyPawnMovement = normalizeMovements(saved.customRules.pawnMovement, ['p']);
      pieceMovements.p = { w: legacyPawnMovement, b: [...legacyPawnMovement] };
    }
    const isPresetArmy = Number(saved.customRules.chaosVersion) === chessWarsArmyVersion;
    const savedWarMode = typeof saved.customRules.warMode === 'string' && chessWarsModeById.has(saved.customRules.warMode)
      ? saved.customRules.warMode : undefined;
    const savedWarPawnRows = saved.customRules.warPawnStartRows
      && Number.isInteger(saved.customRules.warPawnStartRows.w)
      && Number.isInteger(saved.customRules.warPawnStartRows.b)
      ? { w: saved.customRules.warPawnStartRows.w, b: saved.customRules.warPawnStartRows.b } : undefined;
    const legacyPiece = saved.customRules.customPiece;
    const savedPieces = Array.isArray(saved.customRules.customPieces)
      ? saved.customRules.customPieces
      : legacyPiece?.enabled ? [{ ...legacyPiece, id: 'legacy-custom-piece', color: 'both' }] : [];
    const customPieces = savedPieces
      .filter((piece) => piece && customPieceMovements.includes(piece.replaces))
      .map((piece, index) => {
        const replaces = piece.replaces;
        const fallbackMovements = replaces === 'p' ? ['p'] : replaces === 'k' ? ['k'] : ['q'];
        const movements = normalizeMovements(piece.movements ?? piece.movement, fallbackMovements, customPieceMovements);
        const studio = piece.studio ? studioMovementPatterns(piece.studio) : null;
        return {
          id: typeof piece.id === 'string' ? piece.id : `saved-piece-${index}`,
          name: typeof piece.name === 'string' && piece.name.trim() ? piece.name.trim().slice(0, 18) : 'Custom piece',
          symbol: typeof piece.symbol === 'string' && piece.symbol.trim() ? [...piece.symbol.trim()][0] : '✦',
          movements,
          replaces,
          color: ['w', 'b', 'both'].includes(piece.color) ? piece.color : 'both',
          ...(piece.directOnly === true || /^studio-[a-z0-9]+$/.test(piece.id ?? '')
            ? { directOnly: true }
            : {}),
          ...(studio ? { studio } : {}),
          ...(isPieceImageValue(piece.image) ? { image: piece.image } : {}),
          ...(isPieceImages(piece.images) ? { images: piece.images } : {}),
        };
      })
      // A preset army keeps every unit; a hand-built army keeps one piece per replacement slot.
      .filter((piece, index, pieces) => isPresetArmy || piece.replaces === 'k' || !pieces.slice(0, index).some((other) =>
        !other.directOnly && !piece.directOnly
        && other.replaces === piece.replaces
        && (other.color === 'both' || piece.color === 'both' || other.color === piece.color)));
    customPieces.forEach(refreshPresetArtwork);
    customRules = {
      boardSize: playableBoardSizes.includes(Number(saved.customRules.boardSize))
        ? Number(saved.customRules.boardSize)
        : 8,
      noDraws: saved.customRules.noDraws === true,
      projectiles: {
        enabled: saved.customRules.projectiles?.enabled === true,
      },
      pieceMovements,
      customPieces,
      ...(isPresetArmy ? { chaosVersion: chessWarsArmyVersion } : {}),
      ...(savedWarMode ? { warMode: savedWarMode } : {}),
      ...(savedWarPawnRows ? { warPawnStartRows: savedWarPawnRows } : {}),
    };
  }
  if (saved.selectedStartingPieceIds && typeof saved.selectedStartingPieceIds === 'object'
    && validPositionPieceIds(saved.selectedStartingFen || standardStartingFen, saved.selectedStartingPieceIds, customRules)) {
    selectedStartingPieceIds = structuredClone(saved.selectedStartingPieceIds);
  }
  try {
    const savedPuzzleSolved = Number(localStorage.getItem('openboard-puzzles-solved') || 0);
    puzzleSolved = Number.isInteger(savedPuzzleSolved) ? Math.max(0, savedPuzzleSolved) : 0;
  } catch (error) {
    console.error('Could not load puzzle progress:', error);
  }
  try {
    const savedTutorialProgress = Number(localStorage.getItem('openboard-tutorial-progress-v2') || 0);
    tutorialProgress = Number.isInteger(savedTutorialProgress)
      ? Math.min(learningContent.lessons.length, Math.max(0, savedTutorialProgress))
      : 0;
  } catch (error) {
    console.error('Could not load tutorial progress:', error);
  }
  if (typeof saved.chessType === 'string') {
    const normalizedSavedType = normalizeChessTypeId(saved.chessType);
    if (builtInChessTypeIds.includes(normalizedSavedType)
      || getSavedChessVariants().some((variant) => variant.id === normalizedSavedType)) {
      currentChessType = normalizedSavedType;
    }
  }
  // A saved Chess Wars roster or formation from an older build cannot use the changed army.
  const activeWarMode = chessWarsModeById.get(normalizeChessTypeId(currentChessType));
  if (activeWarMode && (!saved.customRules
    || Number(saved.customRules.chaosVersion) !== chessWarsArmyVersion
    || saved.customRules.warMode !== activeWarMode.id
    || Number(saved.customRules.boardSize) !== activeWarMode.boardSize)) {
    customRules = chessWarsRules(activeWarMode.id);
    selectedStartingFen = '';
    selectedStartingPieceIds = {};
  }
  // Normal Chess always uses its own 8×8 rules, not leftover custom board settings.
  if (currentChessType === 'normal-chess') {
    const normalVariant = chessTypeById('normal-chess');
    if (normalVariant) customRules = chessTypeRules(normalVariant);
  }
  updatePuzzleProgress();
  playColorSelect.value = playerColor;
  flipped = playerColor === 'b';
  document.body.dataset.boardTheme = boardThemeSelect.value;
  document.body.dataset.pieceSet = pieceSetSelect.value;
  document.body.dataset.interfaceTheme = interfaceThemeSelect.value;
  populateCustomRulesForm();
  updateCustomRulesSummary();
  renderSoundSettings();
}

document.querySelector('#custom-rules-open').addEventListener('click', () => {
  customRulesDialogContext = 'game';
  populateCustomRulesForm();
  customRulesDialog.showModal();
});
document.querySelector('#position-editor-open').addEventListener('click', () => openPositionEditor('game'));
document.querySelector('#online-position-editor-open').addEventListener('click', () => openPositionEditor('online'));
document.querySelector('#position-custom-rules-open').addEventListener('click', () => {
  customRulesDialogContext = positionEditorContext === 'online'
    ? 'position-editor-online'
    : 'position-editor';
  populateCustomRulesForm();
  customRulesDialog.showModal();
});
document.querySelector('#position-editor-close').addEventListener('click', () => positionEditorDialog.close());
document.querySelector('#position-cancel').addEventListener('click', () => positionEditorDialog.close());
document.querySelector('#position-apply').addEventListener('click', applyPositionEditor);
document.querySelector('#position-use-lobby').addEventListener('click', () => {
  if (positionEditorSize() !== 8) {
    document.querySelector('#position-editor-status').textContent = 'Online lobbies use 8×8. Select 8×8 to share this lobby position.';
    return;
  }
  const { fen, errors } = validatePositionEditor();
  if (errors.length || !fen) return;
  lobbyStartingFen = fen;
  lobbyStartingPieceIds = structuredClone(positionEditorPieceIds);
  updateOnlineStartingPositionSummary();
  positionEditorDialog.close();
  openOnlineDialog('friends');
});
document.querySelector('#position-remove-tool').addEventListener('click', () => {
  positionEditorTool = positionEditorTool === 'remove' ? null : 'remove';
  positionEditorSource = null;
  document.querySelector('#position-remove-tool').setAttribute('aria-pressed', String(positionEditorTool === 'remove'));
});
document.querySelector('#position-clear').addEventListener('click', () => {
  savePositionEditorUndo();
  const editorSize = positionEditorSize();
  positionEditorBoard = Array.from({ length: editorSize }, () => Array(editorSize).fill(null));
  positionEditorPieceIds = {};
  positionEditorCastling = '';
  positionEditorEnPassant = '';
  positionEditorSource = null;
  positionEditorLastValidation = null;
  renderPositionEditor();
});
document.querySelector('#position-reset').addEventListener('click', () => {
  savePositionEditorUndo();
  const presetArmy = positionEditorContext === 'online'
    ? (positionEditorBoardSize === chaosArmySize && isChessWarsRules(customRules) ? chessWarsArmySetup('war-conquest') : null)
    : presetArmyFor(customRules);
  if (presetArmy && positionEditorSize() === presetArmy.rules.boardSize) {
    setPositionEditorFen(presetArmy.fen, presetArmy.pieceIds);
  } else {
    setPositionEditorFen(defaultPositionFen(positionEditorSize()));
  }
  renderPositionEditor();
});
document.querySelector('#position-undo').addEventListener('click', () => {
  if (!positionEditorUndo.length) return;
  positionEditorRedo.push(positionEditorSnapshot());
  restorePositionEditorSnapshot(positionEditorUndo.pop());
});
document.querySelector('#position-redo').addEventListener('click', () => {
  if (!positionEditorRedo.length) return;
  positionEditorUndo.push(positionEditorSnapshot());
  restorePositionEditorSnapshot(positionEditorRedo.pop());
});
document.querySelector('#position-mirror-horizontal').addEventListener('click', () => {
  savePositionEditorUndo();
  positionEditorBoard = positionEditorBoard.map((row) => row.slice().reverse());
  positionEditorPieceIds = Object.fromEntries(Object.entries(positionEditorPieceIds)
    .map(([square, id]) => {
      const { row, file } = positionEditorIndices(square);
      return [positionEditorSquare(row, positionEditorSize() - 1 - file), id];
    }));
  positionEditorCastling = '';
  positionEditorEnPassant = '';
  positionEditorLastValidation = null;
  renderPositionEditor();
});
document.querySelector('#position-mirror-vertical').addEventListener('click', () => {
  savePositionEditorUndo();
  positionEditorBoard.reverse();
  positionEditorPieceIds = Object.fromEntries(Object.entries(positionEditorPieceIds)
    .map(([square, id]) => {
      const { row, file } = positionEditorIndices(square);
      return [positionEditorSquare(positionEditorSize() - 1 - row, file), id];
    }));
  positionEditorCastling = '';
  positionEditorEnPassant = '';
  positionEditorLastValidation = null;
  renderPositionEditor();
});
document.querySelector('#position-swap-colors').addEventListener('click', () => {
  savePositionEditorUndo();
  positionEditorBoard = positionEditorBoard.map((row) => row.map((piece) => (
    piece ? { ...piece, color: piece.color === 'w' ? 'b' : 'w' } : null
  )));
  positionEditorPieceIds = Object.fromEntries(Object.entries(positionEditorPieceIds).filter(([square, id]) => {
    const piece = positionEditorBoard[positionEditorIndices(square).row][positionEditorIndices(square).file];
    const definition = customRules.customPieces.find((candidate) => candidate.id === id);
    return definition && (definition.color === 'both' || definition.color === piece.color);
  }));
  positionEditorTurn = positionEditorTurn === 'w' ? 'b' : 'w';
  positionEditorCastling = [...positionEditorCastling].map((right) => (
    right === 'K' ? 'k' : right === 'Q' ? 'q' : right === 'k' ? 'K' : 'Q'
  )).join('');
  positionEditorEnPassant = '';
  positionEditorLastValidation = null;
  renderPositionEditor();
});
document.querySelector('#position-flip').addEventListener('click', () => {
  positionEditorFlipped = !positionEditorFlipped;
  renderPositionEditor();
});
document.querySelector('#position-turn').addEventListener('change', () => {
  savePositionEditorUndo();
  positionEditorTurn = document.querySelector('#position-turn').value;
  positionEditorLastValidation = null;
  renderPositionEditor();
});
document.querySelector('.position-castling').addEventListener('change', () => {
  savePositionEditorUndo();
  positionEditorCastling = [...document.querySelectorAll('.position-castling input:checked')]
    .map((input) => input.value).join('');
  positionEditorLastValidation = null;
  renderPositionEditor();
});
for (const selector of ['#position-en-passant', '#position-halfmove', '#position-fullmove']) {
  document.querySelector(selector).addEventListener('change', () => {
    savePositionEditorUndo();
    try {
      positionEditorFen();
      positionEditorLastValidation = null;
      renderPositionEditor();
    } catch (error) {
      document.querySelector('#position-editor-status').textContent = error.message;
    }
  });
}
document.querySelector('#position-preset').addEventListener('change', (event) => {
  if (event.target.value && positionEditorSize() !== 8) {
    event.target.value = '';
    document.querySelector('#position-editor-status').textContent =
      'The built-in positions use 8×8. Switch to 8×8 in Custom rules, or build this board by hand.';
    return;
  }
  const presets = {
    standard: standardStartingFen,
    'kq-endgame': '4k3/8/8/8/8/8/8/3QK3 w - - 0 1',
    'kr-endgame': '4k3/8/8/8/8/8/8/4KR2 w - - 0 1',
    'pawn-endgame': '4k3/pp6/8/8/8/8/PP6/4K3 w - - 0 1',
    'rook-endgame': 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1',
    tactical: '6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1',
    kings: '4k3/8/8/8/8/8/8/4K3 w - - 0 1',
  };
  if (event.target.value === 'random') {
    const backRank = Array(8).fill('');
    const evenFiles = [0, 2, 4, 6];
    const oddFiles = [1, 3, 5, 7];
    backRank[evenFiles[Math.floor(Math.random() * evenFiles.length)]] = 'b';
    backRank[oddFiles[Math.floor(Math.random() * oddFiles.length)]] = 'b';
    let openFiles = backRank.map((piece, file) => piece ? null : file).filter((file) => file !== null);
    const place = (type) => {
      const fileIndex = Math.floor(Math.random() * openFiles.length);
      backRank[openFiles.splice(fileIndex, 1)[0]] = type;
    };
    place('q');
    place('n');
    place('n');
    const remaining = openFiles.sort((a, b) => a - b);
    backRank[remaining[0]] = 'r';
    backRank[remaining[1]] = 'k';
    backRank[remaining[2]] = 'r';
    const encodeRank = (rank, color) => rank.map((type) => (
      color === 'w' ? type.toUpperCase() : type
    )).join('');
    const fen = `${encodeRank(backRank, 'b')}/pppppppp/8/8/8/8/PPPPPPPP/${encodeRank(backRank, 'w')} w - - 0 1`;
    savePositionEditorUndo();
    setPositionEditorFen(fen);
  } else if (presets[event.target.value]) {
    savePositionEditorUndo();
    setPositionEditorFen(presets[event.target.value]);
  }
  renderPositionEditor();
});
document.querySelector('#position-save').addEventListener('click', () => {
  const name = document.querySelector('#position-save-name').value.trim();
  if (!name) {
    document.querySelector('#position-editor-status').textContent = 'Enter a name before saving this position.';
    return;
  }
  try {
    const fen = positionEditorFen();
    const saved = getSavedPositions();
    const existing = saved.findIndex((entry) => entry.name.toLowerCase() === name.toLowerCase());
    const entry = {
      name,
      fen,
      pieceIds: structuredClone(positionEditorPieceIds),
      variant: structuredClone(customRules),
      updatedAt: new Date().toISOString(),
    };
    if (existing >= 0) saved[existing] = entry;
    else saved.unshift(entry);
    localStorage.setItem(savedPositionsStorageKey, JSON.stringify(saved.slice(0, 100)));
    renderSavedPositions();
    document.querySelector('#position-editor-status').textContent = `Saved "${name}".`;
  } catch (error) {
    console.error('Could not save board position:', error);
    document.querySelector('#position-editor-status').textContent = error.message;
  }
});
document.querySelector('#position-load-saved').addEventListener('click', () => {
  const saved = getSavedPositions()[Number(document.querySelector('#position-saved-list').value)];
  if (!saved) return;
  try {
    savePositionEditorUndo();
    if (saved.variant) {
      const variant = normalizePositionVariant(saved.variant);
      if (!variant) throw new Error('This saved position contains custom rules this version cannot load.');
      customRules = variant;
      populateCustomRulesForm();
      updateCustomRulesSummary();
      savePreferences();
    }
    setPositionEditorFen(saved.fen, saved.pieceIds);
    document.querySelector('#position-editor-status').textContent = `Loaded "${saved.name}".`;
  } catch (error) {
    document.querySelector('#position-editor-status').textContent = `Could not load saved position: ${error.message}`;
  }
});
document.querySelector('#position-delete-saved').addEventListener('click', () => {
  const select = document.querySelector('#position-saved-list');
  const index = Number(select.value);
  const saved = getSavedPositions();
  if (!Number.isInteger(index) || !saved[index]) return;
  const [removed] = saved.splice(index, 1);
  try {
    localStorage.setItem(savedPositionsStorageKey, JSON.stringify(saved));
    renderSavedPositions();
    document.querySelector('#position-editor-status').textContent = `Deleted "${removed.name}".`;
  } catch (error) {
    console.error('Could not delete saved board position:', error);
    document.querySelector('#position-editor-status').textContent = 'Could not update saved positions on this device.';
  }
});
document.querySelector('#position-import-fen').addEventListener('click', () => {
  try {
    setPositionEditorFen(document.querySelector('#position-fen').value);
    document.querySelector('#position-editor-status').textContent = 'FEN loaded. Preview or start to validate its chess position.';
  } catch (error) {
    document.querySelector('#position-editor-status').textContent = error.message;
  }
});
document.querySelector('#position-preview').addEventListener('click', validatePositionEditor);
document.querySelector('#position-copy-fen').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(positionEditorFen());
    document.querySelector('#position-editor-status').textContent = 'FEN copied.';
  } catch (error) {
    console.error('Could not copy position FEN:', error);
    document.querySelector('#position-fen').focus();
    document.querySelector('#position-fen').select();
    document.querySelector('#position-editor-status').textContent = 'Select and copy the FEN shown above.';
  }
});
document.querySelector('#position-share').addEventListener('click', async () => {
  try {
    const url = new URL(location.href);
    url.searchParams.set('position', positionEditorFen());
    url.searchParams.set('positionPieces', JSON.stringify(positionEditorPieceIds));
    url.searchParams.set('positionVariant', JSON.stringify(customRules));
    await navigator.clipboard.writeText(url.href);
    document.querySelector('#position-editor-status').textContent = 'Share link copied. It opens this position in Board Setup.';
  } catch (error) {
    console.error('Could not create or copy shared position link:', error);
    document.querySelector('#position-editor-status').textContent = 'Could not copy the position link. Check that clipboard access is allowed.';
  }
});
document.querySelector('#online-custom-rules-open').addEventListener('click', () => {
  customRulesDialogContext = 'online';
  populateCustomRulesForm();
  customRulesDialog.showModal();
});
document.querySelector('#close-custom-rules').addEventListener('click', () => customRulesDialog.close());
document.querySelector('#reset-custom-rules').addEventListener('click', () => {
  const returnToPositionEditor = customRulesDialogContext.startsWith('position-editor');
  practiceGame = false;
  customRules = JSON.parse(JSON.stringify(defaultCustomRules));
  populateCustomRulesForm();
  updateCustomRulesSummary();
  savePreferences();
  customRulesDialog.close();
  if (returnToPositionEditor) {
    positionEditorPieceIds = {};
    renderPositionEditorPalette();
    renderPositionEditor();
    document.querySelector('#position-editor-status').textContent = 'Custom piece rules reset. The position editor is still open.';
  } else {
    startNewGame();
  }
  customRulesDialogContext = 'game';
});
document.querySelector('#apply-custom-rules').addEventListener('click', () => {
  const updatedRules = readCustomRulesForm();
  if (!updatedRules) return;
  const returnToPositionEditor = customRulesDialogContext.startsWith('position-editor');
  const onlineRulesContext = customRulesDialogContext === 'online'
    || customRulesDialogContext === 'position-editor-online';
  if (onlineRulesContext && updatedRules.boardSize !== 8) {
    showMessage('Online games use an 8×8 board', 'Custom movement rules and draw settings work online, but larger boards are currently available only for offline games.');
    return;
  }
  if (onlineMode && updatedRules.boardSize !== 8) {
    showMessage('Online games use standard chess', 'Finish or disconnect from the online room before switching to a larger board.');
    return;
  }
  practiceGame = false;
  const activeWarMode = chessWarsModeForChessType(currentChessType);
  if (activeWarMode && updatedRules.boardSize === activeWarMode.boardSize
    && updatedRules.customPieces.length > 0
    && updatedRules.customPieces.every((piece) => typeof piece?.id === 'string' && piece.id.startsWith('chaos-'))) {
    updatedRules.warMode = activeWarMode.id;
    updatedRules.chaosVersion = chessWarsArmyVersion;
    updatedRules.warPawnStartRows = { ...chessWarsArmySetup(activeWarMode.id).rules.warPawnStartRows };
  }
  customRules = updatedRules;
  updateCustomRulesSummary();
  rememberChessTypeState();
  savePreferences();
  customRulesDialog.close();
  if (returnToPositionEditor) {
    renderPositionEditorPalette();
    renderPositionEditor();
    document.querySelector('#position-editor-status').textContent =
      'Custom piece rules updated. Select a custom piece and place it on the board.';
  } else if (customRulesDialogContext !== 'online') {
    startNewGame();
  }
  customRulesDialogContext = 'game';
});

const chessVariantStorageKey = 'openboard-chess-variants-v1';
const chessVariantStateStorageKey = 'openboard-chess-variant-state-v1';
const gameModeDialog = document.querySelector('#game-mode-dialog');
document.querySelector('#game-mode-close').addEventListener('click', () => gameModeDialog.close());

function cloneRules(rules) {
  return JSON.parse(JSON.stringify(rules));
}

function getSavedChessVariants() {
  try {
    const stored = JSON.parse(localStorage.getItem(chessVariantStorageKey) || '[]');
    return Array.isArray(stored)
      ? stored.filter((variant) => variant && typeof variant.id === 'string'
        && typeof variant.name === 'string' && variant.rules)
      : [];
  } catch (error) {
    console.error('Could not read saved variants:', error);
    return [];
  }
}

function setSavedChessVariants(list) {
  try {
    localStorage.setItem(chessVariantStorageKey, JSON.stringify(list.slice(0, 60)));
  } catch (error) {
    console.error('Could not save variants:', error);
  }
}

function getChessTypeState() {
  try {
    const stored = JSON.parse(localStorage.getItem(chessVariantStateStorageKey) || '{}');
    return stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
  } catch (error) {
    console.error('Could not read variant settings:', error);
    return {};
  }
}

function setChessTypeState(state) {
  try {
    localStorage.setItem(chessVariantStateStorageKey, JSON.stringify(state));
  } catch (error) {
    console.error('Could not save variant settings:', error);
  }
}

const chessWarsArmyVersion = 24;
const chaosArmySize = 18;
// The full Chess Wars preset roster. It stays in every mode's rules so custom
// rules, pawn promotion, saved variants, and online rooms keep working.
const chessWarsPresetRanks = [
  ['samurai', 'valkyrie', 'templar', 'paladin', 'chancellor', 'archbishop', 'noble'],
  ['bastion', 'clocktower', 'clocktower_alt', 'chariot', 'automaton', 'ship',
    'ram', 'gargoyle', 'dragon', 'anvil', 'cannon', 'catapult'],
  ['angel', 'griffin', 'pegasus', 'phoenix', 'serpent', 'sea_serpent',
    'lion', 'hound', 'centaur', 'camel', 'elephant', 'grim_reaper'],
  ['archer', 'witch', 'ballista', 'jester', 'halberdier', 'monk',
    'spearpawn', 'star', 'unicorn', 'viking', 'astral_globe'],
];
const chessWarsBackRank = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
const chessWarsCustomRoster = chessWarsPresetRanks.flat();
const chessWarsModes = [
  {
    id: 'war-skirmish', key: 'skirmish', name: 'Skirmish', difficulty: 'Intermediate', pace: '',
    boardSize: 10, piecesPerSide: 26, castling: 'KQkq',
    customCount: 8, pawnCount: 10, centerGap: 8,
    description: 'Intermediate 10×10 battle. The centered original back rank, 8 custom pieces in one full row, a full 10-pawn line, and four empty center ranks give 26 pieces per side, 52 in total.',
  },
  {
    id: 'war-vanguard', key: 'vanguard', name: 'Vanguard', difficulty: 'Tactical', pace: '',
    boardSize: 12, piecesPerSide: 32, castling: 'KQkq',
    customCount: 12, pawnCount: 12, centerGap: 8,
    description: 'Tactical 12×12 battle. The centered original back rank, 12 custom pieces in one full row, a full 12-pawn line, and six empty center ranks give 32 pieces per side, 64 in total.',
  },
  {
    id: 'war-battalion', key: 'battalion', name: 'Battalion', difficulty: 'Strategic', pace: '',
    boardSize: 14, piecesPerSide: 38, castling: 'KQkq',
    customCount: 16, pawnCount: 14, centerGap: 8,
    description: 'Strategic 14×14 battle. The centered original back rank, 16 custom pieces in rows of 14 and 2 centered, a full 14-pawn line, and six empty center ranks give 38 pieces per side, 76 in total.',
  },
  {
    id: 'war-siege', key: 'siege', name: 'Siege', difficulty: 'Heavy', pace: '',
    boardSize: 16, piecesPerSide: 48, castling: 'KQkq',
    customCount: 24, pawnCount: 16, centerGap: 8,
    description: 'Heavy 16×16 battle. The centered original back rank, 24 custom pieces in rows of 16 and 8 centered, a full 16-pawn line on rank 4, and eight empty center ranks 5–12 give 48 pieces per side, 96 in total.',
  },
  {
    id: 'war-conquest', key: 'conquest', name: 'Conquest', difficulty: 'Flagship', pace: 'Max',
    boardSize: 18, piecesPerSide: 74, castling: 'KQkq',
    customCount: 48, pawnCount: 18, centerGap: 8,
    description: 'Flagship 18×18 battle. The centered original back rank, 48 special pieces in rows of 18, 18, and 12 centered, a full 18-pawn line on rank 5, and eight empty center ranks 6–13 give 74 pieces per side, 148 in total.',
  },
];
const chessWarsModeById = new Map(chessWarsModes.map((mode) => [mode.id, mode]));
const chessWarsModeByBoardSize = new Map(chessWarsModes.map((mode) => [mode.boardSize, mode]));
const chessWarsLegacyTypeAliases = {
  'chaos-chess': 'war-conquest',
  'war-duel': 'war-skirmish',
  'war-blitz': 'war-skirmish',
};
let selectedWarModeId = 'war-conquest';

function normalizeChessTypeId(id) {
  return chessWarsLegacyTypeAliases[id] ?? id;
}

function chessWarsModeLabel(mode) {
  return mode.pace ? `${mode.difficulty} / ${mode.pace}` : mode.difficulty;
}

function chessWarsModeOptionLabel(mode) {
  return `${mode.name} (${chessWarsModeLabel(mode)}) — ${mode.boardSize}×${mode.boardSize} • ${mode.piecesPerSide * 2} Pieces`;
}

const builtInChessTypeIds = ['normal-chess', ...chessWarsModes.map((mode) => mode.id), 'custom-chess'];
const chessTypeNames = {
  'normal-chess': 'Normal Chess',
  'custom-chess': 'Custom Chess',
  ...Object.fromEntries(chessWarsModes.map((mode) => [mode.id, `Chess Wars: ${mode.name}`])),
};
const chessWarsArmyCache = new Map();

function chessWarsSpecialRosterForMode(mode) {
  const count = Math.max(0, Number(mode?.customCount) || 0);
  const base = chessWarsCustomRoster;
  if (count <= base.length) return base.slice(0, count);
  const roster = base.slice();
  for (let index = 0; roster.length < count && base.length; index += 1) {
    roster.push(base[index % base.length]);
  }
  return roster.slice(0, count);
}

// Reusable starting-formation generator. It accepts the board dimensions, the
// original back rank, the ordered special-piece roster, the pawn count, color,
// and the preferred/minimum center gap. Special rows fill from left to right at
// full board width; only the final incomplete row is centered.
function buildChessWarsFormation({
  boardWidth,
  boardHeight = boardWidth,
  backRank = chessWarsBackRank,
  specialPieces = [],
  pawnCount = boardWidth,
  color = 'w',
  centerGap = 8,
  minimumCenterGap = 6,
}) {
  const width = Number(boardWidth);
  const height = Number(boardHeight);
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 8 || height < 8
    || width !== height) throw new Error('Chess Wars formations need a square board of at least 8×8.');
  if (!Array.isArray(backRank) || !backRank.length || backRank.length > width) {
    throw new Error('The original back rank must fit on the board.');
  }
  if (Number(pawnCount) !== width) {
    throw new Error('The pawn line must occupy every file.');
  }
  const orderedSpecialPieces = Array.isArray(specialPieces) ? specialPieces.slice() : [];
  if (orderedSpecialPieces.some((slug) => typeof slug !== 'string' || !slug)) {
    throw new Error('Every special-piece entry must be a registered piece.');
  }
  const specialRows = Math.ceil(orderedSpecialPieces.length / width);
  const resolvedPawnRank = 1 + specialRows + 1;
  const blackPawnRank = height - resolvedPawnRank + 1;
  const actualCenterGap = height - 2 * (specialRows + 2);
  const targetGap = Math.max(0, Number(centerGap) || 0);
  const minGap = Math.max(0, Number(minimumCenterGap) || 0);
  if (actualCenterGap < 0 || resolvedPawnRank >= blackPawnRank) {
    throw new Error(`This formation needs ${specialRows} special row${specialRows === 1 ? '' : 's'} for ${orderedSpecialPieces.length} special pieces on a ${width}×${height} board. With a full pawn line on each side it leaves no valid center gap.`);
  }
  const maxSpecialRowsForMinGap = Math.floor((height - minGap - 4) / 2);
  if (minGap > 0 && maxSpecialRowsForMinGap >= 1 && actualCenterGap < minGap) {
    throw new Error(`This ${width}×${height} formation needs ${specialRows} special rows for ${orderedSpecialPieces.length} special pieces. That leaves ${actualCenterGap} empty center ranks, below the minimum of ${minGap}. At most ${maxSpecialRowsForMinGap * width} special pieces fit while keeping a ${minGap}-rank center gap.`);
  }
  const placements = [];
  const whiteSpecialRanks = [];
  const backStart = Math.floor((width - backRank.length) / 2);
  const place = (slug, whiteRank, column) => {
    const rank = color === 'b' ? height - whiteRank + 1 : whiteRank;
    if (rank < 1 || rank > height || column < 0 || column >= width) {
      throw new Error('A formation piece is outside the board.');
    }
    placements.push({ slug, rank, whiteRank, column });
  };
  backRank.forEach((slug, index) => place(slug, 1, backStart + index));
  const specialRowSizes = [];
  for (let rowOffset = 0; rowOffset < specialRows; rowOffset += 1) {
    const rowPieces = orderedSpecialPieces.slice(rowOffset * width, (rowOffset + 1) * width);
    if (!rowPieces.length) continue;
    const whiteRank = 2 + rowOffset;
    whiteSpecialRanks.push(whiteRank);
    specialRowSizes.push(rowPieces.length);
    const firstColumn = rowPieces.length === width ? 0 : Math.floor((width - rowPieces.length) / 2);
    rowPieces.forEach((slug, index) => place(slug, whiteRank, firstColumn + index));
  }
  for (let column = 0; column < width; column += 1) place('p', resolvedPawnRank, column);
  return {
    boardWidth: width,
    boardHeight: height,
    color,
    backRank: backRank.slice(),
    specialPieceCount: orderedSpecialPieces.length,
    specialRows,
    specialRowSizes,
    pawnCount: width,
    pawnRank: resolvedPawnRank,
    blackPawnRank,
    centerGap: actualCenterGap,
    centerGapTarget: targetGap,
    minimumCenterGap: minGap,
    specialRanks: {
      w: whiteSpecialRanks.slice(),
      b: whiteSpecialRanks.map((rank) => height - rank + 1),
    },
    placements,
  };
}

function validateChessWarsFormation(cells, formation, mode) {
  const size = cells.length;
  const colorAt = (rank, column, color) => {
    const row = size - rank;
    return cells[row]?.[column] || null;
  };
  const flatCells = cells.flat();
  if (flatCells.filter((piece) => piece?.color === 'w').length !== mode.piecesPerSide
    || flatCells.filter((piece) => piece?.color === 'b').length !== mode.piecesPerSide) {
    throw new Error(`${mode.name} has the wrong total army count.`);
  }
  for (const color of ['w', 'b']) {
    const backRank = formation.backRank;
    const start = Math.floor((size - backRank.length) / 2);
    const backRankNumber = color === 'w' ? 1 : size;
    for (let column = 0; column < size; column += 1) {
      const expected = column >= start && column < start + backRank.length
        ? backRank[column - start] : null;
      const piece = colorAt(backRankNumber, column, color);
      if (expected ? (piece?.type !== expected.toLowerCase() || piece.color !== color) : Boolean(piece)) {
        throw new Error(`${mode.name} back rank is not centered or is missing pieces.`);
      }
    }
    const pawnRank = color === 'w' ? formation.pawnRank : formation.blackPawnRank;
    for (let column = 0; column < size; column += 1) {
      const piece = colorAt(pawnRank, column, color);
      if (piece?.type !== 'p' || piece.color !== color) {
        throw new Error(`${mode.name} pawn line has a gap.`);
      }
    }
    const specialRanks = formation.specialRanks[color];
    specialRanks.forEach((rank, rowIndex) => {
      const expectedCount = formation.specialRowSizes[rowIndex];
      const first = Math.floor((size - expectedCount) / 2);
      const full = expectedCount === size;
      for (let column = 0; column < size; column += 1) {
        const shouldHavePiece = full || (column >= first && column < first + expectedCount);
        const piece = colorAt(rank, column, color);
        if (Boolean(piece) !== shouldHavePiece) {
          throw new Error(`${mode.name} special rows must be full, with only the final partial row centered.`);
        }
        if (piece && piece.color !== color) {
          throw new Error(`${mode.name} has a piece on the wrong side.`);
        }
      }
    });
    const gapRanks = color === 'w'
      ? Array.from({ length: Math.max(0, pawnRank - (2 + formation.specialRows)) }, (_, i) => 2 + formation.specialRows + i)
      : Array.from({ length: Math.max(0, (size - 1 - formation.specialRows) - pawnRank) }, (_, i) => pawnRank + 1 + i);
    for (const rank of gapRanks) {
      const row = size - rank;
      if (cells[row]?.some((piece) => piece?.color === color)) {
        throw new Error(`${mode.name} must keep a clear deployment gap before the pawns.`);
      }
    }
  }
  for (let rank = formation.pawnRank + 1; rank < formation.blackPawnRank; rank += 1) {
    const row = size - rank;
    if (cells[row]?.some(Boolean)) {
      throw new Error(`${mode.name} must start with an empty playable central area.`);
    }
  }
}

function chessWarsArmySetup(modeId = 'war-conquest') {
  const requestedMode = chessWarsModeById.get(normalizeChessTypeId(modeId))
    ?? chessWarsModeByBoardSize.get(Number(modeId))
    ?? chessWarsModes.at(-1);
  if (chessWarsArmyCache.has(requestedMode.id)) return chessWarsArmyCache.get(requestedMode.id);
  const presets = getPresetPieces();
  const presetsBySlug = new Map(presets.map((piece) => [piece.slug, piece]));
  const definitions = [];
  const definitionsBySlug = new Map();
  const definitionFor = (slug) => {
    if (definitionsBySlug.has(slug)) return definitionsBySlug.get(slug);
    const preset = presetsBySlug.get(slug);
    if (!preset) return null;
    const replaces = slug === 'king' ? 'k' : preset.replaces;
    const definition = presetVariantDefinition(preset, { replaces, color: 'both' });
    if (!definition) return null;
    const chessWarsDefinition = { ...definition, id: `chaos-${slug}`, name: preset.name };
    if (slug === 'king') {
      // The royal king keeps native royal movement; only its name and art change.
      delete chessWarsDefinition.studio;
      chessWarsDefinition.movements = ['k'];
    }
    definitionsBySlug.set(slug, chessWarsDefinition);
    definitions.push(chessWarsDefinition);
    return chessWarsDefinition;
  };
  // Keep the full Chess Wars preset roster for pawn promotion, custom rules, and
  // online compatibility even though each mode places only its own piece count.
  chessWarsPresetRanks.flat().forEach((slug) => definitionFor(slug));
  const size = requestedMode.boardSize;
  const cells = Array.from({ length: size }, () => Array(size).fill(null));
  const addRow = (rank, slugs) => {
    const firstColumn = Math.floor((size - slugs.length) / 2);
    slugs.forEach((slug, index) => {
      const column = firstColumn + index;
      if (column < 0 || column >= size) return;
      let template;
      if (['p', 'n', 'b', 'r', 'q', 'k'].includes(slug)) {
        template = { type: slug };
      } else {
        const definition = definitionFor(slug);
        if (!definition) return;
        template = { type: definition.replaces, id: definition.id };
      }
      const whiteRow = size - rank;
      const blackRow = rank - 1;
      cells[whiteRow][column] = { ...template, color: 'w' };
      cells[blackRow][column] = { ...template, color: 'b' };
    });
  };
  // Reusable formation generator: pack special pieces into full rows from
  // left to right, center only the final partial row, keep the back rank
  // centered, then place one pawn on every file. Black uses the exact vertical
  // mirror of the white placements from the same generator result.
  const specialPieces = chessWarsSpecialRosterForMode(requestedMode);
  if (specialPieces.length !== requestedMode.customCount) {
    throw new Error(`${requestedMode.name} requires ${requestedMode.customCount} special pieces, but the registered roster supplies ${specialPieces.length}.`);
  }
  const formation = buildChessWarsFormation({
    boardWidth: size,
    boardHeight: size,
    backRank: chessWarsBackRank,
    specialPieces,
    pawnCount: requestedMode.pawnCount,
    color: 'w',
    centerGap: requestedMode.centerGap,
    minimumCenterGap: 6,
  });
  const blackFormation = {
    ...formation,
    color: 'b',
    placements: formation.placements.map((placement) => ({
      ...placement,
      rank: size - placement.whiteRank + 1,
    })),
  };
  for (const [color, placements] of [['w', formation.placements], ['b', blackFormation.placements]]) {
    for (const placement of placements) {
      const whiteRow = size - placement.rank;
      const column = placement.column;
      if (whiteRow < 0 || whiteRow >= size || column < 0 || column >= size) {
        throw new Error(`${requestedMode.name} formation is outside the board.`);
      }
      if (cells[whiteRow][column]) {
        throw new Error(`${requestedMode.name} formation has overlapping pieces.`);
      }
      const slug = placement.slug;
      let template;
      if (['p', 'n', 'b', 'r', 'q', 'k'].includes(slug)) {
        template = { type: slug };
      } else {
        const definition = definitionFor(slug);
        if (!definition) throw new Error(`${requestedMode.name} is missing custom piece ${slug}.`);
        template = { type: definition.replaces, id: definition.id };
      }
      cells[whiteRow][column] = { ...template, color };
    }
  }
  const whiteCount = cells.flat().filter((cell) => cell?.color === 'w').length;
  const blackCount = cells.flat().filter((cell) => cell?.color === 'b').length;
  if (whiteCount !== requestedMode.piecesPerSide || blackCount !== requestedMode.piecesPerSide) {
    throw new Error(`${requestedMode.name} must start with ${requestedMode.piecesPerSide} pieces per side.`);
  }
  validateChessWarsFormation(cells, formation, requestedMode);
  const pawnRank = formation.pawnRank;
  const warPawnStartRows = { w: size - pawnRank, b: pawnRank - 1 };
  const rankRows = cells.map((row) => {
    let encoded = '';
    let empty = 0;
    for (const cell of row) {
      if (!cell) {
        empty += 1;
        continue;
      }
      if (empty) encoded += empty;
      empty = 0;
      encoded += cell.color === 'w' ? cell.type.toUpperCase() : cell.type;
    }
    return encoded + (empty || '');
  });
  const pieceIds = {};
  cells.forEach((row, rowIndex) => row.forEach((cell, column) => {
    if (cell?.id) pieceIds[`${String.fromCharCode(97 + column)}${size - rowIndex}`] = cell.id;
  }));
  const army = {
    fen: `${rankRows.join('/')} w ${requestedMode.castling} - 0 1`,
    pieceIds,
    mode: requestedMode,
    rules: {
      boardSize: size,
      noDraws: false,
      projectiles: { enabled: true },
      pieceMovements: cloneRules(defaultCustomRules.pieceMovements),
      customPieces: definitions,
      chaosVersion: chessWarsArmyVersion,
      warMode: requestedMode.id,
      warPawnStartRows,
    },
    formation: {
      originalPieceCount: chessWarsBackRank.length,
      specialPieceCount: formation.specialPieceCount,
      specialRows: formation.specialRows,
      specialRowSizes: formation.specialRowSizes,
      pawnRank: formation.pawnRank,
      blackPawnRank: formation.blackPawnRank,
      centerGap: formation.centerGap,
      centerGapTarget: formation.centerGapTarget,
      minimumCenterGap: formation.minimumCenterGap,
      specialRanks: formation.specialRanks,
    },
  };
  chessWarsArmyCache.set(requestedMode.id, army);
  return army;
}

function chessWarsRules(modeId = 'war-conquest') {
  return cloneRules(chessWarsArmySetup(modeId).rules);
}

function chessWarsModeForChessType(id) {
  return chessWarsModeById.get(normalizeChessTypeId(id)) ?? null;
}

function chessWarsRulesAreStale(id) {
  const mode = chessWarsModeForChessType(id);
  if (!mode) return false;
  const state = getChessTypeState();
  const storedRules = state[mode.id]?.rules ?? (mode.id === 'war-conquest' ? state['chaos-chess']?.rules : null);
  return Boolean(storedRules) && (Number(storedRules.chaosVersion) !== chessWarsArmyVersion
    || storedRules.warMode !== mode.id
    || Number(storedRules.boardSize) !== mode.boardSize);
}

// Recognises the built-in Chess Wars roster so its generated starting position is
// used even after a reload, and rejects rosters saved before the army changed.
function presetArmyFor(rules) {
  if (!rules || typeof rules !== 'object' || !Array.isArray(rules.customPieces)) return null;
  const size = Number(rules.boardSize);
  const mode = rules.warMode && chessWarsModeById.get(rules.warMode)
    ? chessWarsModeById.get(rules.warMode)
    : chessWarsModeByBoardSize.get(size);
  if (!mode || size !== mode.boardSize) return null;
  const army = chessWarsArmySetup(mode.id);
  const armyIds = army.rules.customPieces.map((piece) => piece.id);
  if (rules.customPieces.length !== armyIds.length) return null;
  const ids = new Set(rules.customPieces.map((piece) => (piece && typeof piece.id === 'string' ? piece.id : '')));
  return armyIds.every((id) => ids.has(id)) ? army : null;
}

function builtInChessType(id) {
  const normalizedId = normalizeChessTypeId(id);
  if (normalizedId === 'normal-chess') {
    return {
      id: normalizedId, name: 'Normal Chess', builtIn: true,
      description: 'Traditional 8×8 chess with the standard army, castling, promotion, and no abilities.',
      rules: cloneRules(defaultCustomRules), startingFen: '', startingPieceIds: {},
    };
  }
  const mode = chessWarsModeById.get(normalizedId);
  if (mode) {
    return {
      id: mode.id, name: `Chess Wars: ${mode.name}`, builtIn: true, warMode: mode.id,
      description: `${mode.description} Difficulty / pace: ${chessWarsModeLabel(mode)} · ${mode.boardSize}×${mode.boardSize} board · ${mode.piecesPerSide * 2} total pieces (${mode.piecesPerSide} per side).`,
      rules: chessWarsRules(mode.id), startingFen: '', startingPieceIds: {},
    };
  }
  if (normalizedId === 'custom-chess') {
    return {
      id: normalizedId, name: 'Custom Chess', builtIn: true,
      description: 'Build any board, army, movement set, ability, and projectile configuration you like.',
      rules: cloneRules(defaultCustomRules), startingFen: '', startingPieceIds: {},
    };
  }
  return null;
}

function chessTypeById(id) {
  const normalizedId = normalizeChessTypeId(id);
  return getSavedChessVariants().find((variant) => variant.id === normalizedId)
    ?? builtInChessType(normalizedId);
}

function chessTypeStoredState(variant) {
  const normalizedId = normalizeChessTypeId(variant.id);
  if (chessWarsModeById.has(normalizedId) && chessWarsRulesAreStale(normalizedId)) return null;
  const state = getChessTypeState();
  const stored = state[normalizedId] ?? (normalizedId === 'war-conquest' ? state['chaos-chess'] : null) ?? null;
  // Normal Chess is always 8×8; ignore saved rules with a larger board.
  if (normalizedId === 'normal-chess' && Number(stored?.rules?.boardSize) !== 8) return null;
  return stored;
}

function chessTypeRules(variant) {
  const stored = chessTypeStoredState(variant);
  return refreshRulesArtwork(cloneRules(stored?.rules ?? variant.rules));
}

// A preset army uses its generated formation unless the player saved a custom
// starting position for it. Old formations are rejected by board size and version.
function chessTypeStartingFen(variant, rules) {
  const stored = chessTypeStoredState(variant);
  const fen = stored?.startingFen ?? variant.startingFen;
  return typeof fen === 'string' && fen.split(' ')[0]?.split('/').length === rules.boardSize
    && fenSidesWithinPieceCap(fen, chessWarsPieceCapForRules(rules)) ? fen : '';
}

function chessTypeStartingPieceIds(variant) {
  const rules = chessTypeRules(variant);
  const stored = chessTypeStoredState(variant);
  if (presetArmyFor(rules) && !chessTypeStartingFen(variant, rules)) return {};
  return structuredClone(stored?.startingPieceIds ?? variant.startingPieceIds ?? {});
}

function rememberChessTypeState() {
  const state = getChessTypeState();
  state[normalizeChessTypeId(currentChessType)] = {
    rules: cloneRules(customRules),
    startingFen: selectedStartingFen,
    startingPieceIds: structuredClone(selectedStartingPieceIds),
  };
  setChessTypeState(state);
}

function activateChessType(id) {
  const normalizedId = normalizeChessTypeId(id);
  const variant = chessTypeById(normalizedId);
  if (!variant) return false;
  const rules = chessTypeRules(variant);
  if (!rules) return false;
  currentChessType = variant.id;
  const warMode = chessWarsModeForChessType(currentChessType);
  if (warMode) selectedWarModeId = warMode.id;
  customRules = rules;
  selectedStartingFen = chessTypeStartingFen(variant, rules);
  selectedStartingPieceIds = chessTypeStartingPieceIds(variant);
  if (!onlineMode) {
    lobbyStartingFen = null;
    lobbyStartingPieceIds = null;
  }
  populateCustomRulesForm();
  updateCustomRulesSummary();
  updateOnlineStartingPositionSummary();
  savePreferences();
  return true;
}

function describeChessType(variant) {
  const rules = chessTypeRules(variant);
  const fen = chessTypeStartingFen(variant, rules);
  const warMode = chessWarsModeForChessType(variant.id) ?? chessWarsModeForRules(rules);
  const ranged = rules.customPieces.filter((piece) => Boolean(normalizeProjectileConfig(piece.studio?.projectile))).length;
  const infections = rules.customPieces.filter((piece) => piece.studio?.infection === true).length;
  return [
    ...(warMode
      ? [`Mode: ${warMode.name} — ${chessWarsModeLabel(warMode)}`, `Pieces: ${warMode.piecesPerSide * 2} total (${warMode.piecesPerSide} per side cap)`]
      : []),
    `Board: ${rules.boardSize}×${rules.boardSize}`,
    ...(!warMode && rules.customPieces.length
      ? [`Pieces: ${rules.customPieces.length} custom replacement${rules.customPieces.length === 1 ? '' : 's'} plus standard pieces`]
      : !warMode ? ['Pieces: standard chess army'] : []),
    ranged
      ? `Projectiles: enabled, ${ranged} ranged piece${ranged === 1 ? '' : 's'} with individual ranges`
      : `Projectiles: ${rules.projectiles?.enabled ? 'enabled, no ranged pieces configured' : 'disabled'}`,
    infections ? `Abilities: infection on ${infections} piece${infections === 1 ? '' : 's'}` : 'Abilities: none configured',
    fen ? 'Starting position: custom saved formation'
      : warMode ? 'Starting position: Chess Wars preset formation'
        : rules.boardSize > 8 ? 'Starting position: generated symmetrical formation'
          : 'Starting position: standard chess',
  ];
}

function selectedChessTypeId() {
  return document.querySelector('#game-mode-select')?.value || currentChessType;
}

function chessTypeCategoryFor(id) {
  const normalizedId = normalizeChessTypeId(id);
  if (normalizedId === 'normal-chess') return 'normal';
  if (normalizedId === 'custom-chess') return 'custom';
  if (chessWarsModeById.has(normalizedId)) return 'chess-wars';
  return 'saved';
}

function populateGameModeSelect(category, preferredId = null) {
  const select = document.querySelector('#game-mode-select');
  if (!select) return;
  const saved = getSavedChessVariants();
  select.replaceChildren();
  if (category === 'chess-wars') {
    const preferredMode = chessWarsModeForChessType(preferredId)?.id
      ?? chessWarsModeById.get(selectedWarModeId)?.id
      ?? 'war-conquest';
    for (const mode of chessWarsModes) select.add(new Option(chessWarsModeOptionLabel(mode), mode.id));
    select.value = preferredMode;
    selectedWarModeId = preferredMode;
    return;
  }
  if (category === 'normal') {
    select.add(new Option('Normal Chess — 8×8 • 32 Pieces (Classic)', 'normal-chess'));
    select.value = 'normal-chess';
    return;
  }
  if (category === 'saved' && saved.length) {
    for (const variant of saved) select.add(new Option(variant.name, variant.id));
    const preferredSaved = saved.some((variant) => variant.id === preferredId) ? preferredId : saved[0].id;
    select.value = preferredSaved;
    return;
  }
  select.add(new Option('Custom Chess — custom board, rules & pieces', 'custom-chess'));
  select.value = 'custom-chess';
}

function renderChessTypeDialog() {
  const categorySelect = document.querySelector('#game-mode-category');
  const select = document.querySelector('#game-mode-select');
  if (!select || !categorySelect) return;
  const saved = getSavedChessVariants();
  let normalizedCurrent = normalizeChessTypeId(currentChessType);
  if (!builtInChessTypeIds.includes(normalizedCurrent)
    && !saved.some((variant) => variant.id === normalizedCurrent)) {
    normalizedCurrent = 'custom-chess';
  }
  currentChessType = normalizedCurrent;
  const activeCategory = chessTypeCategoryFor(currentChessType);
  categorySelect.replaceChildren(
    new Option('Normal Chess', 'normal'),
    new Option('Chess Wars', 'chess-wars'),
    new Option('Custom Chess', 'custom'),
    ...(saved.length ? [new Option('Your variants', 'saved')] : []),
  );
  categorySelect.value = activeCategory;
  populateGameModeSelect(activeCategory, currentChessType);
  document.querySelector('#game-mode-play').textContent = gameModeDialogContext === 'online'
    ? 'Use this chess type'
    : 'Play this chess type';
  renderChessTypeDetails();
}

function renderChessTypeDetails() {
  const variant = chessTypeById(selectedChessTypeId());
  if (!variant) return;
  const description = document.querySelector('#game-mode-description');
  const list = document.querySelector('#game-mode-summary-list');
  if (description) description.textContent = variant.description ?? 'A saved chess variant.';
  if (list) {
    list.replaceChildren(...describeChessType(variant).map((text) => {
      const item = document.createElement('li');
      item.textContent = text;
      return item;
    }));
  }
  const nameInput = document.querySelector('#variant-name');
  if (nameInput && !nameInput.value) nameInput.value = variant.builtIn ? '' : variant.name;
  const deleteButton = document.querySelector('#variant-delete');
  if (deleteButton) deleteButton.disabled = Boolean(variant.builtIn);
  const restoreButton = document.querySelector('#variant-restore');
  if (restoreButton) restoreButton.disabled = !variant.builtIn;
  const status = document.querySelector('#game-mode-status');
  if (status) {
    status.textContent = variant.builtIn
      ? 'Built-in chess type. Its configuration is protected until you restore it.'
      : 'Your saved variant.';
  }
}

function updateGameModeSummary() {
  const variant = chessTypeById(currentChessType);
  const normalizedType = normalizeChessTypeId(currentChessType);
  const name = variant?.name ?? chessTypeNames[normalizedType] ?? 'Custom Chess';
  const warMode = chessWarsModeForChessType(normalizedType) ?? chessWarsModeForRules(customRules);
  const summary = warMode
    ? `${name} · ${customRules.boardSize}×${customRules.boardSize} • ${warMode.piecesPerSide * 2} Pieces (${warMode.piecesPerSide} per side max) ↗`
    : `${name} · ${customRules.boardSize}×${customRules.boardSize} · ${customRules.customPieces.length ? `${customRules.customPieces.length} custom pieces` : 'standard pieces'} ↗`;
  for (const selector of ['#game-mode-summary', '#online-game-mode-summary']) {
    const element = document.querySelector(selector);
    if (element) element.textContent = summary;
  }
}

function newVariantId() {
  return `variant-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function saveCurrentChessVariant(name) {
  const saved = getSavedChessVariants();
  const variant = {
    id: newVariantId(),
    name: String(name).trim().slice(0, 40),
    builtIn: false,
    description: `Your saved variant with a ${customRules.boardSize}×${customRules.boardSize} board.`,
    rules: cloneRules(customRules),
    startingFen: selectedStartingFen,
    startingPieceIds: structuredClone(selectedStartingPieceIds),
    createdAt: new Date().toISOString(),
  };
  saved.unshift(variant);
  setSavedChessVariants(saved);
  currentChessType = variant.id;
  savePreferences();
  renderChessTypeDialog();
  document.querySelector('#game-mode-status').textContent = `Saved "${variant.name}".`;
}

function exportChessVariant() {
  const variant = chessTypeById(selectedChessTypeId());
  if (!variant) return;
  const rules = chessTypeRules(variant);
  const data = {
    name: variant.name,
    description: variant.description,
    rules,
    startingFen: chessTypeStartingFen(variant, rules),
    startingPieceIds: chessTypeStartingPieceIds(variant),
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'chess-variant'}.json`;
  link.click();
  URL.revokeObjectURL(url);
  document.querySelector('#game-mode-status').textContent = `Exported "${data.name}".`;
}

async function importChessVariantFile(file) {
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    const entries = Array.isArray(parsed) ? parsed : [parsed];
    const saved = getSavedChessVariants();
    let added = 0;
    for (const entry of entries) {
      const rules = normalizePositionVariant(entry?.rules ?? entry);
      if (!rules) continue;
      const fen = typeof entry.startingFen === 'string' ? entry.startingFen : '';
      if (fen && fen.split(' ')[0]?.split('/').length !== rules.boardSize) continue;
      const name = String(entry.name ?? 'Imported variant').trim().slice(0, 40) || 'Imported variant';
      const startingPieceIds = fen && validPositionPieceIds(fen, entry.startingPieceIds, rules)
        ? structuredClone(entry.startingPieceIds)
        : {};
      saved.unshift({
        id: newVariantId(),
        name,
        builtIn: false,
        description: String(entry.description ?? 'An imported chess variant.').slice(0, 400),
        rules,
        startingFen: fen,
        startingPieceIds,
        createdAt: new Date().toISOString(),
      });
      added += 1;
    }
    setSavedChessVariants(saved);
    renderChessTypeDialog();
    document.querySelector('#game-mode-status').textContent = added
      ? `Imported ${added} variant${added === 1 ? '' : 's'}.`
      : 'No valid variant was found in that file.';
  } catch (error) {
    console.error('Could not import variants:', error);
    document.querySelector('#game-mode-status').textContent = 'That file is not a valid variant JSON file.';
  }
}

document.querySelector('#game-mode-open').addEventListener('click', () => {
  gameModeDialogContext = 'game';
  renderChessTypeDialog();
  gameModeDialog.showModal();
});
document.querySelector('#online-game-mode-open').addEventListener('click', () => {
  if (onlineMode) {
    updateOnlineStatus('Finish or disconnect from the online room before changing chess type.');
    return;
  }
  gameModeDialogContext = 'online';
  renderChessTypeDialog();
  gameModeDialog.showModal();
});
gameModeDialog.addEventListener('close', () => { gameModeDialogContext = 'game'; });
document.querySelector('#game-mode-category').addEventListener('change', (event) => {
  const category = event.target.value;
  let preferredId = null;
  if (category === 'normal') preferredId = 'normal-chess';
  else if (category === 'custom') preferredId = 'custom-chess';
  else if (category === 'chess-wars') preferredId = chessWarsModeById.has(selectedWarModeId) ? selectedWarModeId : 'war-conquest';
  else if (category === 'saved') preferredId = getSavedChessVariants()[0]?.id ?? 'custom-chess';
  populateGameModeSelect(category, preferredId);
  renderChessTypeDetails();
});
document.querySelector('#game-mode-select').addEventListener('change', (event) => {
  const normalizedId = normalizeChessTypeId(event.target.value);
  if (chessWarsModeById.has(normalizedId)) selectedWarModeId = normalizedId;
  renderChessTypeDetails();
});
document.querySelector('#game-mode-play').addEventListener('click', () => {
  const forOnlineLobby = gameModeDialogContext === 'online';
  if (!activateChessType(selectedChessTypeId())) return;
  gameModeDialog.close();
  if (forOnlineLobby) {
    const variant = chessTypeById(currentChessType);
    updateOnlineStatus(`${variant?.name ?? 'Chess type'} selected for your next lobby.`);
    return;
  }
  startNewGame();
});
document.querySelector('#game-mode-customize').addEventListener('click', () => {
  const forOnlineLobby = gameModeDialogContext === 'online';
  if (!activateChessType(selectedChessTypeId())) return;
  gameModeDialog.close();
  customRulesDialogContext = forOnlineLobby ? 'online' : 'game';
  populateCustomRulesForm();
  customRulesDialog.showModal();
});
document.querySelector('#variant-save').addEventListener('click', () => {
  const name = document.querySelector('#variant-name').value.trim();
  if (!name) {
    document.querySelector('#game-mode-status').textContent = 'Enter a variant name before saving.';
    return;
  }
  if (!activateChessType(selectedChessTypeId())) return;
  saveCurrentChessVariant(name);
});
document.querySelector('#variant-duplicate').addEventListener('click', () => {
  const variant = chessTypeById(selectedChessTypeId());
  if (!variant) return;
  const rules = chessTypeRules(variant);
  const saved = getSavedChessVariants();
  const copy = {
    id: newVariantId(),
    name: `${variant.name} copy`.slice(0, 40),
    builtIn: false,
    description: variant.description ?? 'A copy of a saved chess variant.',
    rules,
    startingFen: chessTypeStartingFen(variant, rules),
    startingPieceIds: chessTypeStartingPieceIds(variant),
    createdAt: new Date().toISOString(),
  };
  saved.unshift(copy);
  setSavedChessVariants(saved);
  currentChessType = copy.id;
  savePreferences();
  renderChessTypeDialog();
  document.querySelector('#game-mode-status').textContent = `Duplicated as "${copy.name}".`;
});
document.querySelector('#variant-delete').addEventListener('click', () => {
  const id = selectedChessTypeId();
  const saved = getSavedChessVariants();
  const index = saved.findIndex((variant) => variant.id === id);
  if (index < 0) {
    document.querySelector('#game-mode-status').textContent = 'Built-in chess types cannot be deleted. You can restore their defaults instead.';
    return;
  }
  const [removed] = saved.splice(index, 1);
  setSavedChessVariants(saved);
  const state = getChessTypeState();
  delete state[id];
  setChessTypeState(state);
  if (currentChessType === id) currentChessType = 'custom-chess';
  savePreferences();
  renderChessTypeDialog();
  document.querySelector('#game-mode-status').textContent = `Deleted "${removed.name}".`;
});
document.querySelector('#variant-restore').addEventListener('click', () => {
  const id = selectedChessTypeId();
  const state = getChessTypeState();
  delete state[id];
  setChessTypeState(state);
  if (!activateChessType(id)) return;
  renderChessTypeDetails();
  document.querySelector('#game-mode-status').textContent = 'Built-in defaults restored.';
});
document.querySelector('#variant-export').addEventListener('click', exportChessVariant);
document.querySelector('#variant-import').addEventListener('click', () => {
  document.querySelector('#variant-import-file').click();
});
document.querySelector('#variant-import-file').addEventListener('change', (event) => {
  importChessVariantFile(event.target.files?.[0]);
  event.target.value = '';
});

loadPreferences();
difficultySelect.dispatchEvent(new Event('change'));
const sharedPositionQuery = new URLSearchParams(location.search);
const sharedPositionFen = sharedPositionQuery.get('position');
if (sharedPositionFen) {
  const sharedVariantText = sharedPositionQuery.get('positionVariant');
  if (sharedVariantText && sharedVariantText.length <= 24000) {
    try {
      const variant = normalizePositionVariant(JSON.parse(sharedVariantText));
      if (variant) {
        customRules = variant;
        populateCustomRulesForm();
        updateCustomRulesSummary();
      } else {
        console.warn('Shared starting-position rules were rejected as invalid.');
      }
    } catch (error) {
      console.warn('Shared starting-position rules could not be parsed:', error);
    }
  }
  const errors = window.OpenboardPositionSetup.validateFen(Chess, sharedPositionFen);
  if (!errors.length) {
    const pieceIdsText = sharedPositionQuery.get('positionPieces') || '{}';
    try {
      const pieceIds = JSON.parse(pieceIdsText);
      if (validPositionPieceIds(sharedPositionFen, pieceIds, customRules)) {
        selectedStartingFen = sharedPositionFen;
        selectedStartingPieceIds = pieceIds;
        savePreferences();
      } else {
        console.warn('Shared custom-piece identities were rejected as invalid.');
      }
    } catch (error) {
      console.warn('Shared custom-piece identities could not be parsed:', error);
    }
  } else {
    console.warn('Shared starting position was rejected:', errors);
  }
}
document.querySelector('#difficulty').dispatchEvent(new Event('change'));

function updatePuzzleProgress() {
  document.querySelector('#puzzle-progress').textContent =
    `${puzzleSolved} ${puzzleSolved === 1 ? 'puzzle' : 'puzzles'} solved · ${puzzlePositions.length} mate-in-one puzzles`;
}

function startPuzzle(requestedIndex) {
  if (onlineMode || onlineSpectating) {
    showMessage('Puzzle unavailable during online play', 'Finish or leave the online game before starting a puzzle.');
    return;
  }
  if (activeBoardSize !== 8) {
    showMessage('Puzzle board size', 'The built-in mate-in-one puzzle uses the standard 8×8 board. Select 8×8 in Custom rules to play it.');
    return;
  }
  let index = requestedIndex;
  if (!Number.isInteger(index) || index < 0 || index >= puzzlePositions.length) {
    const candidates = puzzlePositions.map((_, candidateIndex) => candidateIndex)
      .filter((candidateIndex) => candidateIndex !== puzzleCurrentIndex);
    index = candidates[Math.floor(Math.random() * candidates.length)];
  }
  const puzzle = puzzlePositions[index];
  gameToken += 1;
  clearActiveWorkerWatchdog();
  if (activeWorker) {
    activeWorker.terminate();
    activeWorker = null;
  }
  if (!game.load(puzzle.fen)) {
    throw new Error(`The puzzle position could not be loaded: ${puzzle.fen}`);
  }
  puzzleCurrentIndex = index;
  game.clearCustomMovements();
  resetMoveInsights();
  customMovementBySquare = new Map();
  customPieceBySquare = new Map();
  gameStateHistory = [];
  playerColor = 'w';
  playColorSelect.value = 'w';
  flipped = false;
  analysisMode = false;
  puzzleMode = true;
  suggestedMove = null;
  gameResult = false;
  aiThinking = false;
  gameMessage.textContent = `Puzzle ${index + 1} of ${puzzlePositions.length}. White to move — find checkmate in one.`;
  updatePuzzleProgress();
  renderBoard();
}

function startDailyPuzzle() {
  const now = new Date();
  const dayNumber = Math.floor(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) / 86400000);
  startPuzzle(dayNumber % puzzlePositions.length);
}

function renderBeginnerLesson() {
  stopTutorialPlayback();
  const lesson = learningContent.lessons[tutorialLessonIndex];
  tutorialDemoStartFen = lesson.fen;
  tutorialDemoMoves = lesson.moves || [];
  tutorialDemoMoveNotes = lesson.moveNotes || [];
  tutorialDemoMoveHighlights = lesson.moveHighlights || [];
  tutorialDemoStepIndex = 0;
  tutorialDemoGame = new Chess();
  if (!tutorialDemoStartFen || !tutorialDemoGame.load(tutorialDemoStartFen)) {
    tutorialDemoGame = null;
    throw new Error(`The chess demonstration for "${lesson.title}" has an invalid position.`);
  }
  tutorialDemoHighlights = lesson.highlightSquares || [];
  tutorialDemoFocusSquare = lesson.focusSquare || '';
  tutorialDemoFocusColor = lesson.focusColor || tutorialDemoGame.get(tutorialDemoFocusSquare)?.color || '';
  const legalTargets = getTutorialLegalTargets();
  tutorialDemoLegalTargets = legalTargets.destinations;
  tutorialDemoCaptureTargets = legalTargets.captures;
  renderBoard();
  updateTutorialPlaybackControls();
  document.querySelector('#tutorial-progress').max = learningContent.lessons.length;
  document.querySelector('#tutorial-progress').value = tutorialProgress;
  document.querySelector('#tutorial-step-label').textContent =
    `LESSON ${tutorialLessonIndex + 1} OF ${learningContent.lessons.length}`;
  document.querySelector('#tutorial-lesson-title').textContent = lesson.title;
  document.querySelector('#tutorial-lesson-text').textContent = lesson.text;
  document.querySelector('#tutorial-question').textContent = lesson.question;
  document.querySelector('#tutorial-demo-note').textContent = lesson.demoNote;
  document.querySelector('#tutorial-feedback').textContent = tutorialLessonIndex < tutorialProgress
    ? 'You completed this lesson before. Review it or move on.'
    : '';
  document.querySelector('#tutorial-question-feedback').textContent = '';
  document.querySelector('#tutorial-question-back').textContent = 'Back to demonstration';
  const choices = document.querySelector('#tutorial-choices');
  choices.replaceChildren();
  lesson.choices.forEach((choice, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = choice;
    button.addEventListener('click', () => {
      const questionFeedback = document.querySelector('#tutorial-question-feedback');
      if (index === lesson.answer) {
        tutorialProgress = Math.max(tutorialProgress, tutorialLessonIndex + 1);
        try {
          localStorage.setItem('openboard-tutorial-progress-v2', String(tutorialProgress));
        } catch (error) {
          console.error('Could not save tutorial progress:', error);
        }
        document.querySelector('#tutorial-progress').value = tutorialProgress;
        document.querySelector('#tutorial-feedback').textContent =
          `Correct! ${tutorialProgress} of ${learningContent.lessons.length} lessons complete.`;
        questionFeedback.textContent = 'Correct! Return to the board demonstration when you are ready.';
        choices.querySelectorAll('button').forEach((choiceButton) => { choiceButton.disabled = true; });
        document.querySelector('#tutorial-question-back').textContent = 'Continue lesson';
        document.querySelector('#tutorial-next').disabled = false;
        document.querySelector('#tutorial-next').textContent =
          tutorialLessonIndex === learningContent.lessons.length - 1 ? 'Finish tutorial' : 'Next lesson';
      } else {
        questionFeedback.textContent = 'Not quite. Look at the highlighted squares on the board and try again.';
      }
    });
    choices.append(button);
  });
  document.querySelector('#tutorial-previous').disabled = tutorialLessonIndex === 0;
  const alreadyCompleted = tutorialLessonIndex < tutorialProgress;
  const next = document.querySelector('#tutorial-next');
  next.disabled = !alreadyCompleted;
  next.textContent = tutorialLessonIndex === learningContent.lessons.length - 1
    ? 'Finish tutorial'
    : 'Next lesson';
}

function updateTutorialPlaybackControls() {
  const back = document.querySelector('#tutorial-step-back');
  const forward = document.querySelector('#tutorial-step-forward');
  const play = document.querySelector('#tutorial-play');
  const playing = tutorialPlaybackTimer !== null;
  const replaying = tutorialDemoMoves.length > 0 && tutorialDemoStepIndex >= tutorialDemoMoves.length;
  back.disabled = tutorialDemoStepIndex === 0;
  forward.disabled = tutorialDemoStepIndex >= tutorialDemoMoves.length;
  play.disabled = tutorialDemoMoves.length === 0;
  play.textContent = playing ? 'Pause' : replaying ? 'Replay' : 'Play';
  play.setAttribute('aria-label', playing ? 'Pause demonstration' : replaying ? 'Replay demonstration' : 'Play demonstration');
  play.setAttribute('aria-pressed', String(playing));

  const lastMove = tutorialDemoGame?.history({ verbose: true }).at(-1);
  const position = tutorialDemoStepIndex === 0
    ? 'Starting position'
    : `Step ${tutorialDemoStepIndex} of ${tutorialDemoMoves.length} · ${lastMove?.san || ''}`;
  document.querySelector('#tutorial-position').textContent = position;
  const lesson = learningContent.lessons[tutorialLessonIndex];
  const note = tutorialDemoStepIndex === 0
    ? lesson.demoNote
    : tutorialDemoMoveNotes[tutorialDemoStepIndex - 1] || `The highlighted squares show ${lastMove?.san || 'the latest move'}.`;
  const focusPiece = tutorialDemoGame?.get(tutorialDemoFocusSquare);
  const pieceNames = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
  const focusHint = tutorialDemoFocusSquare
    ? ` Dots show legal destinations for the highlighted ${pieceNames[focusPiece?.type] ?? 'piece'}; outlined squares show captures.`
    : '';
  document.querySelector('#tutorial-demo-note').textContent = `${note}${focusHint}`;
}

function stopTutorialPlayback() {
  if (tutorialPlaybackTimer !== null) clearInterval(tutorialPlaybackTimer);
  tutorialPlaybackTimer = null;
  const play = document.querySelector('#tutorial-play');
  if (play) {
    play.textContent = tutorialDemoStepIndex >= tutorialDemoMoves.length ? 'Replay' : 'Play';
    play.setAttribute('aria-label', tutorialDemoStepIndex >= tutorialDemoMoves.length ? 'Replay demonstration' : 'Play demonstration');
    play.setAttribute('aria-pressed', 'false');
  }
}

function tutorialMovePath(move) {
  const fromFile = move.from.charCodeAt(0) - 97;
  const fromRank = Number(move.from[1]);
  const toFile = move.to.charCodeAt(0) - 97;
  const toRank = Number(move.to[1]);
  const fileDistance = toFile - fromFile;
  const rankDistance = toRank - fromRank;
  const isStraightOrDiagonal = fileDistance === 0 || rankDistance === 0
    || Math.abs(fileDistance) === Math.abs(rankDistance);
  if (!isStraightOrDiagonal) return [move.from, move.to];

  const steps = Math.max(Math.abs(fileDistance), Math.abs(rankDistance));
  const squares = [];
  for (let step = 0; step <= steps; step += 1) {
    squares.push(`${String.fromCharCode(97 + fromFile + Math.sign(fileDistance) * step)}${fromRank + Math.sign(rankDistance) * step}`);
  }
  return squares;
}

function setTutorialDemoStep(stepIndex, keepPlaying = false) {
  if (!keepPlaying) stopTutorialPlayback();
  tutorialDemoGame = new Chess();
  if (!tutorialDemoGame.load(tutorialDemoStartFen)) {
    throw new Error(`The starting position for "${learningContent.lessons[tutorialLessonIndex].title}" could not be loaded.`);
  }
  const lesson = learningContent.lessons[tutorialLessonIndex];
  tutorialDemoFocusSquare = lesson.focusSquare || '';
  tutorialDemoFocusColor = lesson.focusColor
    || tutorialDemoGame.get(tutorialDemoFocusSquare)?.color
    || '';
  tutorialDemoStepIndex = Math.max(0, Math.min(tutorialDemoMoves.length, stepIndex));
  for (let index = 0; index < tutorialDemoStepIndex; index += 1) {
    const move = tutorialDemoGame.move(tutorialDemoMoves[index]);
    if (!move) {
      throw new Error(`Invalid tutorial move "${tutorialDemoMoves[index]}" in "${learningContent.lessons[tutorialLessonIndex].title}".`);
    }
    if (move.from === tutorialDemoFocusSquare && move.color === tutorialDemoFocusColor) {
      tutorialDemoFocusSquare = move.to;
    }
  }
  const legalTargets = getTutorialLegalTargets();
  tutorialDemoLegalTargets = legalTargets.destinations;
  tutorialDemoCaptureTargets = legalTargets.captures;
  if (tutorialDemoStepIndex === 0) {
    tutorialDemoHighlights = learningContent.lessons[tutorialLessonIndex].highlightSquares || [];
  } else {
    const move = tutorialDemoGame.history({ verbose: true }).at(-1);
    tutorialDemoHighlights = tutorialDemoMoveHighlights[tutorialDemoStepIndex - 1] || tutorialMovePath(move);
  }
  renderBoard();
  updateTutorialPlaybackControls();
}

function getTutorialLegalTargets() {
  if (!tutorialDemoGame || !tutorialDemoFocusSquare || !tutorialDemoFocusColor) {
    return { destinations: [], captures: [] };
  }
  const focusedPiece = tutorialDemoGame.get(tutorialDemoFocusSquare);
  if (!focusedPiece || focusedPiece.color !== tutorialDemoFocusColor) {
    return { destinations: [], captures: [] };
  }
  let legalMoveGame = tutorialDemoGame;
  if (tutorialDemoGame.turn() !== tutorialDemoFocusColor) {
    const fen = tutorialDemoGame.fen().split(' ');
    fen[1] = tutorialDemoFocusColor;
    fen[3] = '-';
    legalMoveGame = new Chess();
    if (!legalMoveGame.load(fen.join(' '))) {
      throw new Error(`Legal tutorial moves could not be calculated from ${tutorialDemoGame.fen()}.`);
    }
  }
  const moves = legalMoveGame.moves({ square: tutorialDemoFocusSquare, verbose: true });
  return {
    destinations: [...new Set(moves.map((move) => move.to))],
    captures: [...new Set(moves.filter((move) => move.captured).map((move) => move.to))],
  };
}

function startTutorialPlayback() {
  if (tutorialPlaybackTimer !== null) return;
  if (tutorialDemoStepIndex >= tutorialDemoMoves.length) setTutorialDemoStep(0);
  if (!tutorialDemoMoves.length) return;
  const speed = Number(document.querySelector('#tutorial-speed').value);
  tutorialPlaybackTimer = setInterval(() => {
    setTutorialDemoStep(tutorialDemoStepIndex + 1, true);
    if (tutorialDemoStepIndex >= tutorialDemoMoves.length) stopTutorialPlayback();
    updateTutorialPlaybackControls();
  }, 1000 / speed);
  updateTutorialPlaybackControls();
}

function restoreTutorialBoard() {
  if (!tutorialDemoGame) return;
  stopTutorialPlayback();
  tutorialDemoGame = null;
  tutorialDemoHighlights = [];
  tutorialDemoLegalTargets = [];
  tutorialDemoCaptureTargets = [];
  tutorialDemoStartFen = '';
  tutorialDemoMoves = [];
  tutorialDemoMoveNotes = [];
  tutorialDemoMoveHighlights = [];
  tutorialDemoFocusSquare = '';
  tutorialDemoFocusColor = '';
  tutorialDemoStepIndex = 0;
  renderBoard();
}

function closeBeginnerTutorial() {
  const dialog = document.querySelector('#tutorial-dialog');
  if (dialog.open) dialog.close();
  restoreTutorialBoard();
}

const academyPaths = [
  { id: 'fundamentals', label: 'Fundamentals' },
  { id: 'openings', label: 'Opening library' },
  { id: 'tactics', label: 'Tactics' },
  { id: 'strategy', label: 'Strategy' },
  { id: 'endgames', label: 'Endgames' },
];

function academyItemsForPath(path = academyPath) {
  if (path === 'fundamentals') return learningContent.lessons;
  return academyContent[path] ?? [];
}

function academyItemId(item, index) {
  return item.id ?? `${academyPath}-${index}`;
}

function saveAcademyProgress() {
  try {
    localStorage.setItem('openboard-academy-progress-v1', JSON.stringify([...academyProgress]));
  } catch (error) {
    console.error('Could not save chess academy progress:', error);
    showMessage('Progress not saved', 'Your browser could not save academy progress on this device.');
  }
}

function updateAcademyProgressDisplay() {
  const items = academyItemsForPath();
  const completed = items.filter((item, index) => academyProgress.has(academyItemId(item, index))).length;
  const next = items.find((item, index) => !academyProgress.has(academyItemId(item, index)));
  const allItems = [
    ...learningContent.lessons.map((item, index) => ({ id: `fundamentals-${index}`, path: 'fundamentals', title: item.title })),
    ...academyContent.openings.map((item) => ({ id: item.id, path: 'openings', title: item.name })),
    ...academyContent.tactics.map((item, index) => ({ id: `tactics-${index}`, path: 'tactics', title: item.name })),
    ...academyContent.strategy.map((item, index) => ({ id: `strategy-${index}`, path: 'strategy', title: item.name })),
    ...academyContent.endgames.map((item, index) => ({ id: `endgames-${index}`, path: 'endgames', title: item.name })),
  ];
  const totalCompleted = allItems.filter((item) => academyProgress.has(item.id)).length;
  document.querySelector('#academy-progress-label').textContent = next
    ? `${completed} of ${items.length} in this path · ${totalCompleted} of ${allItems.length} total`
    : `${completed} of ${items.length} in this path · ${totalCompleted} of ${allItems.length} total`;
  const progress = document.querySelector('#academy-progress');
  progress.max = Math.max(1, items.length);
  progress.value = completed;
  const weakArea = allItems
    .filter((item) => academyPerformance[item.id]?.attempts > 0)
    .sort((a, b) => {
      const scoreA = academyPerformance[a.id];
      const scoreB = academyPerformance[b.id];
      return (scoreA.correct / scoreA.attempts) - (scoreB.correct / scoreB.attempts);
    })[0];
  const recommendation = document.querySelector('#academy-recommendation');
  if (weakArea) {
    const stats = academyPerformance[weakArea.id];
    recommendation.textContent = `Review suggestion: ${weakArea.title} — ${stats.correct} correct of ${stats.attempts} exercise attempts. Progress is practice history, not a rating.`;
  } else if (next) {
    recommendation.textContent = `Suggested next: ${next.title ?? next.name}. Lessons marked “studied” are self-reported, not a mastery score.`;
  } else {
    recommendation.textContent = `This path is complete. Revisit any topic or choose another learning path.`;
  }
}

function renderAcademyNavigation() {
  const paths = document.querySelector('#academy-paths');
  paths.replaceChildren();
  for (const path of academyPaths) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'academy-path-button';
    button.textContent = path.label;
    button.setAttribute('aria-pressed', String(path.id === academyPath));
    button.addEventListener('click', () => {
      academyPath = path.id;
      academySelection = '';
      renderAcademy();
    });
    paths.append(button);
  }
  const lessonList = document.querySelector('#academy-lesson-list');
  lessonList.replaceChildren();
  for (const [index, item] of academyItemsForPath().entries()) {
    const id = academyItemId(item, index);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'academy-lesson-button';
    button.setAttribute('aria-current', String(id === academySelection));
    const number = document.createElement('span');
    number.textContent = String(index + 1).padStart(2, '0');
    const title = document.createElement('span');
    title.textContent = item.title ?? item.name;
    const completion = document.createElement('small');
    completion.textContent = academyProgress.has(id) ? 'Studied' : '';
    button.append(number, title, completion);
    button.addEventListener('click', () => {
      academySelection = id;
      academyStudyIndex = 0;
      academyVariationIndex = -1;
      renderAcademy();
    });
    lessonList.append(button);
  }
  updateAcademyProgressDisplay();
}

function addAcademyInfoCard(container, heading, body) {
  const card = document.createElement('article');
  card.className = 'academy-info-card';
  const title = document.createElement('strong');
  title.textContent = heading;
  const text = document.createElement('p');
  text.textContent = body;
  card.append(title, text);
  container.append(card);
}

function renderAcademyStudyBoard(study, lastMove) {
  const board = document.querySelector('#academy-study-board');
  board.replaceChildren();
  const position = study.board();
  const interactive = academyStudyTestMode && study.turn() === academyStudyTestColor;
  const legalTargets = academyStudySelectedSquare
    ? new Set(study.moves({ square: academyStudySelectedSquare, verbose: true }).map((move) => move.to))
    : new Set();
  const focusedSquares = new Set((academyCurrentOpening()?.squares.match(/\b[a-h][1-8]\b/g) ?? []));
  for (let rank = 0; rank < 8; rank += 1) {
    for (let file = 0; file < 8; file += 1) {
      const square = `${String.fromCharCode(97 + file)}${8 - rank}`;
      const piece = position[rank][file];
      const cell = document.createElement(interactive ? 'button' : 'div');
      if (interactive) cell.type = 'button';
      cell.className = `academy-study-square ${(rank + file) % 2 === 0 ? 'light' : 'dark'}`;
      cell.dataset.square = square;
      if (lastMove?.from === square) cell.classList.add('last-from');
      if (lastMove?.to === square) cell.classList.add('last-to');
      if (focusedSquares.has(square)) cell.classList.add('study-focus');
      if (academyStudySelectedSquare === square) cell.classList.add('selected');
      if (legalTargets.has(square)) {
        const target = document.createElement('span');
        target.className = piece ? 'move-target capture-target' : 'move-target';
        cell.append(target);
      }
      cell.setAttribute('role', 'gridcell');
      cell.setAttribute('aria-label', `${square}${piece ? `, ${piece.color === 'w' ? 'white' : 'black'} ${piece.type}` : ''}${legalTargets.has(square) ? ', legal move destination' : ''}`);
      if (interactive) {
        cell.addEventListener('click', () => {
          const currentPiece = study.get(square);
          if (academyStudySelectedSquare && legalTargets.has(square)) {
            const line = academyCurrentOpening();
            if (!line) throw new Error('The active opening line is unavailable.');
            const moves = academyVariationIndex >= 0
              ? line.alternatives[academyVariationIndex].moves
              : line.moves.map(([san]) => san);
            const expectedSan = moves[study.history().length];
            const candidate = study.moves({ square: academyStudySelectedSquare, verbose: true })
              .find((move) => move.to === square);
            if (!candidate) return;
            if (candidate.san !== expectedSan) {
              academyStudyNoteOverride = `${candidate.san} is legal, but this line expects ${expectedSan ?? 'no further book move'}. Try again, ask for a hint, or reveal the line move.`;
              renderAcademyStudyBoard(study, study.history({ verbose: true }).at(-1));
              document.querySelector('#academy-study-note').textContent = academyStudyNoteOverride;
              return;
            }
            const played = study.move({ from: academyStudySelectedSquare, to: square, promotion: 'q' });
            if (!played) throw new Error(`Could not apply legal opening test move ${candidate.san}.`);
            academyStudySelectedSquare = '';
            academyStudyHintStep = 0;
            academyStudyNoteOverride = academyVariationIndex < 0
              ? line.moves[study.history().length - 1]?.[1] ?? `${played.san} is legal. Compare the resulting position with the opening’s plan.`
              : `${played.san} is legal. Compare the resulting position with the ${line.name} variation.`;
            while (study.turn() !== academyStudyTestColor && study.history().length < moves.length) {
              const reply = study.move(moves[study.history().length]);
              if (!reply) throw new Error(`Illegal test-mode reply in ${line.name}: ${moves[study.history().length]}.`);
            }
            academyStudyIndex = study.history().length;
            if (academyStudyIndex >= moves.length) {
              academyProgress.add(line.id);
              saveAcademyProgress();
              renderAcademyNavigation();
              academyStudyNoteOverride += ' You completed the full line.';
            } else if (study.turn() !== academyStudyTestColor) {
              academyStudyNoteOverride += ' It is the opponent’s turn; use Next move to continue the line.';
            }
            renderAcademyOpeningStudy(line);
            return;
          }
          if (currentPiece?.color === academyStudyTestColor) {
            academyStudySelectedSquare = square;
            academyStudyNoteOverride = 'The highlighted dots show legal moves. Try the expected opening move without a hint.';
          } else {
            academyStudySelectedSquare = '';
          }
          renderAcademyStudyBoard(study, study.history({ verbose: true }).at(-1));
          if (academyStudyNoteOverride) document.querySelector('#academy-study-note').textContent = academyStudyNoteOverride;
        });
      }
      if (file === 0) {
        const coordinate = document.createElement('span');
        coordinate.className = `coordinate rank-coordinate ${(rank + file) % 2 === 0 ? 'on-light' : 'on-dark'}`;
        coordinate.textContent = String(8 - rank);
        cell.append(coordinate);
      }
      if (rank === 7) {
        const coordinate = document.createElement('span');
        coordinate.className = `coordinate file-coordinate ${(rank + file) % 2 === 0 ? 'on-light' : 'on-dark'}`;
        coordinate.textContent = String.fromCharCode(97 + file);
        cell.append(coordinate);
      }
      if (piece) {
        cell.append(createPieceElement(piece));
      }
      board.append(cell);
    }
  }
  if (lastMove) {
    const fromFile = lastMove.from.charCodeAt(0) - 97;
    const fromRank = 8 - Number(lastMove.from[1]);
    const toFile = lastMove.to.charCodeAt(0) - 97;
    const toRank = 8 - Number(lastMove.to[1]);
    const arrow = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    arrow.setAttribute('class', 'academy-board-arrow');
    arrow.setAttribute('viewBox', '0 0 800 800');
    arrow.setAttribute('aria-hidden', 'true');
    const marker = document.createElementNS('http://www.w3.org/2000/svg', 'marker');
    marker.setAttribute('id', 'academy-arrowhead');
    marker.setAttribute('markerWidth', '8');
    marker.setAttribute('markerHeight', '8');
    marker.setAttribute('refX', '5');
    marker.setAttribute('refY', '4');
    marker.setAttribute('orient', 'auto');
    const head = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    head.setAttribute('d', 'M0,0 L8,4 L0,8 Z');
    head.setAttribute('fill', '#d2ee72');
    marker.append(head);
    const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
    defs.append(marker);
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', String((fromFile + 0.5) * 100));
    line.setAttribute('y1', String((fromRank + 0.5) * 100));
    line.setAttribute('x2', String((toFile + 0.5) * 100));
    line.setAttribute('y2', String((toRank + 0.5) * 100));
    line.setAttribute('marker-end', 'url(#academy-arrowhead)');
    arrow.append(defs, line);
    board.append(arrow);
  }
}

function academyCurrentOpening() {
  return academyContent.openings.find((opening) => opening.id === academySelection);
}

function resetAcademyOpeningTest(opening, moveList) {
  academyStudyGame = new Chess();
  academyStudyIndex = 0;
  while (academyStudyGame.turn() !== academyStudyTestColor && academyStudyIndex < moveList.length) {
    const response = academyStudyGame.move(moveList[academyStudyIndex]);
    if (!response) throw new Error(`Illegal opening move at test setup in ${opening.name}.`);
    academyStudyIndex += 1;
  }
  academyStudySelectedSquare = '';
  academyStudyHintStep = 0;
  academyStudyNoteOverride = `Test mode · play as ${academyStudyTestColor === 'w' ? 'White' : 'Black'}. Your opening moves are checked against this legal line; a different legal move is not illegal chess.`;
}

function renderAcademyOpeningStudy(opening) {
  const detail = document.querySelector('#academy-lesson-detail');
  detail.replaceChildren();
  const heading = document.createElement('p');
  heading.className = 'eyebrow';
  heading.textContent = `${opening.side} repertoire · ${opening.level}`;
  const title = document.createElement('h3');
  title.textContent = opening.name;
  const style = document.createElement('p');
  style.textContent = `Style: ${opening.style}`;
  const infoGrid = document.createElement('div');
  infoGrid.className = 'academy-info-grid';
  addAcademyInfoCard(infoGrid, 'Main ideas', opening.ideas);
  addAcademyInfoCard(infoGrid, 'Plans for both sides', opening.plans);
  addAcademyInfoCard(infoGrid, 'Advantages', opening.advantages);
  addAcademyInfoCard(infoGrid, 'Trade-offs', opening.disadvantages);
  addAcademyInfoCard(infoGrid, 'Important squares', opening.squares);
  addAcademyInfoCard(infoGrid, 'Common mistakes', opening.mistakes);
  addAcademyInfoCard(infoGrid, 'Tactical opportunities', opening.tactics);
  addAcademyInfoCard(infoGrid, 'If they deviate', opening.unexpected);
  const studyLayout = document.createElement('div');
  studyLayout.className = 'academy-study-layout';
  const boardAndControls = document.createElement('div');
  boardAndControls.className = 'academy-board-and-controls';
  const board = document.createElement('div');
  board.className = 'academy-study-board';
  board.id = 'academy-study-board';
  board.setAttribute('role', 'grid');
  const controls = document.createElement('div');
  controls.className = 'academy-study-controls';
  const linePanel = document.createElement('div');
  linePanel.className = 'academy-study-line';
  const lineTitle = document.createElement('strong');
  lineTitle.id = 'academy-study-position';
  const note = document.createElement('p');
  note.id = 'academy-study-note';
  note.className = 'academy-move-note';
  const variations = document.createElement('div');
  variations.className = 'academy-variation-list';
  for (const [index, variation] of opening.alternatives.entries()) {
    const variationButton = document.createElement('button');
    variationButton.type = 'button';
    variationButton.className = 'academy-variation';
    variationButton.textContent = variation.name;
    variationButton.setAttribute('aria-pressed', String(academyVariationIndex === index));
    variationButton.addEventListener('click', () => {
      academyStudyTestMode = false;
      academyStudyNoteOverride = '';
      academyVariationIndex = index;
      academyStudyIndex = 0;
      renderAcademy();
    });
    variations.append(variationButton);
  }
  const mainLineButton = document.createElement('button');
  mainLineButton.type = 'button';
  mainLineButton.className = 'academy-variation';
  mainLineButton.textContent = 'Main line';
  mainLineButton.setAttribute('aria-pressed', String(academyVariationIndex === -1));
  mainLineButton.addEventListener('click', () => {
    academyStudyTestMode = false;
    academyStudyNoteOverride = '';
    academyVariationIndex = -1;
    academyStudyIndex = 0;
    renderAcademy();
  });
  variations.prepend(mainLineButton);
  const moveList = academyVariationIndex >= 0
    ? opening.alternatives[academyVariationIndex].moves
    : opening.moves.map(([san]) => san);
  const actions = document.createElement('div');
  for (const [label, action, disabled] of [
    ['Restart', 'restart', false],
    ['← Back', 'back', academyStudyIndex === 0 || (academyStudyTestMode && academyStudyTestColor === 'b' && academyStudyIndex === 1)],
    ['Next move →', 'next', academyStudyIndex >= moveList.length],
    ['Play line', 'play', false],
  ]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.disabled = disabled;
    button.addEventListener('click', () => {
      if (action === 'play') {
        if (academyStudyTestMode) return;
        if (academyPlaybackTimer) {
          window.clearInterval(academyPlaybackTimer);
          academyPlaybackTimer = null;
          button.textContent = 'Play line';
          return;
        }
        button.textContent = 'Pause';
        academyPlaybackTimer = window.setInterval(() => {
          if (academyStudyIndex >= moveList.length || !academyDialog.open) {
            window.clearInterval(academyPlaybackTimer);
            academyPlaybackTimer = null;
            renderAcademy();
            return;
          }
          academyStudyIndex += 1;
          renderAcademy();
        }, 1300);
        return;
      }
      if (academyPlaybackTimer) {
        window.clearInterval(academyPlaybackTimer);
        academyPlaybackTimer = null;
      }
      academyStudyNoteOverride = '';
      if (academyStudyTestMode && action === 'restart') {
        resetAcademyOpeningTest(opening, moveList);
        renderAcademyOpeningStudy(opening);
        return;
      }
      if (academyStudyTestMode && action === 'back') {
        const previousIndex = Math.max(0, academyStudyIndex - 1);
        academyStudyGame = new Chess();
        for (let index = 0; index < previousIndex; index += 1) {
          if (!academyStudyGame.move(moveList[index])) throw new Error(`Could not rewind opening line ${opening.name}.`);
        }
        while (academyStudyGame.history().length > 0 && academyStudyGame.turn() !== academyStudyTestColor) {
          academyStudyGame.undo();
        }
        academyStudyIndex = academyStudyGame.history().length;
        academyStudySelectedSquare = '';
        renderAcademyOpeningStudy(opening);
        return;
      }
      academyStudyIndex = action === 'restart' ? 0
        : Math.max(0, Math.min(moveList.length, academyStudyIndex + (action === 'next' ? 1 : -1)));
      renderAcademy();
    });
    controls.append(button);
  }
  const testControls = document.createElement('div');
  testControls.className = 'academy-test-controls';
  const testButton = document.createElement('button');
  testButton.type = 'button';
  testButton.className = 'academy-action';
  testButton.textContent = academyStudyTestMode ? 'Exit line test' : 'Test yourself';
  testButton.addEventListener('click', () => {
    academyStudyTestMode = !academyStudyTestMode;
    academyStudySelectedSquare = '';
    academyStudyHintStep = 0;
    academyStudyNoteOverride = '';
    if (academyStudyTestMode) {
      academyStudyTestColor = sideSelect.value;
      resetAcademyOpeningTest(opening, moveList);
      renderAcademyOpeningStudy(opening);
      return;
    }
    renderAcademy();
  });
  const sideSelect = document.createElement('select');
  sideSelect.className = 'academy-test-side';
  sideSelect.setAttribute('aria-label', 'Choose side for opening test');
  sideSelect.innerHTML = '<option value="w">Test as White</option><option value="b">Test as Black</option>';
  sideSelect.value = academyStudyTestColor;
  sideSelect.hidden = !academyStudyTestMode;
  sideSelect.addEventListener('change', () => {
    if (!academyStudyTestMode) return;
    academyStudyTestColor = sideSelect.value;
    resetAcademyOpeningTest(opening, moveList);
    renderAcademyOpeningStudy(opening);
  });
  const hintButton = document.createElement('button');
  hintButton.type = 'button';
  hintButton.className = 'academy-action';
  hintButton.textContent = 'Test hint';
  hintButton.hidden = !academyStudyTestMode;
  hintButton.addEventListener('click', () => {
    const expectedSan = moveList[academyStudyGame.history().length];
    if (!expectedSan) return;
    academyStudyHintStep = Math.min(2, academyStudyHintStep + 1);
    if (academyStudyHintStep === 1) academyStudyNoteOverride = `Hint 1 · ${opening.ideas}`;
    else {
      const expectedMove = academyStudyGame.moves({ verbose: true }).find((move) => move.san === expectedSan);
      academyStudyNoteOverride = expectedMove
        ? `Hint 2 · The line moves a ${expectedMove.piece} from ${expectedMove.from}. Try to choose the destination yourself.`
        : `Hint 2 · Consider the main idea: ${opening.ideas}`;
    }
    renderAcademyOpeningStudy(opening);
  });
  const revealButton = document.createElement('button');
  revealButton.type = 'button';
  revealButton.className = 'academy-action';
  revealButton.textContent = 'Show line move';
  revealButton.hidden = !academyStudyTestMode;
  revealButton.addEventListener('click', () => {
    const ply = academyStudyGame.history().length;
    const expectedSan = moveList[ply];
    if (!expectedSan) return;
    const expectedMove = academyStudyGame.moves({ verbose: true }).find((move) => move.san === expectedSan);
    academyStudyNoteOverride = `Line answer: ${expectedSan}. ${academyVariationIndex < 0 ? opening.moves[ply]?.[1] ?? opening.unexpected : opening.unexpected}`;
    if (expectedMove) {
      suggestedMove = { from: expectedMove.from, to: expectedMove.to };
      renderBoard();
    }
    renderAcademyOpeningStudy(opening);
  });
  testControls.append(testButton, sideSelect, hintButton, revealButton);
  actions.append(testControls);
  boardAndControls.append(board, controls);
  linePanel.append(lineTitle, variations, note);
  studyLayout.append(boardAndControls, linePanel);
  const practiceButton = document.createElement('button');
  practiceButton.type = 'button';
  practiceButton.className = 'academy-action primary';
  practiceButton.textContent = 'Practice this opening against a bot';
  practiceButton.addEventListener('click', () => {
    pendingPracticeOpening = opening;
    academyDialog.close();
    openPracticeSetup();
  });
  const markButton = document.createElement('button');
  markButton.type = 'button';
  markButton.className = 'academy-action';
  markButton.textContent = academyProgress.has(opening.id) ? 'Studied ✓' : 'Mark opening studied';
  markButton.addEventListener('click', () => {
    academyProgress.add(opening.id);
    saveAcademyProgress();
    renderAcademy();
  });
  actions.append(practiceButton, markButton);
  detail.append(heading, title, style, infoGrid, studyLayout, actions);
  if (!academyStudyTestMode) academyStudyGame = new Chess();
  let latest = null;
  if (!academyStudyTestMode) {
    for (let index = 0; index < academyStudyIndex; index += 1) {
      const san = moveList[index];
      latest = academyStudyGame.move(san);
      if (!latest) throw new Error(`Invalid opening move "${san}" in ${opening.name}.`);
    }
  } else {
    latest = academyStudyGame.history({ verbose: true }).at(-1);
  }
  renderAcademyStudyBoard(academyStudyGame, latest);
  lineTitle.textContent = academyStudyIndex === 0
    ? 'Starting position'
    : `Move ${Math.ceil(academyStudyIndex / 2)} · ${latest?.san ?? ''} · ${academyStudyIndex} of ${moveList.length}`;
  if (academyStudyNoteOverride) {
    note.textContent = academyStudyNoteOverride;
  } else if (academyVariationIndex >= 0) {
    note.textContent = 'This is a legal alternative line. Move-by-move notes are provided for the main line; compare this branch to see how the position changes.';
  } else {
    note.textContent = academyStudyIndex === 0
      ? 'White moves first. Select “Next move” to see the first move and why it is played.'
      : opening.moves[academyStudyIndex - 1][1];
  }
  const nextButton = controls.querySelector('button:nth-child(3)');
  if (nextButton) nextButton.disabled = academyStudyTestMode || academyStudyIndex >= moveList.length;
  controls.querySelector('button:nth-child(4)').disabled = academyStudyTestMode;
  testButton.textContent = academyStudyTestMode ? 'Exit line test' : 'Test yourself';
  sideSelect.hidden = !academyStudyTestMode;
  hintButton.hidden = !academyStudyTestMode;
  revealButton.hidden = !academyStudyTestMode;
}

function renderAcademyPuzzleBoard(boardElement) {
  boardElement.replaceChildren();
  const position = academyPuzzleGame.board();
  const legalTargets = academyPuzzleSelected
    ? new Set(academyPuzzleGame.moves({ square: academyPuzzleSelected, verbose: true }).map((move) => move.to))
    : new Set();
  for (let rank = 0; rank < 8; rank += 1) {
    for (let file = 0; file < 8; file += 1) {
      const square = `${String.fromCharCode(97 + file)}${8 - rank}`;
      const piece = position[rank][file];
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = `academy-study-square ${(rank + file) % 2 === 0 ? 'light' : 'dark'}`;
      cell.dataset.square = square;
      cell.setAttribute('role', 'gridcell');
      cell.setAttribute('aria-label', `${square}${piece ? `, ${piece.color === 'w' ? 'white' : 'black'} ${piece.type}` : ''}${legalTargets.has(square) ? ', legal move destination' : ''}`);
      if (academyPuzzleSelected === square) cell.classList.add('selected');
      if (legalTargets.has(square)) {
        const target = document.createElement('span');
        target.className = piece ? 'move-target capture-target' : 'move-target';
        cell.append(target);
      }
      if (piece) {
        cell.append(createPieceElement(piece));
      }
      cell.addEventListener('click', () => {
        const puzzleStatus = document.querySelector('#academy-puzzle-status');
        if (academyPuzzleSelected && legalTargets.has(square)) {
          const isSolution = academyPuzzleSelected === academyPuzzleData.from && square === academyPuzzleData.to;
          if (isSolution) {
            const move = academyPuzzleGame.move({ from: academyPuzzleSelected, to: square, promotion: 'q' });
            if (!move || !academyPuzzleGame.in_checkmate()) {
              throw new Error(`The academy puzzle solution ${academyPuzzleData.from}-${academyPuzzleData.to} is not checkmate.`);
            }
            academyPuzzleSelected = '';
            puzzleStatus.textContent = `Correct: ${move.san} is checkmate. ${academyPuzzleData.hint}`;
            recordAcademyExerciseAttempt(true);
            academyProgress.add(academySelection);
            saveAcademyProgress();
            renderAcademyNavigation();
            renderAcademyPuzzleBoard(boardElement);
            return;
          }
          recordAcademyExerciseAttempt(false);
          puzzleStatus.textContent = 'That is legal, but it does not solve this mate-in-one. Try another move or use a hint.';
          academyPuzzleSelected = '';
        } else if (piece?.color === 'w') {
          academyPuzzleSelected = square;
          puzzleStatus.textContent = 'The highlighted squares are legal destinations. Find the move that checkmates.';
        } else {
          academyPuzzleSelected = '';
        }
        renderAcademyPuzzleBoard(boardElement);
      });
      boardElement.append(cell);
    }
  }
}

function renderAcademyExerciseBoard(boardElement, game, selectedSquare, onSquare, focusSquares = []) {
  boardElement.replaceChildren();
  const position = game.board();
  const legalTargets = selectedSquare
    ? new Set(game.moves({ square: selectedSquare, verbose: true }).map((move) => move.to))
    : new Set();
  for (let rank = 0; rank < 8; rank += 1) {
    for (let file = 0; file < 8; file += 1) {
      const square = `${String.fromCharCode(97 + file)}${8 - rank}`;
      const piece = position[rank][file];
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = `academy-study-square ${(rank + file) % 2 === 0 ? 'light' : 'dark'}`;
      if (focusSquares.includes(square)) cell.classList.add('study-focus');
      if (selectedSquare === square) cell.classList.add('selected');
      cell.setAttribute('role', 'gridcell');
      cell.setAttribute('aria-label', `${square}${piece ? `, ${piece.color === 'w' ? 'white' : 'black'} ${piece.type}` : ''}${legalTargets.has(square) ? ', legal move destination' : ''}`);
      if (legalTargets.has(square)) {
        const target = document.createElement('span');
        target.className = piece ? 'move-target capture-target' : 'move-target';
        cell.append(target);
      }
      if (file === 0) {
        const coordinate = document.createElement('span');
        coordinate.className = `coordinate rank-coordinate ${(rank + file) % 2 === 0 ? 'on-light' : 'on-dark'}`;
        coordinate.textContent = String(8 - rank);
        cell.append(coordinate);
      }
      if (rank === 7) {
        const coordinate = document.createElement('span');
        coordinate.className = `coordinate file-coordinate ${(rank + file) % 2 === 0 ? 'on-light' : 'on-dark'}`;
        coordinate.textContent = String.fromCharCode(97 + file);
        cell.append(coordinate);
      }
      if (piece) {
        cell.append(createPieceElement(piece));
      }
      cell.addEventListener('click', () => onSquare(square, game.get(square), legalTargets.has(square)));
      boardElement.append(cell);
    }
  }
}

function addAcademyTacticalExercise(detail, exercise) {
  const section = document.createElement('section');
  section.className = 'academy-puzzle-exercise';
  const heading = document.createElement('h4');
  heading.textContent = exercise.kind === 'move' ? 'Find the tactical move' : 'Spot the tactical feature';
  const intro = document.createElement('p');
  intro.textContent = exercise.prompt
    ?? 'Find the legal move that demonstrates this motif. This is a curated motif exercise, not an engine claim that this is the only good move in chess.';
  const board = document.createElement('div');
  board.className = 'academy-study-board academy-puzzle-board';
  board.setAttribute('role', 'grid');
  const controls = document.createElement('div');
  controls.className = 'academy-study-controls';
  const hintButton = document.createElement('button');
  hintButton.type = 'button';
  hintButton.textContent = 'Hint';
  const revealButton = document.createElement('button');
  revealButton.type = 'button';
  revealButton.textContent = 'Reveal answer';
  const restartButton = document.createElement('button');
  restartButton.type = 'button';
  restartButton.textContent = 'Restart';
  const status = document.createElement('p');
  status.className = 'academy-move-note';
  let game = new Chess(exercise.fen);
  let selected = '';
  let hintStep = 0;
  let complete = false;
  const render = (focus = []) => renderAcademyExerciseBoard(board, game, selected, (square, piece, isLegalTarget) => {
    if (complete) return;
    if (exercise.kind === 'identify') {
      selected = piece ? square : '';
      if (square === exercise.square) {
        complete = true;
        selected = '';
        status.textContent = `Correct. ${exercise.explanation}`;
        recordAcademyExerciseAttempt(true);
        academyProgress.add(academySelection);
        saveAcademyProgress();
        renderAcademyNavigation();
      } else {
        if (piece) recordAcademyExerciseAttempt(false);
        status.textContent = piece ? `You selected the ${piece.color === 'w' ? 'white' : 'black'} ${piece.type} on ${square}. Trace the relevant line or protection relationship.` : 'Select a piece to inspect it.';
      }
      render(hintStep >= 3 && !complete ? [exercise.square] : []);
      return;
    }
    if (selected && isLegalTarget) {
      if (selected !== exercise.from || square !== exercise.to) {
        recordAcademyExerciseAttempt(false);
        status.textContent = 'That move is legal, but it does not demonstrate the target motif in this exercise. Try another move; legal chess alternatives are not necessarily mistakes.';
        selected = '';
        render(hintStep >= 3 ? [exercise.from, exercise.to] : []);
        return;
      }
      const move = game.move({ from: selected, to: square, promotion: 'q' });
      if (!move || move.san !== exercise.san) throw new Error(`Tactical exercise solution is inconsistent for ${academySelection}.`);
      complete = true;
      selected = '';
      status.textContent = `Correct: ${move.san}. ${exercise.explanation}`;
      recordAcademyExerciseAttempt(true);
      academyProgress.add(academySelection);
      saveAcademyProgress();
      renderAcademyNavigation();
      render([exercise.from, exercise.to]);
      return;
    }
    selected = piece?.color === game.turn() ? square : '';
    status.textContent = selected
      ? 'The dots show legal destinations. Look for the move that matches the motif.'
      : 'Select a piece whose turn it is to move.';
    render(hintStep >= 3 ? [exercise.from, exercise.to].filter(Boolean) : []);
  });
  hintButton.addEventListener('click', () => {
    hintStep = Math.min(3, hintStep + 1);
    status.textContent = hintStep === 1
      ? `Hint 1: Look for the relationship described by this motif. ${exercise.hint}`
      : hintStep === 2
        ? `Hint 2: ${exercise.hint}`
        : exercise.kind === 'move'
          ? `Hint 3: Consider the move ${exercise.from} to ${exercise.to}, then verify it is legal.`
          : `Hint 3: Inspect ${exercise.square}.`;
    render(hintStep >= 3 && !complete ? [exercise.from, exercise.to, exercise.square].filter(Boolean) : []);
  });
  revealButton.addEventListener('click', () => {
    if (exercise.kind === 'move') {
      status.textContent = `Answer: ${exercise.san}. ${exercise.explanation}`;
      selected = exercise.from;
      render([exercise.from, exercise.to]);
    } else {
      status.textContent = `Answer: ${exercise.square}. ${exercise.explanation}`;
      render([exercise.square]);
    }
  });
  restartButton.addEventListener('click', () => {
    game = new Chess(exercise.fen);
    selected = '';
    hintStep = 0;
    complete = false;
    status.textContent = 'Try the position again. Read the prompt and inspect the board before asking for a hint.';
    render();
  });
  controls.append(hintButton, revealButton, restartButton);
  status.textContent = 'Select a piece to see its legal moves, or select the piece that matches the prompt.';
  section.append(heading, intro, board, controls, status);
  detail.append(section);
  render();
}

function addAcademyPositionLab(detail, fen, title) {
  const section = document.createElement('section');
  section.className = 'academy-puzzle-exercise';
  const heading = document.createElement('h4');
  heading.textContent = 'Explore this position';
  const intro = document.createElement('p');
  intro.textContent = `Move pieces on the board to explore “${title}.” All moves are validated by the chess rules. This is a study sandbox, not an engine evaluation or a claim that one move is best.`;
  const board = document.createElement('div');
  board.className = 'academy-study-board academy-puzzle-board';
  board.setAttribute('role', 'grid');
  const controls = document.createElement('div');
  controls.className = 'academy-study-controls';
  const undoButton = document.createElement('button');
  undoButton.type = 'button';
  undoButton.textContent = 'Undo';
  const restartButton = document.createElement('button');
  restartButton.type = 'button';
  restartButton.textContent = 'Restart position';
  const hintButton = document.createElement('button');
  hintButton.type = 'button';
  hintButton.textContent = 'What should I inspect?';
  const status = document.createElement('p');
  status.className = 'academy-move-note';
  const history = document.createElement('p');
  history.className = 'academy-move-note';
  history.setAttribute('aria-label', 'Exploration move history');
  let game = new Chess(fen);
  let selected = '';
  const updateHistory = () => {
    const sans = game.history();
    history.textContent = sans.length
      ? `Exploration: ${sans.map((san, index) => `${index % 2 === 0 ? `${Math.floor(index / 2) + 1}. ` : ''}${san}`).join(' ')}`
      : 'Exploration move history appears here.';
    undoButton.disabled = sans.length === 0;
  };
  const render = () => renderAcademyExerciseBoard(board, game, selected, (square, piece, isLegalTarget) => {
    if (selected && isLegalTarget) {
      const move = game.move({ from: selected, to: square, promotion: 'q' });
      if (!move) throw new Error(`Could not apply legal study move from ${selected} to ${square}.`);
      selected = '';
      status.textContent = move.san.includes('#')
        ? `${move.san} is checkmate in this position.`
        : move.san.includes('+')
          ? `${move.san} gives check. Check the opponent’s legal replies before planning further.`
          : move.captured
            ? `${move.san} captures a ${move.captured}. Recount the material and inspect the new lines.`
            : `${move.san} is legal. Inspect what it attacks, what it leaves undefended, and how the pawn structure changes.`;
      render();
      updateHistory();
      return;
    }
    selected = piece?.color === game.turn() ? square : '';
    status.textContent = selected
      ? `Selected ${piece.type} on ${square}. The dots show its legal moves.`
      : `It is ${game.turn() === 'w' ? 'White' : 'Black'} to move. Select a piece to inspect legal moves.`;
    render();
  });
  undoButton.addEventListener('click', () => {
    game.undo();
    selected = '';
    status.textContent = 'Last move undone. Compare the position before and after that decision.';
    render();
    updateHistory();
  });
  restartButton.addEventListener('click', () => {
    game = new Chess(fen);
    selected = '';
    status.textContent = 'Position restored. Try a different legal plan.';
    render();
    updateHistory();
  });
  hintButton.addEventListener('click', () => {
    const moves = game.moves({ verbose: true });
    const checks = moves.filter((move) => move.san.includes('+') || move.san.includes('#')).map((move) => move.san);
    const captures = moves.filter((move) => move.captured).map((move) => move.san);
    const details = [
      checks.length ? `Legal checks: ${checks.slice(0, 5).join(', ')}.` : 'There is no immediate legal check.',
      captures.length ? `Legal captures: ${captures.slice(0, 5).join(', ')}.` : 'There is no immediate legal capture.',
      `There are ${moves.length} legal moves. Compare king safety, piece activity, and pawn routes without assuming an engine-backed best move.`,
    ];
    status.textContent = details.join(' ');
  });
  controls.append(undoButton, restartButton, hintButton);
  section.append(heading, intro, board, controls, status, history);
  detail.append(section);
  render();
  updateHistory();
}

function addAcademyPuzzleExercise(detail) {
  const section = document.createElement('section');
  section.className = 'academy-puzzle-exercise';
  const heading = document.createElement('h4');
  heading.textContent = 'General forcing-move warm-up';
  const intro = document.createElement('p');
  intro.textContent = 'Try a verified mate-in-one position. This practices checking forcing moves and calculating the result; it is not labeled as a specific tactic motif.';
  const startButton = document.createElement('button');
  startButton.type = 'button';
  startButton.className = 'academy-action primary';
  startButton.textContent = 'Load a mate-in-one exercise';
  const content = document.createElement('div');
  content.className = 'academy-puzzle-content';
  content.hidden = true;
  const board = document.createElement('div');
  board.className = 'academy-study-board academy-puzzle-board';
  board.setAttribute('role', 'grid');
  const controls = document.createElement('div');
  controls.className = 'academy-study-controls';
  const hintButton = document.createElement('button');
  hintButton.type = 'button';
  hintButton.textContent = 'Hint';
  const revealButton = document.createElement('button');
  revealButton.type = 'button';
  revealButton.textContent = 'Reveal move';
  const status = document.createElement('p');
  status.className = 'academy-move-note';
  status.id = 'academy-puzzle-status';
  hintButton.addEventListener('click', () => {
    academyPuzzleHintStep = Math.min(2, academyPuzzleHintStep + 1);
    status.textContent = academyPuzzleHintStep === 1
      ? `Hint: ${academyPuzzleData.hint}`
      : `Hint 2: the mate is delivered by moving from ${academyPuzzleData.from}.`;
  });
  revealButton.addEventListener('click', () => {
    status.textContent = `The solution is ${academyPuzzleData.from} to ${academyPuzzleData.to}. Check that the move is legal, then play it on the board.`;
    academyPuzzleSelected = academyPuzzleData.from;
    renderAcademyPuzzleBoard(board);
  });
  controls.append(hintButton, revealButton);
  content.append(board, controls, status);
  startButton.addEventListener('click', () => {
    const choices = puzzlePositions.filter((puzzle) => puzzle.fen.includes(' w '));
    academyPuzzleData = choices[Math.floor(Math.random() * choices.length)];
    academyPuzzleGame = new Chess(academyPuzzleData.fen);
    academyPuzzleSelected = '';
    academyPuzzleHintStep = 0;
    content.hidden = false;
    status.textContent = 'Find the checkmate in one. Select one of White’s pieces to see its legal destinations.';
    renderAcademyPuzzleBoard(board);
  });
  section.append(heading, intro, startButton, content);
  detail.append(section);
}

function renderAcademyLessonDetail(item, index) {
  const detail = document.querySelector('#academy-lesson-detail');
  detail.replaceChildren();
  const id = academyItemId(item, index);
  const title = document.createElement('h3');
  title.textContent = item.title ?? item.name;
  const eyebrow = document.createElement('p');
  eyebrow.className = 'eyebrow';
  eyebrow.textContent = academyPath === 'fundamentals' ? `FUNDAMENTALS · LESSON ${index + 1}` : `${academyPath.toUpperCase()} · STUDY NOTE`;
  const explanation = document.createElement('p');
  explanation.textContent = item.text ?? item.idea;
  detail.append(eyebrow, title, explanation);
  if (academyPath === 'fundamentals') {
    const demo = document.createElement('p');
    demo.textContent = `${item.demoNote} Use the existing interactive beginner lesson for its board demonstration and knowledge check.`;
    detail.append(demo);
    const lessonButton = document.createElement('button');
    lessonButton.type = 'button';
    lessonButton.className = 'academy-action primary';
    lessonButton.textContent = 'Open interactive board lesson';
    lessonButton.addEventListener('click', () => {
      tutorialLessonIndex = index;
      renderBeginnerLesson();
      academyDialog.close();
      document.querySelector('#tutorial-dialog').showModal();
    });
    detail.append(lessonButton);
  } else {
    const note = document.createElement('p');
    note.textContent = academyPath === 'tactics'
      ? 'Look for forcing moves, targets, and defensive resources. The board exercise checks the stated motif or asks you to identify a real feature; it does not pretend to provide engine analysis.'
      : academyPath === 'endgames'
        ? 'Explore legal king, rook, and pawn moves. Count the moves accurately, check the promotion race, and compare the position after each decision.'
        : 'Inspect legal moves, piece activity, king safety, and pawn structure. Use the board to compare plans rather than guessing at an engine evaluation.';
    detail.append(note);
    if (academyPath === 'tactics') {
      const exercise = academyContent.tacticalExercises[item.name];
      if (exercise) addAcademyTacticalExercise(detail, exercise);
      else addAcademyPuzzleExercise(detail);
    } else {
      const positions = academyContent.studyPositions[academyPath];
      if (!positions?.[index]) throw new Error(`Missing verified study position for ${academyPath} lesson ${index + 1}.`);
      addAcademyPositionLab(detail, positions[index], item.name);
    }
  }
  const markButton = document.createElement('button');
  markButton.type = 'button';
  markButton.className = 'academy-action';
  markButton.textContent = academyProgress.has(id) ? 'Studied ✓' : 'Mark lesson studied';
  markButton.addEventListener('click', () => {
    academyProgress.add(id);
    saveAcademyProgress();
    renderAcademy();
  });
  detail.append(markButton);
}

function renderAcademy() {
  renderAcademyNavigation();
  const index = academyItemsForPath().findIndex((item, itemIndex) => academyItemId(item, itemIndex) === academySelection);
  if (index < 0) {
    document.querySelector('#academy-lesson-detail').innerHTML =
      '<p class="eyebrow">CHOOSE A LESSON</p><h3>Build your chess understanding</h3><p>Start with the fundamentals, play through a legal opening line on the board, or study tactics, strategy, and endgames.</p>';
    return;
  }
  const item = academyItemsForPath()[index];
  if (academyPath === 'openings') renderAcademyOpeningStudy(item);
  else renderAcademyLessonDetail(item, index);
}

function openChessAcademy() {
  try {
    const storedProgress = JSON.parse(localStorage.getItem('openboard-academy-progress-v1') || '[]');
    academyProgress = new Set(Array.isArray(storedProgress) ? storedProgress.filter((id) => typeof id === 'string') : []);
    const storedPerformance = JSON.parse(localStorage.getItem('openboard-academy-performance-v1') || '{}');
    academyPerformance = storedPerformance && typeof storedPerformance === 'object' && !Array.isArray(storedPerformance)
      ? storedPerformance
      : {};
  } catch (error) {
    console.error('Could not load chess academy progress:', error);
    academyProgress = new Set();
    academyPerformance = {};
    showMessage('Progress unavailable', 'Saved academy progress could not be read; the current session can still be used.');
  }
  academyPath = 'fundamentals';
  academySelection = academyItemId(learningContent.lessons[0], 0);
  renderAcademy();
  academyDialog.showModal();
}

function openBeginnerTutorial() {
  tutorialLessonIndex = tutorialProgress >= learningContent.lessons.length ? 0 : tutorialProgress;
  renderBeginnerLesson();
  document.querySelector('#tutorial-dialog').showModal();
  boardElement.scrollIntoView({
    block: window.matchMedia('(max-width: 850px)').matches ? 'start' : 'center',
  });
}

function practiceRulesAreStandard() {
  return activeBoardSize === 8
    && !customRules.noDraws
    && customRules.customPieces.length === 0
    && Object.entries(defaultCustomRules.pieceMovements).every(([piece, sides]) =>
      JSON.stringify(customRules.pieceMovements[piece]) === JSON.stringify(sides));
}

function openPracticeSetup() {
  if (onlineMode || onlineSpectating) {
    showMessage('Guided practice unavailable', 'Leave your online game before starting a guided bot practice.');
    return;
  }
  if (!practiceRulesAreStandard()) {
    showMessage('Guided practice uses standard chess', 'Choose standard 8×8 chess in Custom Rules before starting a guided practice game.');
    return;
  }
  document.querySelector('#practice-objective').value = pendingPracticeOpening ? 'opening' : 'beginner';
  document.querySelector('#practice-objective').dispatchEvent(new Event('change'));
  practiceSetupDialog.showModal();
}

function startGuidedPractice() {
  if (onlineMode || onlineSpectating || !practiceRulesAreStandard()) {
    practiceSetupDialog.close();
    openPracticeSetup();
    return;
  }
  const botId = practiceBotSelect.value;
  const bot = bots[botId];
  if (!bot) throw new Error(`Unknown guided-practice opponent: ${botId}`);
  practiceObjective = document.querySelector('#practice-objective').value;
  practiceMode = practiceObjective !== 'free';
  practiceGame = true;
  practiceLastHumanMove = null;
  practiceLastBotMove = null;
  practiceLastMessage = '';
  practiceCoachAuto = document.querySelector('#practice-auto-coach').checked;
  practiceCoachFrequency = document.querySelector('#practice-coach-frequency').value;
  practiceHintsEnabled = document.querySelector('#practice-hints-enabled').checked;
  practiceHintStep = 0;
  practiceHintMove = null;
  activePracticeOpening = pendingPracticeOpening;
  practiceOpeningOnBook = Boolean(activePracticeOpening);
  pendingPracticeOpening = null;
  difficultySelect.value = botId;
  playerColor = document.querySelector('#practice-color').value;
  flipped = playerColor === 'b';
  playColorSelect.value = playerColor;
  timeControlSelect.value = '0';
  practiceSetupDialog.close();
  difficultySelect.dispatchEvent(new Event('change'));
  playColorSelect.disabled = true;
  timeControlSelect.disabled = true;
  difficultySelect.disabled = true;
  document.querySelector('#custom-rules-open').disabled = true;
  practiceCoachHome.append(practiceCoachElement);
  practiceCoachElement.hidden = !practiceMode;
  if (practiceMode) document.querySelector('.moves-section').before(practiceCoachElement);
  document.querySelector('#practice-hint').disabled = !practiceHintsEnabled;
  document.querySelector('#practice-reveal').disabled = !practiceHintsEnabled;
  startNewGame();
  if (practiceMode) updatePracticeCoach('start');
  document.querySelector('#game').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function practiceMoveDescription(move, side) {
  if (!move) return 'No move has been played yet.';
  const pieceNames = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
  const pieceName = pieceNames[move.piece] ?? 'piece';
  let explanation = ({
    p: 'Pawns move forward and capture diagonally.',
    n: 'Knights move in an L shape and can jump over other pieces.',
    b: 'Bishops move diagonally along clear squares.',
    r: 'Rooks move straight along clear rows or columns.',
    q: 'Queens move straight or diagonally along clear squares.',
    k: 'Kings move one square at a time and must stay safe.',
  })[move.piece];
  if (move.flags?.includes('k') || move.flags?.includes('q')) {
    explanation = 'Castling moves the king two squares and brings a rook closer to safety.';
  } else if (move.promotion) {
    explanation = `The pawn reached the far side and promoted to a ${pieceNames[move.promotion]}.`;
  } else if (move.captured) {
    explanation = `The ${pieceName} captured a ${pieceNames[move.captured]} on ${move.to}.`;
  }
  const checkText = move.san?.includes('#')
    ? ' That is checkmate.'
    : move.san?.includes('+') ? ' That gives check.' : '';
  return `${side} moved the ${pieceName} from ${move.from} to ${move.to}. ${explanation}${checkText}`;
}

function practiceAttackedPieces() {
  const pieces = [];
  for (const rank of '12345678') {
    for (const file of 'abcdefgh') {
      const square = `${file}${rank}`;
      const piece = game.get(square);
      if (!piece || piece.color !== game.turn()) continue;
      const targetFile = file.charCodeAt(0) - 97;
      const targetRank = Number(rank);
      let isAttacked = false;
      for (const enemyRank of '12345678') {
        for (const enemyFile of 'abcdefgh') {
          const attacker = game.get(`${enemyFile}${enemyRank}`);
          if (!attacker || attacker.color === piece.color) continue;
          const fromFile = enemyFile.charCodeAt(0) - 97;
          const fromRank = Number(enemyRank);
          const fileDelta = targetFile - fromFile;
          const rankDelta = targetRank - fromRank;
          const absFile = Math.abs(fileDelta);
          const absRank = Math.abs(rankDelta);
          const attacks = attacker.type === 'p'
            ? absFile === 1 && rankDelta === (attacker.color === 'w' ? 1 : -1)
            : attacker.type === 'n'
              ? (absFile === 1 && absRank === 2) || (absFile === 2 && absRank === 1)
              : attacker.type === 'k'
                ? Math.max(absFile, absRank) === 1
                : attacker.type === 'r'
                  ? fileDelta === 0 || rankDelta === 0
                  : attacker.type === 'b'
                    ? absFile === absRank
                    : attacker.type === 'q'
                      ? fileDelta === 0 || rankDelta === 0 || absFile === absRank
                      : false;
          if (!attacks) continue;
          if (['r', 'b', 'q'].includes(attacker.type)) {
            const stepFile = Math.sign(fileDelta);
            const stepRank = Math.sign(rankDelta);
            let pathFile = fromFile + stepFile;
            let pathRank = fromRank + stepRank;
            let blocked = false;
            while (pathFile !== targetFile || pathRank !== targetRank) {
              if (game.get(`${String.fromCharCode(97 + pathFile)}${pathRank}`)) {
                blocked = true;
                break;
              }
              pathFile += stepFile;
              pathRank += stepRank;
            }
            if (blocked) continue;
          }
          isAttacked = true;
          break;
        }
        if (isAttacked) break;
      }
      if (isAttacked) pieces.push(square);
    }
  }
  return pieces;
}

function practiceMoveNeedsExplanation(move) {
  return practiceCoachFrequency === 'every'
    || move.captured
    || move.san?.includes('+')
    || move.san?.includes('#')
    || move.promotion
    || move.flags?.includes('k')
    || move.flags?.includes('q');
}

function updatePracticeCoach(stage = 'turn') {
  if (!practiceMode) return;
  const message = document.querySelector('#practice-coach-message');
  const latest = game.history({ verbose: true }).at(-1);
  const threatened = practiceAttackedPieces();
  const attackedText = threatened.length
    ? `Opponent pieces geometrically attack your ${threatened.map((square) => `${game.get(square).type} on ${square}`).join(', ')}. Check whether each target is defended; a pinned attacker may not be able to move legally.`
    : 'No piece of yours is geometrically attacked by the opponent in this position.';
  let guidance;
  if (gameResult || isGameOver()) {
    guidance = isCheckmate()
      ? game.turn() === playerColor
        ? 'The game is over: your king was checkmated. That happens when your king is attacked and has no safe escape. Review the moves, then try another difficulty.'
        : 'You won by checkmate! The opposing king had no safe way out. Great work—try a tougher opponent when you’re ready.'
      : 'The game ended in a draw. A draw is a normal result in chess; review the final position and try again.';
  } else if (stage === 'hint' || stage === 'explain') {
    guidance = practiceLastMessage;
  } else if (stage === 'start' || !practiceLastHumanMove) {
    const side = playerColor === 'w' ? 'White' : 'Black';
    const startText = playerColor === 'w'
      ? 'White moves first. Click a piece and choose one of its highlighted legal squares. A pawn move such as e2–e4 or d2–d4 is one way to contest the center.'
      : 'You are Black, so the bot makes White’s first move. Then click one of your pieces and choose a highlighted legal square.';
    const objectiveText = {
      beginner: 'Focus first on legal moves, king safety, and noticing when a piece is attacked.',
      opening: 'Focus on central control, developing minor pieces, king safety, and making each move useful.',
      tactics: 'Before each turn, scan checks, captures, and threats; verify the opponent’s reply before committing.',
      strategy: 'Look for the least active piece and a useful square, while keeping your king safe.',
      endgame: 'Keep your king active and calculate pawn advances and promotion races carefully.',
      general: 'Take a moment to inspect forcing moves, attacked pieces, and your least active piece.',
    }[practiceObjective];
    guidance = `${startText} ${objectiveText} Hints are available when enabled.`;
    if (activePracticeOpening) guidance += ` This practice follows the ${activePracticeOpening.name} main line while both sides play its moves.`;
  } else if (stage === 'human') {
    guidance = `${practiceMoveDescription(practiceLastHumanMove, 'You')} The bot is thinking. After its reply, inspect the actual position for attacks and safe responses.`;
  } else {
    const botExplanation = practiceMoveDescription(practiceLastBotMove ?? latest, bots[difficultySelect.value]?.name ?? 'Your opponent');
    const turnText = game.in_check()
      ? 'Your king is in check; your next move must remove the check.'
      : `It is your turn, with ${game.moves().length} legal moves available.`;
    const openingNote = activePracticeOpening && !practiceOpeningOnBook
      ? ` The game has left the ${activePracticeOpening.name} study line; your move is still legal, and the bot now responds from the live position.`
      : '';
    guidance = `${botExplanation} ${turnText} ${attackedText} Look for checks, captures, and threats before choosing a plan.${openingNote}`;
  }
  practiceLastMessage = guidance;
  message.textContent = guidance;
}

function endGuidedPractice() {
  if (!practiceGame) return;
  practiceMode = false;
  practiceGame = false;
  practiceLastHumanMove = null;
  practiceLastBotMove = null;
  activePracticeOpening = null;
  practiceOpeningOnBook = false;
  practiceCoachHome.append(practiceCoachElement);
  practiceCoachElement.hidden = true;
  playColorSelect.disabled = onlineMode;
  timeControlSelect.disabled = onlineMode;
  difficultySelect.disabled = onlineMode;
  document.querySelector('#custom-rules-open').disabled = onlineMode;
  gameMessage.textContent = 'Guided practice ended. Your current game stays available; start a new game to use the normal settings.';
}

function openChessRules() {
  const content = document.querySelector('#rules-guide-content');
  if (!content.childElementCount) {
    for (const [heading, text] of learningContent.rules) {
      const section = document.createElement('section');
      const title = document.createElement('h3');
      const description = document.createElement('p');
      title.textContent = heading;
      description.textContent = text;
      section.append(title, description);
      content.append(section);
    }
  }
  document.querySelector('#rules-dialog').showModal();
}

function showPuzzleHint() {
  if (!puzzleMode) {
    showMessage('Puzzle hint', 'Start the mate-in-one puzzle first.');
    return;
  }
  showMessage('Puzzle hint', puzzlePositions[puzzleCurrentIndex].hint);
}
document.querySelector('#tutorial-close').addEventListener('click', closeBeginnerTutorial);
document.querySelector('#tutorial-dialog').addEventListener('close', restoreTutorialBoard);
document.querySelector('#tutorial-dialog').addEventListener('cancel', (event) => {
  event.preventDefault();
  closeBeginnerTutorial();
});
document.querySelector('#tutorial-ask-question').addEventListener('click', () => {
  stopTutorialPlayback();
  updateTutorialPlaybackControls();
  const choices = document.querySelector('#tutorial-choices');
  choices.querySelectorAll('button').forEach((button) => { button.disabled = false; });
  document.querySelector('#tutorial-question-feedback').textContent = '';
  document.querySelector('#tutorial-question-back').textContent = 'Back to demonstration';
  document.querySelector('#tutorial-question-dialog').showModal();
});
document.querySelector('#tutorial-question-close').addEventListener('click', () => {
  document.querySelector('#tutorial-question-dialog').close();
});
document.querySelector('#tutorial-question-back').addEventListener('click', () => {
  document.querySelector('#tutorial-question-dialog').close();
});
document.querySelector('#tutorial-step-back').addEventListener('click', () => {
  setTutorialDemoStep(tutorialDemoStepIndex - 1);
});
document.querySelector('#tutorial-step-forward').addEventListener('click', () => {
  setTutorialDemoStep(tutorialDemoStepIndex + 1);
});
document.querySelector('#tutorial-play').addEventListener('click', () => {
  if (tutorialPlaybackTimer !== null) {
    stopTutorialPlayback();
    updateTutorialPlaybackControls();
  } else {
    startTutorialPlayback();
  }
});
document.querySelector('#tutorial-speed').addEventListener('input', (event) => {
  const speed = Number(event.currentTarget.value);
  document.querySelector('#tutorial-speed-value').textContent = `${speed}×`;
  if (tutorialPlaybackTimer !== null) {
    stopTutorialPlayback();
    startTutorialPlayback();
  }
});
document.querySelector('#tutorial-previous').addEventListener('click', () => {
  if (tutorialLessonIndex === 0) return;
  tutorialLessonIndex -= 1;
  renderBeginnerLesson();
});
document.querySelector('#tutorial-next').addEventListener('click', () => {
  if (tutorialLessonIndex < tutorialProgress) {
    if (tutorialLessonIndex < learningContent.lessons.length - 1) {
      tutorialLessonIndex += 1;
      renderBeginnerLesson();
      return;
    }
  }
  if (tutorialLessonIndex === learningContent.lessons.length - 1
    && tutorialProgress === learningContent.lessons.length) {
    closeBeginnerTutorial();
    showMessage('Tutorial complete', 'You finished the beginner chess course. Revisit the tutorial or open Chess Rules any time.');
  }
});
document.querySelector('#rules-close').addEventListener('click', () => document.querySelector('#rules-dialog').close());
document.querySelector('#practice-setup-close').addEventListener('click', () => {
  pendingPracticeOpening = null;
  practiceSetupDialog.close();
});
practiceSetupDialog.addEventListener('click', (event) => {
  if (event.target === practiceSetupDialog) {
    pendingPracticeOpening = null;
    practiceSetupDialog.close();
  }
});
practiceSetupDialog.addEventListener('close', () => {
  if (pendingPracticeOpening) pendingPracticeOpening = null;
});
document.querySelector('#practice-start').addEventListener('click', startGuidedPractice);
document.querySelector('#practice-end').addEventListener('click', endGuidedPractice);
document.querySelector('#practice-objective').addEventListener('change', (event) => {
  const guided = event.target.value !== 'free';
  document.querySelector('#practice-auto-coach').disabled = !guided;
  document.querySelector('#practice-hints-enabled').disabled = !guided;
});
document.querySelector('#practice-hint').addEventListener('click', () => {
  if (!practiceMode || !practiceHintsEnabled || aiThinking || gameResult || isGameOver()) return;
  if (game.turn() !== playerColor) {
    document.querySelector('#practice-coach-message').textContent = 'Wait for the bot to finish its turn, then ask for a hint.';
    return;
  }
  if (!practiceHintMove) {
    practiceHintMove = findBestMove({ depth: 2, variety: 1 });
    practiceHintStep = 0;
  }
  if (!practiceHintMove) {
    document.querySelector('#practice-coach-message').textContent = 'There are no legal moves in this position. The game may be over.';
    return;
  }
  practiceHintStep = Math.min(3, practiceHintStep + 1);
  const suggestion = practiceHintMove;
  const pieceNames = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
  practiceLastMessage = practiceHintStep === 1
    ? 'Hint 1 · Scan forcing moves first: checks, captures, and direct threats. Then check whether your king or an attacked piece needs attention. This position has ' + game.moves().length + ' legal moves.'
    : practiceHintStep === 2
      ? `Hint 2 · A quick local search found ${suggestion.san} as one candidate. Look at your ${pieceNames[suggestion.piece] ?? 'piece'} on ${suggestion.from} and consider what it could accomplish.`
      : `Hint 3 · The candidate is ${suggestion.san}: move from ${suggestion.from} to ${suggestion.to}.${suggestion.captured ? ' It captures an opponent’s piece.' : ''}${suggestion.san.includes('+') ? ' It gives check.' : ''} This is a local-search suggestion, not a verified engine-best claim.`;
  if (practiceHintStep === 3) suggestedMove = { from: suggestion.from, to: suggestion.to };
  updatePracticeCoach('hint');
  renderBoard();
});
document.querySelector('#practice-reveal').addEventListener('click', () => {
  if (!practiceMode || !practiceHintsEnabled || aiThinking || gameResult || isGameOver() || game.turn() !== playerColor) return;
  practiceHintMove = findBestMove({ depth: 2, variety: 1 });
  if (!practiceHintMove) {
    document.querySelector('#practice-coach-message').textContent = 'There are no legal moves in this position. The game may be over.';
    return;
  }
  practiceHintStep = 3;
  suggestedMove = { from: practiceHintMove.from, to: practiceHintMove.to };
  practiceLastMessage = `Candidate revealed · ${practiceHintMove.san}, from ${practiceHintMove.from} to ${practiceHintMove.to}.${practiceHintMove.captured ? ' It captures an opponent’s piece.' : ''}${practiceHintMove.san.includes('+') ? ' It gives check.' : ''} This is a quick local-search candidate, not an engine-certified best move.`;
  updatePracticeCoach('hint');
  renderBoard();
});
document.querySelector('#practice-explain').addEventListener('click', () => {
  if (!practiceMode) return;
  const latest = game.history({ verbose: true }).at(-1);
  if (!latest) {
    document.querySelector('#practice-coach-message').textContent = 'No moves yet. You are White and move first; click one of your pieces, then one of its highlighted legal squares.';
    return;
  }
  const side = latest.color === playerColor ? 'You' : bots[difficultySelect.value]?.name ?? 'Your opponent';
  practiceLastMessage = `Last move: ${practiceMoveDescription(latest, side)}`;
  updatePracticeCoach('explain');
});

document.querySelector('#academy-close').addEventListener('click', () => academyDialog.close());
academyDialog.addEventListener('click', (event) => {
  if (event.target === academyDialog) academyDialog.close();
});
academyDialog.addEventListener('close', () => {
  if (academyPlaybackTimer) {
    window.clearInterval(academyPlaybackTimer);
    academyPlaybackTimer = null;
  }
});

function openPositionAnalysis() {
  gameToken += 1;
  clearActiveWorkerWatchdog();
  if (activeWorker) {
    activeWorker.terminate();
    activeWorker = null;
  }
  aiThinking = false;
  gameResult = false;
  puzzleMode = false;
  analysisMode = true;
  document.querySelector('#analysis-input').value = game.fen();
  renderBoard();
  document.querySelector('#analysis-dialog').showModal();
}

document.querySelector('#load-position').addEventListener('click', () => {
  const input = document.querySelector('#analysis-input').value.trim();
  if (!input) {
    showMessage('Position not loaded', 'Paste a FEN position or PGN game first.');
    return;
  }
  let loaded = false;
  try {
    if (input.split(/\s+/).length === 6 && input.includes('/')) loaded = game.load(input);
    else loaded = game.load_pgn(input);
  } catch (error) {
    console.error('Could not load chess position:', error);
  }
  if (!loaded) {
    showMessage('Position not loaded', 'That FEN or PGN could not be parsed.');
    return;
  }
  configureStartingPosition();
  analysisMode = true;
  gameResult = false;
  resetMoveInsights();
  suggestedMove = null;
  selectedSquare = null;
  legalTargets = [];
  renderBoard();
  document.querySelector('#analysis-dialog').close();
  if (isGameOver()) updateGameState();
  else gameMessage.textContent = 'Analysis mode · play either side or request a suggestion.';
});

document.querySelector('#copy-fen').addEventListener('click', async () => {
  const fen = game.fen();
  document.querySelector('#analysis-input').value = fen;
  try {
    if (navigator.clipboard?.writeText && window.isSecureContext) await navigator.clipboard.writeText(fen);
  } catch (error) {
    console.error('Could not copy FEN to clipboard:', error);
  }
});

function requestMoveSuggestion() {
  if (onlineMode || onlineSpectating) return;
  if (aiThinking || gameResult || isGameOver()) return;
  if (!analysisMode && !puzzleMode && game.turn() !== playerColor) {
    gameMessage.textContent = 'Wait for your turn before requesting a suggestion.';
    return;
  }
  if (suggestionPending) return;
  cancelSuggestionSearch();
  const requestId = suggestionRequestId;
  const requestToken = gameToken;
  const requestedFen = game.fen();
  suggestionPending = true;
  updateOnlineSuggestionAvailability();
  gameMessage.textContent = 'Searching for a move suggestion…';
  let worker;
  try {
    worker = new Worker(new URL('./src/variant-engine-worker.js?v=3', document.baseURI));
  } catch (error) {
    console.error('The suggestion engine could not start:', error);
    suggestionPending = false;
    updateOnlineSuggestionAvailability();
    gameMessage.textContent = 'Could not find a move suggestion. Please try again.';
    return;
  }
  suggestionWorker = worker;
  let watchdog = 0;
  let settled = false;
  const finish = (message, suggestion) => {
    if (settled) return;
    settled = true;
    if (watchdog) window.clearTimeout(watchdog);
    if (suggestionWorker === worker) {
      worker.terminate();
      suggestionWorker = null;
    }
    if (requestId !== suggestionRequestId) return;
    suggestionPending = false;
    updateOnlineSuggestionAvailability();
    if (requestToken !== gameToken || game.fen() !== requestedFen || gameResult || onlineMode || reviewPly !== null) {
      return;
    }
    suggestedMove = suggestion ? { from: suggestion.from, to: suggestion.to } : null;
    if (message) gameMessage.textContent = message;
    renderBoard();
  };
  worker.onmessage = ({ data }) => {
    if (settled || requestId !== suggestionRequestId) return;
    if (data?.type === 'info') {
      if (requestToken === gameToken && game.fen() === requestedFen && !gameResult && reviewPly === null) {
        gameMessage.textContent = `Searching for a move suggestion · depth ${data.depth}…`;
      }
      return;
    }
    if (data?.type === 'error') {
      const noMoves = /no legal move/i.test(String(data.error ?? ''));
      finish(noMoves ? 'No legal move is available in this position.' : 'Could not find a move suggestion. Please try again.', null);
      return;
    }
    if (data?.type !== 'bestmove' || !data.from || !data.to) {
      finish('Could not find a move suggestion. Please try again.', null);
      return;
    }
    const label = data.shot === true
      ? `Suggested shot: ${data.from} to ${data.to}.`
      : `Suggested move: ${data.from} to ${data.to}.`;
    finish(label, { from: data.from, to: data.to });
  };
  worker.onerror = () => {
    finish('Could not find a move suggestion. Please try again.', null);
  };
  watchdog = window.setTimeout(() => {
    finish('The move suggestion took too long. Please try again.', null);
  }, 12000);
  const boardSize = activeBoardSize || game.board().length;
  try {
    worker.postMessage({
      command: 'search',
      id: `suggest-${requestId}-${Date.now()}`,
      fen: requestedFen,
      boardSize,
      pawnStartRows: boardSize !== 8 ? game.pawnStartRows : undefined,
      customRules,
      customMovementBySquare: [...customMovementBySquare],
      customPieceBySquare: [...customPieceBySquare],
      bot: {
        depth: 2,
        thinkMs: 900,
        maxNodes: 60000,
        elo: 2000,
        unrestricted: true,
        variety: 1,
        ply: game.history().length,
      },
    });
  } catch (error) {
    finish('Could not find a move suggestion. Please try again.', null);
  }
}

document.querySelector('#suggest-move').addEventListener('click', requestMoveSuggestion);

if (!game) {
  gameMessage.textContent = 'Could not load the chess rules engine. Check your internet connection and reload.';
  document.querySelector('#new-game').disabled = true;
  document.querySelector('#undo').disabled = true;
  document.querySelector('#redo').disabled = true;
  document.querySelector('#flip').disabled = true;
  difficultySelect.disabled = true;
} else {
  updateGameState();
  renderBoard();
  startNewGame({ registerBotSession: false });
  void loadBotGameSessions();
}

updateAnnouncementBadge();
showAnnouncementPopup();
