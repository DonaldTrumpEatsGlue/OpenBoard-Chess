// Update notes shown in the Announcements tab and the new-update popup.
// Add a new entry at the top with a new id. A new id makes the popup show once.
window.OpenboardAnnouncements = [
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
