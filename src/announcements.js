// Update notes shown in the Announcements tab and the new-update popup.
// Add a new entry at the top with a new id. A new id makes the popup show once.
window.OpenboardAnnouncements = [
  {
    id: '2026-12-19-game-mode-close-button',
    date: 'December 19, 2026',
    title: 'Game mode X button now closes the window',
    changes: [
      'The X button in the Chess type / Game mode window now closes it.',
    ],
  },
  {
    id: '2026-12-19-piece-collections-expansion',
    date: 'December 19, 2026',
    title: 'Massive piece collection expansion with a new picker',
    changes: [
      'Openboard now has 106 piece collections: the original set, 38 new original artwork sets, 50 themed packs, and classic colorways.',
      'Every complete collection has all 48 piece types in White and Black. Every piece is a 128×128 transparent PNG.',
      'Click Piece collections in the play panel or the settings dock to search, filter by category, and preview any set with White and Black examples.',
      'Auto match picks a matching collection for all 50 board themes. When you pick a collection by hand, it stays selected when you change the board.',
      'The partial Enchanted Carving set keeps the original artwork for its missing piece types. The original Openboard collection stays as the default.',
      'The cat chat panel is back for cat opponents, alongside their speech bubbles and game reactions.',
    ],
  },
  {
    id: '2026-12-18-ram-any-line-one-step',
    date: 'December 18, 2026',
    title: 'Ram rams in any direction and moves one square',
    changes: [
      'The Ram now rams in a straight line in any of eight directions, not only forward.',
      'It still captures every enemy piece in its line, like a multi-jump in checkers.',
      'Its normal move is now only one square. A charge only goes far when it captures a piece.',
      'Chaos Chess starts a fresh board so the Ram gets its new rules there.',
    ],
  },
  {
    id: '2026-12-18-ram-multi-capture',
    date: 'December 18, 2026',
    title: 'Ram now captures several pieces in one charge',
    changes: [
      'The Ram now captures every enemy piece in its forward line, like a multi-jump in checkers.',
      'The Ram can land on any empty square or enemy piece past the captured pieces.',
      'Friendly pieces now stop the Ram charge.',
      'Chaos Chess starts a fresh board so the Ram gets its new charge rules there.',
    ],
  },
  {
    id: '2026-12-18-archer-buff',
    date: 'December 18, 2026',
    title: 'Archer moves better and shoots farther',
    changes: [
      'The Archer now steps one square in any direction, like a king.',
      'The Archer can also slide two squares along diagonals.',
      'The Archer arrow now reaches up to four squares in any direction, up from three.',
      'Chaos Chess starts a fresh board so the Archer gets its new moves there.',
    ],
  },
  {
    id: '2026-12-18-ram-buff-projectile-check',
    date: 'December 18, 2026',
    title: 'Ram is stronger, and projectiles obey check',
    changes: [
      'The Ram now charges forward any distance in a straight line and passes over every piece in its path.',
      'The Ram can also step one square to the side or backwards. It still captures on the forward diagonals.',
      'You can no longer fire a projectile while your king is in check, unless the shot stops the check.',
      'The fire line only shows legal targets. If you are in check, unsafe targets are hidden.',
      'Chaos Chess starts a fresh board so the Ram gets its new moves there.',
    ],
  },
  {
    id: '2026-12-18-cat-dialog-fixes',
    date: 'December 18, 2026',
    title: 'Cat talk has rewind lines and no more repeated lines',
    changes: [
      'When you undo or redo a move, the cat now says a rewind line in its speech bubble.',
      'Cats no longer say the same line twice in a row. Each line in a group is used before any line in that group repeats.',
      'The bubble hides while you review an old move, and it comes back when you return to the live game.',
      'The bubble no longer shows wrong lines in puzzles, analysis, or online games.',
    ],
  },
  {
    id: '2026-12-18-cat-speech-bubbles',
    date: 'December 18, 2026',
    title: 'Cats now talk in speech bubbles and have 100 new lines',
    changes: [
      'The cats now speak in a speech bubble next to their portrait. You can no longer type messages to them.',
      'The cats now have 100 more lines. They speak at the start of a game, while thinking, after moves, captures and checks, and at the end of the game.',
      'Each cat still has its own voice. The chat box and quick buttons are gone.',
      'The speech bubble, personality card, and opponent text now use larger text that scales with the screen.',
    ],
  },
  {
    id: '2026-12-18-cat-personalities',
    date: 'December 18, 2026',
    title: 'Nine cat personalities now play and talk',
    changes: [
      'Find the cats in Browse all opponents. Use the Cat personalities filter to see all nine.',
      'Each cat has its own portrait, playing style, and voice. Each cat speaks during a game.',
      'The cats react to moves, captures, checks, and the game result. Their chat is local and does not change the chess rules.',
      'Morrow is a mystery cat. The card shows a rating of 1, but she plays at full engine strength.',
      'All nine cats also show in the guided practice opponent list.',
    ],
  },
  {
    id: '2026-12-18-50-board-styles',
    date: 'December 18, 2026',
    title: '50 board and piece styles are now live',
    changes: [
      'Choose a style in the Board list on the play screen or the Board style list in the side panel settings.',
      'There are 50 styles in 5 groups: Natural & Classic, Royal & Elegant, Neon & Futuristic, Dark & Dramatic, and Soft & Playful.',
      'Each style sets the board colours, the frame colour, the board finish, and a matching piece tint.',
      'Your pick is saved on this device. Old picks such as Meadow, Glacier, and Walnut still work.',
    ],
  },
  {
    id: '2026-12-18-no-bot-elo-labels',
    date: 'December 18, 2026',
    title: 'Choose your opponent from the Browse all opponents button',
    changes: [
      'The opponent drop-down on the play screen is gone. Use the Browse all opponents button to pick your opponent.',
      'Bot names no longer show estimated Elo numbers. The opponent card and the opponent row now show the bot play style.',
      'The practice opponent list and the bot directory no longer show Elo numbers.',
      'This makes room for personality bots, starting with the cat bots in the first wave.',
    ],
  },
  {
    id: '2026-12-17-bot-reads-chaos-abilities',
    date: 'December 17, 2026',
    title: 'The bot now reads Chaos abilities and defends harder against the Slippery Serpent',
    changes: [
      'The 18×18 bot now counts the Serpent poison and the Anvil slam in its search. It can see those threats before it moves.',
      'The bot now values each custom piece by its ability, such as poison, slam and projectiles, so it trades those pieces better.',
      'Custom pieces and custom movement rules always use the custom-piece engine, never standard Stockfish.',
      'The bot now checks your best reply after a projectile shot. It no longer fires a shot that lets you mate at once.',
      'When you play the Slippery Serpent, the bot searches deeper for up to 15 seconds and takes its best move to counter you.',
    ],
  },
  {
    id: '2026-12-17-slippery-serpent-counter',
    date: 'December 17, 2026',
    title: 'The bot now fights the Slippery Serpent at full strength',
    changes: [
      'When you play the Slippery Serpent opening, the bot now searches at full strength and picks its best move to counter you.',
      'Only your moves in the Slippery Serpent line show the Book badge. The bot replies get normal grades, so a blunder never shows as Book.',
      'Book no longer hides a blunder in any opening. A move that drops the game shows its blunder grade instead.',
      'The Slippery Serpent name stays on screen even when the bot does not follow the old line.',
    ],
  },
  {
    id: '2026-12-17-slippery-serpent-recognized',
    date: 'December 17, 2026',
    title: 'The Slippery Serpent is now recognized',
    changes: [
      'Opening & Move Notes now names the Slippery Serpent from the first move and keeps the name through the middle game and at checkmate.',
      'The line is 1. Bg7 Ri11 2. j7 Bk11 3. m7 Bj8 4. Bl8 Re11 5. Bxg13 Rxe4 6. Rxe4 Bxh14 7. Bxh14 8. Bxj16#.',
      'White’s moves of this line count as book moves.',
    ],
  },
  {
    id: '2026-12-17-catapult-plus-move',
    date: 'December 17, 2026',
    title: 'The Catapult can now move in a plus',
    changes: [
      'The Catapult preset now moves one square along a rank or file, in all four directions.',
      'It keeps its stone shot. The stone still arcs over blockers up to four squares forward and forward diagonally.',
      'Chaos Chess starts a fresh board so the Catapult gets its new moves there.',
    ],
  },
  {
    id: '2026-12-17-anvil-no-projectile',
    date: 'December 17, 2026',
    title: 'The Anvil no longer fires shots',
    changes: [
      'The Anvil preset no longer has a stone shot. It only moves one square along a rank or file.',
      'When the Anvil captures, its slam still destroys enemy pieces next to the victim along a rank or file.',
      'Chaos Chess starts a fresh board so the Anvil has no shot there.',
    ],
  },
  {
    id: '2026-12-17-shot-review-and-suggestion',
    date: 'December 17, 2026',
    title: 'Review projectile shots and faster move suggestions',
    changes: [
      'You can now click a projectile shot in the move list to review the position after it, the same way you review other moves.',
      'Suggest a move now runs in the background. It no longer freezes the page, including on the 18×18 Chaos Chess board.',
    ],
  },
  {
    id: '2026-12-17-grade-icon-art-fumble',
    date: 'December 17, 2026',
    title: 'New move grade icons',
    changes: [
      'All move grade icons now use the new art. Each SVG icon now shows the same picture as its PNG sprite.',
      'The Stumble grade is now called Fumble. It uses the new orange icon.',
    ],
  },
  {
    id: '2026-12-17-projectile-shot-grades',
    date: 'December 17, 2026',
    title: 'Projectile shots now count as moves and get grades',
    changes: [
      'Each projectile shot now counts as a move in the move list and in the move count.',
      'Projectile shots now get a move grade (Apex, Excellent, Good, Stumble, Fatal). The grade compares the shot with your other moves and shots in that position.',
      'The shot grade shows in the move list, in the latest move note, and on the board.',
    ],
  },
  {
    id: '2026-12-17-premoves-chaos-custom-and-prefire',
    date: 'December 17, 2026',
    title: 'Premoves now work in Chaos Chess and with custom pieces',
    changes: [
      'Premoves now work on the 18×18 Chaos Chess board and with custom pieces. Before this fix, the premove targets were missing or wrong.',
      'Chaos pawns keep their first double step in premoves. Custom pieces keep their own movement rules after you queue more than one premove.',
      'You can now pre-fire projectiles. During your opponent’s turn, turn on Fire mode and choose a target. The shot fires automatically when it is your turn if it is still legal.',
    ],
  },
  {
    id: '2026-12-17-undo-while-engine-thinks',
    date: 'December 17, 2026',
    title: 'Take back your move while the engine thinks',
    changes: [
      'You can now use the take-back button (↶) right after your move, even while the engine is still thinking. Before this fix, the button did nothing until the engine made its move.',
      'The engine search stops at once and your last move is taken back. Then it is your turn again.',
      'Queued premoves are cleared when you take back a move.',
    ],
  },
  {
    id: '2026-12-17-premove-pieces-shown',
    date: 'December 17, 2026',
    title: 'Queued premoves show on the board',
    changes: [
      'When you queue a premove, the piece now shows on its premove square. This makes it easy to move that same piece again.',
      'Other pieces also show the correct premove targets while a premove is queued.',
    ],
  },
  {
    id: '2026-12-17-premove-targets-fix',
    date: 'December 17, 2026',
    title: 'Premove targets stay correct for other pieces',
    changes: [
      'After you queue one premove, other pieces now show their correct premove targets. Before this fix, the target dots could be missing or wrong.',
    ],
  },
  {
    id: '2026-12-17-multiple-premoves',
    date: 'December 17, 2026',
    title: 'Queue more than one premove',
    changes: [
      'You can now queue several premoves in a row during the opponent’s turn. Each premove plays automatically when it is your turn and is still legal.',
      'After you queue one premove, select a piece or the same piece again to add the next premove. The board shows every queued premove.',
      'To cancel the last queued premove, click its source square. If the first premove is no longer legal when your turn comes, the whole queue is cleared.',
    ],
  },
  {
    id: '2026-12-17-readable-update-notes-and-friends',
    date: 'December 17, 2026',
    title: 'Bigger update notes and correct friend buttons',
    changes: [
      'The update popup and the announcements list are wider. The text is larger and easier to read.',
      'The members list now shows Friends or Request sent as soon as the page opens. Before this fix, it did not update until you opened a player profile and came back.',
    ],
  },
  {
    id: '2026-12-17-bigger-side-menu',
    date: 'December 17, 2026',
    title: 'Bigger side menu and easier buttons',
    changes: [
      'The side menu is now wider, so names, buttons, and icons have more room.',
      'Each menu button and icon is larger. This makes the menu easier to tap on a phone.',
      'On a phone, a section submenu now fills the side menu instead of squeezing into the small space to its right.',
    ],
  },
  {
    id: '2026-12-17-hide-closed-side-menu',
    date: 'December 17, 2026',
    title: 'Closed side menu stays hidden on mobile',
    changes: [
      'The side menu no longer shows a thin strip or shadow at the left edge of a phone screen when it is closed.',
      'The page behind the open menu no longer scrolls while the menu is open.',
    ],
  },
  {
    id: '2026-12-16-chaos-search-and-grades-fix',
    date: 'December 16, 2026',
    title: 'Stronger large-board search and clearer move grades',
    changes: [
      'MAX ENGINE and other bots on large boards now search much faster. They see more moves ahead, so they spot threats and captures earlier.',
      'The position estimate now values each custom piece by how it moves, and bots develop pieces toward the centre instead of only pushing pawns in the opening.',
      'A checkmate move is always graded Apex. It can no longer be marked Blindspot or Fatal.',
      'Move notes in custom games no longer repeat the move 1 opening note on later moves.',
      'The engine worker file now has a version in its URL. This makes browsers load the new engine code after an update.',
    ],
  },
  {
    id: '2026-12-16-chaos-max-engine-search',
    date: 'December 16, 2026',
    title: 'MAX ENGINE now searches properly on large custom boards',
    changes: [
      'Before this fix, bots on large boards (Chaos Chess 18x18 and other boards over 8x8) used a quick one-move guess instead of a real search.',
      'Bots on large boards now run a full rules-aware search in a background worker, like the 8x8 variant engine.',
      'The search sees recaptures, checks, and mate threats, so MAX ENGINE no longer gives away pieces in the opening.',
      'MAX ENGINE now gets more search time on large boards. Other bots keep their normal search budget.',
      'A new evaluation bar beside the board shows who is ahead. It uses Stockfish in standard chess and a quick material estimate in custom games.',
    ],
  },
  {
    id: '2026-12-16-custom-pieces-in-move-review',
    date: 'December 16, 2026',
    title: 'Custom pieces stay in move review',
    changes: [
      'When you click a previous move to review it, the board now keeps your custom piece art and names.',
      'Move review reads the custom pieces saved with that position, so older positions show the correct pieces.',
    ],
  },
  {
    id: '2026-12-16-stockfish-move-review',
    date: 'December 16, 2026',
    title: 'Move grades now use Stockfish and Apex is rare',
    changes: [
      'Move grades in standard chess now come from a Stockfish search, not the shallow local estimate.',
      'Apex now marks only the best move (0% to 0.5% win chance lost).',
      'New Excellent (0.5% to 2% win chance lost) and Good (2% to 5% win chance lost) grades use the existing icons.',
      'Stumble now covers 5% to 18% win chance lost; Fatal is over 18% or a forced mate.',
      'Réti Opening moves Nf3, ...d5, and e3 now show as Book.',
      'Custom variant games still use the quick local estimate.',
    ],
  },
  {
    id: '2026-12-16-remove-duplicate-grades',
    date: 'December 16, 2026',
    title: 'Razor, Steady, and Drift badges removed',
    changes: [
      'Move grades now use Apex, Stumble, Fatal, Masterpiece, Lifeline, Blindspot, and Book.',
      'Apex now covers the top move and every sound move that keeps almost all of the winning chances (0% to 9% win chance lost).',
      'The duplicate Razor, Steady, and Drift icons are deleted.',
    ],
  },
  {
    id: '2026-12-16-all-badge-icons-used',
    date: 'December 16, 2026',
    title: 'All new badge icons are now in use',
    changes: [
      'The board badge uses the 128x128 PNG sprite when it exists, and falls back to the SVG icon when a PNG sprite is missing.',
      'The move list uses the matching small SVG icon for all nine classifications.',
      'Checkmate moves now grade correctly for both colors, so the Fatal badge works when a move allows forced mate.',
    ],
  },
  {
    id: '2026-12-16-new-move-classifications',
    date: 'December 16, 2026',
    title: 'New move classification badges',
    changes: [
      'Move grades now use nine new badges: Apex, Razor, Steady, Drift, Stumble, Fatal, Masterpiece, Lifeline, and Blindspot.',
      'The move list and the board now show the new badge icons for each grade.',
      'Masterpiece marks a winning sacrifice, Lifeline marks the only move that saves the game, and Blindspot marks a missed win after an opponent error.',
      'Grades still use the quick local search, not full Stockfish analysis.',
    ],
  },
  {
    id: '2026-12-16-fair-grades-stronger-max-review',
    date: 'December 16, 2026',
    title: 'Fair move grades, a stronger MAX ENGINE, and move review',
    changes: [
      'Move grades now look at captures and checks and use win chances, so sound moves are no longer marked as blunders.',
      'MAX ENGINE now picks the best Stockfish move, not the weakest of its top lines.',
      'Click a move in the move list to see the board at that move.',
      'The board returns to the live game when you click it or try to move, or when your opponent moves.',
    ],
  },
  {
    id: '2026-12-16-board-arrows',
    date: 'December 16, 2026',
    title: 'Draw arrows on the board',
    changes: [
      'Hold the right mouse button and drag from one square to another to draw an arrow.',
      'Right-click without dragging or press Escape to clear all arrows.',
      'Arrows work on every board size, follow the board flip, and clear when the position changes.',
    ],
  },
  {
    id: '2026-12-16-all-audio-used',
    date: 'December 16, 2026',
    title: 'Every Audio file now plays',
    changes: [
      'game-end.webm now plays for wins, losses, and draws.',
      'Every file in the Audio folder is now used by a sound event.',
      'Victory, defeat, and draw sounds are now available in Sound settings with preview buttons.',
    ],
  },
  {
    id: '2026-12-16-move-grade-icons',
    date: 'December 16, 2026',
    title: 'New picture icons for move grades',
    changes: [
      'The move list now uses the new picture icons for Book, Best, Excellent, Good, Great, Brilliant, Inaccuracy, Mistake, and Blunder.',
      'The icon for the latest move now also shows on its square on the board.',
      'Hover the icon on the board or in the move list to read why the move got that grade.',
    ],
  },
  {
    id: '2026-12-16-chaos-move-grades',
    date: 'December 16, 2026',
    title: 'Chaos Chess now shows move grades',
    changes: [
      'Move grades now appear in Chaos Chess, not only in Normal Chess.',
      'Games with projectiles or custom rules also show the grades.',
      'The grades use the same quick local estimate as Normal Chess.',
    ],
  },
  {
    id: '2026-12-16-engine-color-guard',
    date: 'December 16, 2026',
    title: 'The engine only moves for the opponent',
    changes: [
      'The engine now checks every turn that it is not your color.',
      'If the turn changes while the engine thinks, the engine stops and gives control back to you.',
      'The engine can no longer play a fallback move for your side.',
    ],
  },
  {
    id: '2026-12-16-fire-turn-lock',
    date: 'December 16, 2026',
    title: 'Fire mode now waits for your turn',
    changes: [
      'You can no longer enter fire mode or fire a shot while the engine is thinking.',
      'The engine can no longer make a move for your color if the turn changes.',
      'A queued premove is cleared when you fire a projectile.',
    ],
  },
  {
    id: '2026-12-16-centaur-archer',
    date: 'December 16, 2026',
    title: 'Centaur fires arrows',
    changes: [
      'The Centaur now fires an arrow up to four squares in any direction.',
      'Its movement stays the same: one square in any direction and a short rook slide.',
      'Fire mode now shows ten projectile presets in Chaos Chess.',
    ],
  },
  {
    id: '2026-12-16-fire-mode-paths',
    date: 'December 16, 2026',
    title: 'Fire mode shows empty squares where shots can go',
    changes: [
      'When you turn on fire mode, dots show the empty squares along every firing line.',
      'Enemy pieces in range still show a dashed circle.',
      'Click a piece that can fire to see only its firing line.',
    ],
  },
  {
    id: '2026-12-16-fire-mode-highlights',
    date: 'December 16, 2026',
    title: 'Fire mode shows every piece that can fire',
    changes: [
      'When you turn on fire mode, all of your pieces that can fire are highlighted.',
      'Click a highlighted piece to see the enemy pieces it can hit.',
      'Clicking a piece that cannot fire no longer turns fire mode off.',
    ],
  },
  {
    id: '2026-12-16-serpent-diagonal',
    date: 'December 16, 2026',
    title: 'Serpent poison is diagonal only',
    changes: [
      'The Serpent now poisons only enemies one square away on a diagonal after it captures.',
      'Enemies next to the Serpent on a rank or file are no longer poisoned.',
    ],
  },
  {
    id: '2026-12-16-robot-laser',
    date: 'December 16, 2026',
    title: 'Automaton laser eyes',
    changes: [
      'The Automaton now fires a laser from its eyes up to four squares in any direction.',
      'Laser eyes are also available as a projectile type in the Piece Studio.',
    ],
  },
  {
    id: '2026-12-16-bot-speed',
    date: 'December 16, 2026',
    title: 'Bots think at the same speed in Normal and Chaos Chess',
    changes: [
      'MAX ENGINE now uses the same 5-second time limit in Normal Chess as it does in Chaos Chess.',
      'All bots now use the same per-bot time and depth budget in both game types.',
    ],
  },
  {
    id: '2026-12-16-piece-images',
    date: 'December 16, 2026',
    title: 'Original pieces use the piece images',
    changes: [
      'The king, queen, rook, bishop, knight, and pawn now use the White and Black piece images in Normal Chess and Chaos Chess.',
      'Customize Board now shows the same piece images for the original pieces on the board and in the piece palette.',
      'The piece design menu now defaults to Openboard pieces.',
      'The online lobby maker now has a Chess type / Game mode selector.',
      'Game controls now sit below the board for easier use on desktop and mobile.',
      'A new board size slider goes from 35% to 200%, with an auto-fit option for the window and stream layouts.',
    ],
  },
  {
    id: '2026-12-15-announcements',
    date: 'December 15, 2026',
    title: 'Announcements tab and update popup',
    changes: [
      'A new Announcements tab is in the Other menu and in the bottom dock.',
      'A popup now shows once after each new update. Close it to mark it as read.',
      'Normal Chess (8x8) and Chaos Chess (18x18) now work in public online lobbies.',
      'The online starting-position setup now resets when you change chess type or leave a room.',
      'The online board editor uses 18x18 for Chaos and 8x8 for Normal.',
    ],
  },
  {
    id: '2026-12-14-online-chaos',
    date: 'December 14, 2026',
    title: 'Chaos Chess online rooms',
    changes: [
      'Chaos Chess public rooms now support custom units, projectiles, infections, crush, spectators, rematch, and match history.',
      'Chaos pawns can double-step from rank 6 and rank 13.',
      'Servers now accept larger room data so Chaos rooms can hold a full 18x18 army setup.',
    ],
  },
  {
    id: '2026-12-13-chaos-board',
    date: 'December 13, 2026',
    title: '18x18 Chaos Chess board',
    changes: [
      'Chaos Chess now uses an 18x18 board.',
      'All 48 preset pieces show the White and Black art.',
      'The Anvil crushes enemy neighbours when it captures.',
      'Serpent poison now hits a plus shape, not diagonal neighbours.',
    ],
  },
];
