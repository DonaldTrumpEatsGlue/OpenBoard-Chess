// Shared catalog of piece collections and board-theme matching rules.
// Loaded in the browser and by the piece-style build and test scripts.
(function (root) {
  const pieceSlugs = [
    'king', 'queen', 'rook', 'bishop', 'knight', 'pawn',
    'archbishop', 'chancellor', 'paladin', 'star', 'dragon', 'pegasus',
    'camel', 'elephant', 'unicorn', 'griffin', 'lion', 'hound', 'ram',
    'centaur', 'catapult', 'cannon', 'automaton', 'clocktower', 'bastion',
    'ship', 'anvil', 'chariot', 'clocktower_alt', 'ballista', 'spearpawn',
    'witch', 'halberdier', 'astral_globe', 'archer', 'jester', 'noble',
    'angel', 'phoenix', 'serpent', 'grim_reaper', 'monk', 'viking',
    'sea_serpent', 'valkyrie', 'samurai', 'gargoyle', 'templar',
  ];
  const coreSlugs = [
    'king', 'queen', 'rook', 'bishop', 'knight', 'pawn',
    'dragon', 'unicorn', 'phoenix', 'witch', 'griffin', 'paladin',
  ];
  const categories = [
    { id: 'heritage', name: 'Heritage and History' },
    { id: 'fantasy', name: 'Fantasy and Legend' },
    { id: 'materials', name: 'Materials and Luxury' },
    { id: 'futuristic', name: 'Modern and Futuristic' },
    { id: 'nature', name: 'Nature and Elements' },
    { id: 'playful', name: 'Seasonal and Playful' },
    { id: 'themed', name: 'Themed Piece Packs' },
    { id: 'colorways', name: 'Classic Colorways' },
  ];

  // Each new collection is drawn from scratch as vector art for every piece type.
  // `matchThemes` lists the board themes that suit the collection best.
  const newCollections = [
    // Heritage and History
    { id: 'staunton-heritage', name: 'Staunton Heritage', category: 'heritage', description: 'Classic ivory and walnut chessmen with warm hand-polished edges.', matchThemes: ['walnut', 'golden-hour'] },
    { id: 'regency-court', name: 'Regency Court', category: 'heritage', description: 'Warm ivory figures with burgundy lacquer and fine gold trim.', matchThemes: ['crimson-court', 'ivory-marble'] },
    { id: 'dragon-court', name: 'Imperial Dragon Court', category: 'heritage', description: 'Cinnabar red, jade green, and bright gold from imperial court art.', matchThemes: ['emerald-dynasty', 'golden-hour'] },
    { id: 'edo-lacquer', name: 'Edo Lacquer', category: 'heritage', description: 'Glossy black lacquer, warm ivory, and a vermilion sun.', matchThemes: ['crimson-court', 'walnut'] },
    { id: 'norse-runestone', name: 'Norse Runestone', category: 'heritage', description: 'Carved slate and frost teal with gold rune marks.', matchThemes: ['nordic-rune'] },
    { id: 'nile-dynasty', name: 'Nile Dynasty', category: 'heritage', description: 'Warm sandstone with lapis blue and gold stripes.', matchThemes: ['desert-sand', 'ancient-parchment', 'bronze-age'] },
    { id: 'classical-laurel', name: 'Classical Laurel', category: 'heritage', description: 'Pale carved marble with verdigris and gold leaf accents.', matchThemes: ['ivory-marble', 'celestial'] },
    { id: 'medieval-tournament', name: 'Medieval Tournament', category: 'heritage', description: 'Painted wood with heraldic blue, red, and gold.', matchThemes: ['ancient-parchment', 'military'] },
    // Fantasy and Legend
    { id: 'dragonfire-scales', name: 'Dragonfire Scales', category: 'fantasy', description: 'Charred stone with glowing ember cracks and dragon scales.', matchThemes: ['dragon-scale', 'solar-flare', 'inferno'] },
    { id: 'shadow-demon', name: 'Shadow Demon', category: 'fantasy', description: 'Blackened obsidian with violet glow and crimson accents.', matchThemes: ['blood-moon', 'haunted', 'violet-nebula'] },
    { id: 'celestial-halo', name: 'Celestial Halo', category: 'fantasy', description: 'Moon-white figures with sky-blue wings and a gold halo.', matchThemes: ['celestial'] },
    { id: 'necromancer-bone', name: 'Necromancer Bone', category: 'fantasy', description: 'Old bone, dark iron, and toxic green rune light.', matchThemes: ['haunted', 'toxic-slime'] },
    { id: 'arcane-wizard', name: 'Arcane Wizard', category: 'fantasy', description: 'Midnight blue with starlight cyan and gold stars.', matchThemes: ['royal-amethyst', 'violet-nebula'] },
    { id: 'elven-moonwood', name: 'Elven Moonwood', category: 'fantasy', description: 'Pale moonwood, silver leaf, and soft gold filigree.', matchThemes: ['meadow', 'forest-moss'] },
    { id: 'dwarven-forge', name: 'Dwarven Forge', category: 'fantasy', description: 'Hammered iron, brass gears, and glowing forge metal.', matchThemes: ['copper-forge', 'steampunk'] },
    { id: 'gothic-stained', name: 'Gothic Stained Glass', category: 'fantasy', description: 'Dark slate with stained crimson, violet, and bone highlights.', matchThemes: ['royal-amethyst', 'blood-moon'] },
    // Materials and Luxury
    { id: 'carrara-marble', name: 'Carrara Marble', category: 'materials', description: 'White veined marble with fine antique gold details.', matchThemes: ['ivory-marble'] },
    { id: 'obsidian-gold', name: 'Obsidian and Gold', category: 'materials', description: 'Black glass with sharp gold veins and a mirror shine.', matchThemes: ['obsidian-gold', 'onyx'] },
    { id: 'royal-gold', name: 'Royal Gold', category: 'materials', description: 'Polished gold with ruby inlays and bright yellow highlights.', matchThemes: ['obsidian-gold', 'golden-hour'] },
    { id: 'jade-temple', name: 'Jade Temple', category: 'materials', description: 'Carved green jade with ivory cloud details and gold trim.', matchThemes: ['jade-temple', 'emerald-dynasty'] },
    { id: 'cobalt-porcelain', name: 'Cobalt Porcelain', category: 'materials', description: 'White porcelain with cobalt blue flowers and a glass glaze.', matchThemes: ['royal-blue', 'sapphire-mist'] },
    { id: 'polished-silver', name: 'Polished Silver', category: 'materials', description: 'Bright chrome steel with cool graphite shadows.', matchThemes: ['silver-knight', 'monochrome', 'military', 'arctic-silver'] },
    // Modern and Futuristic
    { id: 'cyberpunk-circuit', name: 'Cyberpunk Circuit', category: 'futuristic', description: 'Dark chrome with glowing cyan and magenta circuit lines.', matchThemes: ['cyberpunk', 'midnight-neon', 'sapphire'] },
    { id: 'neon-grid', name: 'Neon Grid', category: 'futuristic', description: 'Black glass with electric lime and violet light.', matchThemes: ['toxic-slime', 'electric-lime'] },
    { id: 'holo-prism', name: 'Holo Prism', category: 'futuristic', description: 'Iridescent rainbow glass with bright white edges.', matchThemes: ['sapphire', 'frostfire'] },
    { id: 'galactic-starfield', name: 'Galactic Starfield', category: 'futuristic', description: 'Deep space blue with violet nebula clouds and gold stars.', matchThemes: ['galaxy', 'violet-nebula'] },
    { id: 'steampunk-clockwork', name: 'Steampunk Clockwork', category: 'futuristic', description: 'Brass, copper, and dark leather with clockwork gears.', matchThemes: ['steampunk', 'copper-forge'] },
    { id: 'arcade-8bit', name: 'Arcade 8-Bit', category: 'futuristic', description: 'Bold pixel art with cyan, magenta, and yellow blocks.', matchThemes: ['retro-arcade'] },
    // Nature and Elements
    { id: 'forest-moss', name: 'Forest Moss', category: 'nature', description: 'Warm carved wood with green leaves and soft moss.', matchThemes: ['meadow', 'forest-moss'] },
    { id: 'ocean-pearl', name: 'Ocean Pearl', category: 'nature', description: 'Deep teal glass with pearl shine, bubbles, and coral.', matchThemes: ['deep-sea', 'oceanic-pearl', 'ocean-depth'] },
    { id: 'glacier-crystal', name: 'Glacier Crystal', category: 'nature', description: 'Frosted blue crystal with snow marks and bright rims.', matchThemes: ['glacier', 'frostfire', 'arctic-silver'] },
    { id: 'inferno-lava', name: 'Inferno Lava', category: 'nature', description: 'Black basalt with glowing lava cracks and hot orange light.', matchThemes: ['inferno', 'lava-rock'] },
    { id: 'sakura-petals', name: 'Sakura Petals', category: 'nature', description: 'Blush pink porcelain with plum lines and petals.', matchThemes: ['sakura', 'rose-quartz', 'cherry-blossom', 'sunset'] },
    // Seasonal and Playful
    { id: 'halloween-haunt', name: 'Halloween Haunt', category: 'playful', description: 'Pumpkin orange, dark purple, and spooky green light.', matchThemes: ['pumpkin', 'blood-moon'] },
    { id: 'christmas-garland', name: 'Christmas Garland', category: 'playful', description: 'Evergreen, warm red, gold bells, and snow.', matchThemes: ['forest-moss', 'arctic-silver'] },
    { id: 'sweet-shop', name: 'Sweet Shop', category: 'playful', description: 'Pastel pink and blue with bright candy sprinkles.', matchThemes: ['candy-pop', 'pastel-dream'] },
    { id: 'pirate-cove', name: 'Pirate Cove', category: 'playful', description: 'Weathered planks, sea teal, and gold treasure trim.', matchThemes: ['deep-sea', 'steampunk'] },
    { id: 'toy-chest', name: 'Toy Chest', category: 'playful', description: 'Rounded wooden toys in bright red, blue, and yellow.', matchThemes: ['candy-pop', 'retro-arcade'] },
  ];

  // The first expansion added 16 complete colorways and one special illustrated subset.
  // They stay available and keep their existing ids and assets.
  const legacyCollections = [
    { id: 'woodland', name: 'Woodland Carving', description: 'Ivory oak, leaf-green inlays, and dark bark.', matchThemes: ['meadow', 'forest-moss', 'dragon-scale'] },
    { id: 'frost', name: 'Glacial Crystal', description: 'Frosted ivory, blue crystal, and deep glacier glass.', matchThemes: ['glacier', 'nordic-rune', 'frostfire', 'arctic-silver', 'sapphire-mist'] },
    { id: 'imperial', name: 'Imperial Amethyst', description: 'Ivory marble, royal purple, and antique gold.', matchThemes: ['royal-amethyst', 'royal-blue', 'ivory-marble'] },
    { id: 'neon', name: 'Neon Circuit', description: 'Glowing cyan circuitry with violet and magenta contrast.', matchThemes: ['midnight-neon', 'cyberpunk', 'toxic-slime', 'electric-lime', 'sapphire', 'retro-arcade'] },
    { id: 'inferno', name: 'Inferno Forged', description: 'Burnished ivory, ember-orange edges, and volcanic iron.', matchThemes: ['blood-moon', 'inferno', 'lava-rock', 'solar-flare', 'pumpkin'] },
    { id: 'sakura', name: 'Sakura Porcelain', description: 'Blush porcelain, cherry-petal pink, and plum lacquer.', matchThemes: ['sakura', 'rose-quartz', 'cherry-blossom', 'sunset'] },
    { id: 'desert', name: 'Ancient Sandstone', description: 'Carved limestone, warm sandstone, and bronze trim.', matchThemes: ['walnut', 'desert-sand', 'ancient-parchment', 'golden-hour', 'bronze-age', 'steampunk', 'copper-forge'] },
    { id: 'ocean', name: 'Oceanic Pearl', description: 'Sea-glass pearl, deep teal, and luminous turquoise.', matchThemes: ['deep-sea', 'oceanic-pearl', 'ocean-depth'] },
    { id: 'silver', name: 'Silver Knight', description: 'Polished silver, cool steel, and gunmetal.', matchThemes: ['silver-knight', 'monochrome', 'onyx', 'military'] },
    { id: 'void', name: 'Void Nebula', description: 'Midnight indigo, nebula violet, and starlit lavender.', matchThemes: ['violet-nebula', 'galaxy', 'haunted'] },
    { id: 'jade', name: 'Jade Dynasty', description: 'Celadon jade, emerald carving, and muted gold.', matchThemes: ['emerald-dynasty', 'jade-temple'] },
    { id: 'pastel', name: 'Pastel Dream', description: 'Soft lavender, rosewater, mint, and pastel enamel.', matchThemes: ['candy-pop', 'pastel-dream'] },
    { id: 'obsidian', name: 'Obsidian Gold', description: 'Obsidian black, dark bronze, and sharp gold highlights.', matchThemes: ['obsidian-gold'] },
    { id: 'crimson', name: 'Crimson Court', description: 'Ivory enamel, wine-red lacquer, and ruby accents.', matchThemes: ['crimson-court'] },
    { id: 'celestial-marble', name: 'Celestial Marble', description: 'Moonstone silver, pale blue, and celestial lilac.', matchThemes: ['celestial', 'ivory-marble'], assetBase: './piece-styles/celestial' },
    { id: 'pixel-arcade-classic', name: 'Pixel Arcade Classic', description: 'Retro pixelated cyan, cobalt, and electric magenta.', matchThemes: ['retro-arcade'], assetBase: './piece-styles/pixel-arcade' },
    { id: 'enchanted-carving', name: 'Enchanted Carving', description: 'Detailed carved fantasy art for the 12 core pieces. Other piece types use the original artwork.', matchThemes: ['walnut', 'forest-moss'], kind: 'partial', source: 'illustrated-subset' },
  ];

  // Twelve material and palette skins derived from the original Openboard artwork.
  // Each pack has all 48 pieces in White and Black under pieces/themes/<id>.
  const materialCollections = [
    { id: 'aurora-borealis', name: 'Aurora Borealis', description: 'Cool sea-glass teal, aurora mint, and deep blue-green outlines.' },
    { id: 'garnet-velvet', name: 'Garnet Velvet', description: 'Garnet, muted wine, rose, and warm ivory highlights.' },
    { id: 'cobalt-enamel', name: 'Cobalt Enamel', description: 'Deep cobalt blue, porcelain, and clear steel-blue linework.' },
    { id: 'verdigris-bronze', name: 'Verdigris Bronze', description: 'Aged bronze with restrained oxidized teal accents.' },
    { id: 'moonstone-silver', name: 'Moonstone Silver', description: 'Pearl silver, cool lavender shadows, and graphite outlines.' },
    { id: 'amber-resin', name: 'Amber Resin', description: 'Honey amber, warm cream, and dark resin outlines.' },
    { id: 'crimson-lacquer', name: 'Crimson Lacquer', description: 'Deep lacquer red, muted scarlet, and pale warm highlights.' },
    { id: 'lichen-stone', name: 'Lichen Stone', description: 'Muted stone, moss green, and natural mineral highlights.' },
    { id: 'opal-mist', name: 'Opal Mist', description: 'Soft opal lilac, pale rose, and misty blue undertones.' },
    { id: 'frosted-slate', name: 'Frosted Slate', description: 'Glacier blue, slate, and icy silver highlights.' },
    { id: 'rosewood-porcelain', name: 'Rosewood Porcelain', description: 'Rosewood brown, warm porcelain, and muted blush accents.' },
    { id: 'solar-brass', name: 'Solar Brass', description: 'Brushed brass, pale gold, and dark bronze detailing.' },
  ];

  // The user's 50 themed packs live in pieces/themes and keep their existing ids.
  const themedPacks = [
    { id: 'imperial-gold', name: 'Imperial Gold' },
    { id: 'obsidian-citadel', name: 'Obsidian Citadel' },
    { id: 'royal-amethyst', name: 'Royal Amethyst' },
    { id: 'emerald-court', name: 'Emerald Court' },
    { id: 'sapphire-regent', name: 'Sapphire Regent' },
    { id: 'ruby-dynasty', name: 'Ruby Dynasty' },
    { id: 'frostfire', name: 'Frostfire' },
    { id: 'jade-pavilion', name: 'Jade Pavilion' },
    { id: 'rose-quartz', name: 'Rose Quartz' },
    { id: 'celestial', name: 'Celestial' },
    { id: 'cyber-neon', name: 'Cyber Neon' },
    { id: 'plasma-grid', name: 'Plasma Grid' },
    { id: 'synthwave', name: 'Synthwave' },
    { id: 'laser-chrome', name: 'Laser Chrome' },
    { id: 'holographic-prism', name: 'Holographic Prism' },
    { id: 'steampunk-brass', name: 'Steampunk Brass' },
    { id: 'clockwork-copper', name: 'Clockwork Copper' },
    { id: 'industrial-carbon', name: 'Industrial Carbon' },
    { id: 'titanium-forge', name: 'Titanium Forge' },
    { id: 'damascus-steel', name: 'Damascus Steel' },
    { id: 'walnut-classic', name: 'Walnut Classic' },
    { id: 'mahogany-carved', name: 'Mahogany Carved' },
    { id: 'bamboo-zen', name: 'Bamboo Zen' },
    { id: 'ancient-oak', name: 'Ancient Oak' },
    { id: 'marble-palace', name: 'Marble Palace' },
    { id: 'onyx-marble', name: 'Onyx Marble' },
    { id: 'granite-monument', name: 'Granite Monument' },
    { id: 'alabaster', name: 'Alabaster' },
    { id: 'terracotta', name: 'Terracotta' },
    { id: 'desert-sandstone', name: 'Desert Sandstone' },
    { id: 'oceanic-pearl', name: 'Oceanic Pearl' },
    { id: 'deep-sea', name: 'Deep Sea' },
    { id: 'coral-reef', name: 'Coral Reef' },
    { id: 'arctic-glass', name: 'Arctic Glass' },
    { id: 'volcanic-obsidian', name: 'Volcanic Obsidian' },
    { id: 'dragon-ember', name: 'Dragon Ember' },
    { id: 'phoenix-flame', name: 'Phoenix Flame' },
    { id: 'gothic-cathedral', name: 'Gothic Cathedral' },
    { id: 'haunted-ivory', name: 'Haunted Ivory' },
    { id: 'blood-moon', name: 'Blood Moon' },
    { id: 'forest-spirit', name: 'Forest Spirit' },
    { id: 'mossy-ruins', name: 'Mossy Ruins' },
    { id: 'sakura-blossom', name: 'Sakura Blossom' },
    { id: 'watercolor-garden', name: 'Watercolor Garden' },
    { id: 'pastel-dream', name: 'Pastel Dream' },
    { id: 'candy-pop', name: 'Candy Pop' },
    { id: 'toy-blocks', name: 'Toy Blocks' },
    { id: 'pixel-arcade', name: 'Pixel Arcade' },
    { id: 'blueprint', name: 'Blueprint' },
    { id: 'monochrome-ink', name: 'Monochrome Ink' },
  ];

  const collections = [
    ...newCollections.map((style) => ({ ...style, kind: 'complete', source: 'new-vector' })),
    ...materialCollections.map((style) => ({
      ...style,
      category: 'materials',
      description: `${style.description} Derived from the original Openboard artwork.`,
      matchThemes: [],
      kind: 'complete',
      source: 'material-skin',
      assetBase: `./pieces/themes/${style.id}`,
    })),
    ...themedPacks.map((style) => ({
      ...style,
      category: 'themed',
      description: `${style.name} colors on the classic Openboard piece silhouettes.`,
      matchThemes: [],
      kind: 'complete',
      source: 'themed-pack',
      assetBase: `./pieces/themes/${style.id}`,
    })),
    ...legacyCollections.map((style) => ({
      category: 'colorways',
      kind: 'complete',
      source: 'classic-colorway',
      ...style,
    })),
  ].map((style) => ({
    ...style,
    pieces: style.kind === 'partial' ? coreSlugs.slice() : pieceSlugs.slice(),
    assetBase: style.assetBase || `./piece-styles/${style.id}`,
    preview: `./piece-styles/previews/${style.id}.png`,
  }));

  // Automatic matching for all 50 board themes in src/visual-themes.js.
  const autoMap = {
    'meadow': 'forest-moss',
    'glacier': 'glacier-crystal',
    'walnut': 'staunton-heritage',
    'desert-sand': 'nile-dynasty',
    'ancient-parchment': 'medieval-tournament',
    'forest-moss': 'forest-moss',
    'deep-sea': 'ocean-pearl',
    'oceanic-pearl': 'ocean-pearl',
    'nordic-rune': 'norse-runestone',
    'golden-hour': 'staunton-heritage',
    'royal-amethyst': 'gothic-stained',
    'crimson-court': 'regency-court',
    'obsidian-gold': 'obsidian-gold',
    'emerald-dynasty': 'jade-temple',
    'rose-quartz': 'sakura-blossom',
    'ivory-marble': 'carrara-marble',
    'jade-temple': 'jade-temple',
    'violet-nebula': 'galactic-starfield',
    'royal-blue': 'cobalt-porcelain',
    'celestial': 'celestial-halo',
    'midnight-neon': 'cyberpunk-circuit',
    'cyberpunk': 'cyberpunk-circuit',
    'toxic-slime': 'neon-grid',
    'frostfire': 'glacier-crystal',
    'galaxy': 'galactic-starfield',
    'electric-lime': 'neon-grid',
    'retro-arcade': 'arcade-8bit',
    'solar-flare': 'dragonfire-scales',
    'sapphire': 'holo-prism',
    'ocean-depth': 'ocean-pearl',
    'blood-moon': 'shadow-demon',
    'haunted': 'shadow-demon',
    'copper-forge': 'steampunk-clockwork',
    'inferno': 'inferno-lava',
    'lava-rock': 'inferno-lava',
    'steampunk': 'steampunk-clockwork',
    'dragon-scale': 'dragonfire-scales',
    'onyx': 'obsidian-gold',
    'silver-knight': 'polished-silver',
    'military': 'polished-silver',
    'sakura': 'sakura-petals',
    'candy-pop': 'sweet-shop',
    'pastel-dream': 'sweet-shop',
    'cherry-blossom': 'sakura-petals',
    'arctic-silver': 'glacier-crystal',
    'monochrome': 'polished-silver',
    'bronze-age': 'nile-dynasty',
    'pumpkin': 'halloween-haunt',
    'sunset': 'sakura-petals',
    'sapphire-mist': 'cobalt-porcelain',
  };

  const byId = new Map(collections.map((style) => [style.id, style]));
  const original = {
    id: 'supplied',
    name: 'Original Openboard Pieces',
    category: 'original',
    description: 'The original outlined Openboard artwork for all 48 piece types.',
    kind: 'complete',
    source: 'original',
    pieces: pieceSlugs.slice(),
    assetBase: './pieces',
    preview: './piece-styles/previews/supplied.png',
  };
  const api = {
    version: 2,
    pieceSlugs,
    coreSlugs,
    categories,
    collections,
    byId,
    autoMap,
    original,
    defaultCollectionId: 'supplied',
    autoCollectionId: 'auto',
    getCollection(id) {
      return byId.get(id) || null;
    },
    resolve(selectedId, boardThemeId) {
      if (selectedId === 'supplied' || !selectedId) return original;
      if (selectedId === 'auto') {
        const autoId = autoMap[boardThemeId] || collections[0].id;
        return byId.get(autoId) || collections[0];
      }
      return byId.get(selectedId) || null;
    },
    previewFor(style) {
      if (!style) return original.preview;
      return style.preview || original.preview;
    },
  };
  root.OpenboardPieceStyles = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
