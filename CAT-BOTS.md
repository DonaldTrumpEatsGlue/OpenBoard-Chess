# Openboard — Original Cat Opponents

This update adds nine original cat-character opponents to the existing Openboard bot roster. The characters use original names, descriptions, dialogue, and generated portrait artwork; they do not reuse the referenced Chess.com cat characters or their profile copy.

## Roster

| Character | Estimated strength | Personality | Chess style |
|---|---:|---|---|
| Taffy | 300 Elo | Impulsive kitten; eager to pounce on tempting captures | Attacking |
| Pebble | 550 Elo | Curious explorer who likes testing new squares | Positional |
| Inkwell | 750 Elo | Quiet scholar who prefers tidy development | Positional |
| Grumble | 950 Elo | Stubborn defender with a grumpy attitude | Defensive |
| Riffraff | 1,150 Elo | Cheeky trickster who likes tactics and checks | Tactical |
| Bramble | 1,450 Elo | Patient forest guardian who protects its king | Defensive |
| Duchess Mallow | 1,750 Elo | Composed strategist who improves positions carefully | Positional |
| Nocturne | 2,200 Elo | Silent tactician who looks for forcing lines | Tactical |
| Morrow | 1 displayed | Sweet-faced enigma; polite, mysterious, and secretly unrestricted | Tactical / full engine |

Ratings are local estimates for this project, not calibrated online ratings.

## Included features

- A conversation panel for every cat with a scrollable chat history, a message field, and quick-reply prompts.
- Character-specific, scripted responses for greetings, compliments, challenges, questions, affection, rematches, and game results. Free-text messages are locally classified into those response categories; the cats do not use a remote generative AI service.
- Personality cards describe each cat's temperament, interests, habits, and speaking voice.
- Automatic in-game reactions still respond to thinking, captures, checks, and checkmate.
- Morrow is an original mystery opponent with a displayed rating of 1 and unrestricted Stockfish strength in standard chess. Her name, calico design, dialogue, and story are original; she is a new character built around the broad idea of a deceptively underestimated cat opponent, not a copy of Chess.com's Mittens.

- Nine individual cat portrait PNGs.
- Nine subtle looping idle GIFs, one per cat.
- One looping reaction GIF used in the character dialogue panel.
- Original move reactions for thinking, captures, checks, being checked, checkmate, wins, losses, and draws.
- A dedicated **Cat personalities** filter in the opponent browser.
- All nine cats available in guided-practice opponent selection.
- Existing 63+ opponent roster and existing chess rules remain available.
- A small style bias in standard-chess Stockfish candidate selection; custom-variant fallback search already uses the same attacking, defensive, positional, and tactical style categories.

The first eight cat Elo labels are local estimates, not calibrated online ratings. Morrow intentionally displays 1 while standard-chess play uses unrestricted Stockfish; custom chess variants use the existing variant-search fallback. Personality dialogue is cosmetic and does not alter legal moves.
