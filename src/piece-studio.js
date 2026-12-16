(() => {
  const storageKey = 'openboard-piece-studio-v1';
  const projectileTypes = ['arrow', 'bolt', 'cannonball', 'stone', 'flame', 'magic', 'arcane', 'laser'];
  const projectileDirectionModes = ['all', 'straight', 'diagonal', 'move', 'vectors'];
  const builtInPieces = [
    { id: 'standard-pawn', name: 'Pawn', symbol: '♙', description: 'Forward step; add diagonal capture vectors.', vectors: [{ dx: 0, dy: 1, mode: 'move' }, { dx: -1, dy: 1, mode: 'capture' }, { dx: 1, dy: 1, mode: 'capture' }], movementType: 'step', captureMode: 'both', range: 1, mirror: true, jump: false, royal: false, promotion: true },
    { id: 'standard-rook', name: 'Rook', symbol: '♖', description: 'Slides along ranks and files.', vectors: [{ dx: 1, dy: 0, mode: 'both' }, { dx: -1, dy: 0, mode: 'both' }, { dx: 0, dy: 1, mode: 'both' }, { dx: 0, dy: -1, mode: 'both' }], movementType: 'slide', captureMode: 'both', range: 8, mirror: false, jump: false, royal: false, promotion: false },
    { id: 'standard-knight', name: 'Knight', symbol: '♘', description: 'Leaps in an L shape.', vectors: [{ dx: 1, dy: 2, mode: 'both' }, { dx: 2, dy: 1, mode: 'both' }, { dx: -1, dy: 2, mode: 'both' }, { dx: -2, dy: 1, mode: 'both' }, { dx: 1, dy: -2, mode: 'both' }, { dx: 2, dy: -1, mode: 'both' }, { dx: -1, dy: -2, mode: 'both' }, { dx: -2, dy: -1, mode: 'both' }], movementType: 'leap', captureMode: 'both', range: 1, mirror: false, jump: true, royal: false, promotion: false },
    { id: 'standard-bishop', name: 'Bishop', symbol: '♗', description: 'Slides along diagonals.', vectors: [{ dx: 1, dy: 1, mode: 'both' }, { dx: -1, dy: 1, mode: 'both' }, { dx: 1, dy: -1, mode: 'both' }, { dx: -1, dy: -1, mode: 'both' }], movementType: 'slide', captureMode: 'both', range: 8, mirror: false, jump: false, royal: false, promotion: false },
    { id: 'standard-queen', name: 'Queen', symbol: '♕', description: 'Slides along ranks, files, and diagonals.', vectors: [{ dx: 1, dy: 0, mode: 'both' }, { dx: -1, dy: 0, mode: 'both' }, { dx: 0, dy: 1, mode: 'both' }, { dx: 0, dy: -1, mode: 'both' }, { dx: 1, dy: 1, mode: 'both' }, { dx: -1, dy: 1, mode: 'both' }, { dx: 1, dy: -1, mode: 'both' }, { dx: -1, dy: -1, mode: 'both' }], movementType: 'slide', captureMode: 'both', range: 8, mirror: false, jump: false, royal: false, promotion: false },
    { id: 'standard-king', name: 'King', symbol: '♔', description: 'Moves one square in any direction.', vectors: [{ dx: 1, dy: 0, mode: 'both' }, { dx: -1, dy: 0, mode: 'both' }, { dx: 0, dy: 1, mode: 'both' }, { dx: 0, dy: -1, mode: 'both' }, { dx: 1, dy: 1, mode: 'both' }, { dx: -1, dy: 1, mode: 'both' }, { dx: 1, dy: -1, mode: 'both' }, { dx: -1, dy: -1, mode: 'both' }], movementType: 'step', captureMode: 'both', range: 1, mirror: false, jump: false, royal: true, promotion: false },
  ];
  const dialog = document.querySelector('#piece-studio-dialog');
  if (!dialog) return;

  const board = document.querySelector('#studio-board');
  const pieceList = document.querySelector('#studio-piece-list');
  const nameInput = document.querySelector('#studio-name');
  const symbolInput = document.querySelector('#studio-symbol');
  const descriptionInput = document.querySelector('#studio-description');
  const typeInput = document.querySelector('#studio-movement-type');
  const captureInput = document.querySelector('#studio-capture-mode');
  const sideInput = document.querySelector('#studio-side');
  const rangeInput = document.querySelector('#studio-range');
  const rangeOutput = document.querySelector('#studio-range-output');
  const mirrorInput = document.querySelector('#studio-mirror');
  const jumpInput = document.querySelector('#studio-jump');
  const royalInput = document.querySelector('#studio-royal');
  const promotionInput = document.querySelector('#studio-promotion');
  const projectileInput = document.querySelector('#studio-projectile');
  const infectionInput = document.querySelector('#studio-infection');
  const projectileSettings = document.querySelector('#studio-projectile-settings');
  const projectileFields = {
    type: document.querySelector('#studio-projectile-type'),
    range: document.querySelector('#studio-projectile-range'),
    directions: document.querySelector('#studio-projectile-directions'),
    blocked: document.querySelector('#studio-projectile-blocked'),
    targets: document.querySelector('#studio-projectile-targets'),
  };
  const partRow = document.querySelector('#studio-part-row');
  const partSelect = document.querySelector('#studio-part-select');
  const partTypeInput = document.querySelector('#studio-part-type');
  const partRangeInput = document.querySelector('#studio-part-range');
  const partAddButton = document.querySelector('#studio-part-add');
  const partRemoveButton = document.querySelector('#studio-part-remove');
  const presetList = document.querySelector('#studio-preset-list');
  const presetDetails = document.querySelector('#studio-preset-details');
  const presetSearch = document.querySelector('#studio-preset-search');
  const presetCount = document.querySelector('#studio-preset-count');
  const imageFileInput = document.querySelector('#studio-image-file');
  const imageUrlInput = document.querySelector('#studio-image-url');
  const imageClearButton = document.querySelector('#studio-image-clear');
  const imagePreview = document.querySelector('#studio-image-preview');
  const jsonInput = document.querySelector('#studio-json');
  const status = document.querySelector('#studio-status');
  const history = [];
  const future = [];
  let savedPieces = loadPieces();
  let definition = structuredClone(builtInPieces[0]);
  let selectedId = null;
  let testMode = false;
  let testTool = 'move';
  let previewSide = 'w';
  let piecePosition = { x: 0, y: 0 };
  let blockers = new Map();
  let boardRadius = 4;
  let compoundPartIndex = 0;
  let selectedPresetId = null;

  function withoutLegacyRules(piece) {
    if (!piece || typeof piece !== 'object') return piece;
    const clean = { ...piece };
    delete clean.backwardPromotion;
    return clean;
  }

  function loadPieces() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
      return Array.isArray(saved)
        ? saved.map(withoutLegacyRules).filter(isValidDefinition)
        : [];
    } catch (error) {
      console.error('Could not load custom piece studio library:', error);
      return [];
    }
  }

  function isCompound(piece) {
    return piece?.movementType === 'compound';
  }

  function validVectorList(vectors) {
    return Array.isArray(vectors) && vectors.length <= 288
      && vectors.every((vector) => vector && Number.isInteger(vector.dx) && Number.isInteger(vector.dy)
        && Math.abs(vector.dx) <= 8 && Math.abs(vector.dy) <= 8
        && (vector.dx !== 0 || vector.dy !== 0)
        && (vector.mode === undefined || ['both', 'move', 'capture', 'attack'].includes(vector.mode)));
  }

  function validParts(parts) {
    return Array.isArray(parts) && parts.length >= 1 && parts.length <= 4
      && parts.every((part) => part && ['step', 'slide', 'leap'].includes(part.movementType)
        && Number.isInteger(part.range) && part.range >= 1 && part.range <= 8
        && validVectorList(part.vectors));
  }

  function normalizeStudioProjectile(value) {
    if (value === true) {
      return { enabled: true, type: 'bolt', range: 3, directions: 'move', vectors: [], blocked: true, targets: 'any' };
    }
    if (!value || typeof value !== 'object' || value.enabled !== true) return null;
    return {
      enabled: true,
      type: projectileTypes.includes(value.type) ? value.type : 'bolt',
      range: Number.isInteger(value.range) && value.range >= 0 && value.range <= 20 ? value.range : 3,
      directions: projectileDirectionModes.includes(value.directions) ? value.directions : 'move',
      vectors: Array.isArray(value.vectors)
        ? value.vectors
          .filter((vector) => vector && Number.isInteger(vector.dx) && Number.isInteger(vector.dy)
            && Math.abs(vector.dx) <= 8 && Math.abs(vector.dy) <= 8 && (vector.dx !== 0 || vector.dy !== 0))
          .slice(0, 16)
          .map((vector) => ({ dx: vector.dx, dy: vector.dy }))
        : [],
      blocked: value.blocked !== false,
      targets: value.targets === 'any' || ['p', 'n', 'b', 'r', 'q'].includes(value.targets) ? value.targets : 'any',
    };
  }

  function isValidDefinition(piece) {
    return Boolean(piece && (piece.id === undefined || typeof piece.id === 'string')
      && typeof piece.name === 'string' && piece.name.trim().length > 0
      && (piece.symbol === undefined || typeof piece.symbol === 'string')
      && (piece.description === undefined || typeof piece.description === 'string')
      && (piece.captureMode === undefined || ['both', 'move', 'capture', 'attack'].includes(piece.captureMode))
      && ['mirror', 'jump', 'royal', 'promotion', 'infection', 'preset'].every((property) => piece[property] === undefined || typeof piece[property] === 'boolean')
      && (piece.infectionArea === undefined || ['plus', 'diagonal', 'square'].includes(piece.infectionArea))
      && (piece.projectile === undefined || typeof piece.projectile === 'boolean' || normalizeStudioProjectile(piece.projectile) !== null)
      && (piece.image === undefined || isCustomImageValue(piece.image))
      && (piece.images === undefined || Boolean(piece.images && typeof piece.images === 'object'
        && isCustomImageValue(piece.images.w) && isCustomImageValue(piece.images.b)))
      && validVectorList(piece.vectors)
      && (isCompound(piece) ? validParts(piece.parts)
        : ['step', 'slide', 'leap'].includes(piece.movementType)
          && Number.isInteger(piece.range) && piece.range >= 1 && piece.range <= 8));
  }

  function isCustomImageValue(value) {
    if (typeof value !== 'string' || !value || value.length > 200000) return false;
    return /^data:image\/(png|jpeg|webp|svg\+xml);base64,[a-z0-9+/=]+$/i.test(value)
      || /^https?:\/\/[^\s]+$/i.test(value)
      || /^\.?\/?pieces\/(?:presets|White|Black)\/[a-z0-9_-]+\.png(?:\?v=\d+)?$/i.test(value);
  }

  function activePart() {
    if (!isCompound(definition) || !Array.isArray(definition.parts) || !definition.parts.length) return null;
    compoundPartIndex = Math.max(0, Math.min(compoundPartIndex, definition.parts.length - 1));
    return definition.parts[compoundPartIndex];
  }

  function editVectors() {
    return activePart()?.vectors ?? definition.vectors;
  }

  function previewImage() {
    const pair = definition.images;
    if (pair && isCustomImageValue(pair[previewSide])) return pair[previewSide];
    return isCustomImageValue(definition.image) ? definition.image : '';
  }

  function previewParts() {
    const parts = isCompound(definition)
      ? (Array.isArray(definition.parts) ? definition.parts : [])
      : [{ movementType: definition.movementType, range: definition.range, vectors: definition.vectors }];
    return parts.map((part) => ({
      movementType: part.movementType,
      range: part.range,
      jump: part.jump === true || definition.jump === true,
      vectors: (part.vectors ?? []).map((vector) => ({
        ...vector,
        dy: definition.mirror && previewSide === 'b' ? -vector.dy : vector.dy,
        mode: vector.mode ?? definition.captureMode ?? 'both',
      })),
    }));
  }

  function cloneDefinition() {
    return structuredClone(definition);
  }

  function loadImage(dataUrl) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('That image could not be read.'));
      image.src = dataUrl;
    });
  }

  async function imageFileToDataUrl(file) {
    if (!file || !/^image\//i.test(file.type)) {
      throw new Error('Choose a PNG, JPEG, WebP, or SVG image.');
    }
    if (file.size > 2 * 1024 * 1024) throw new Error('Choose an image smaller than 2 MB.');
    const source = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Could not read that image file.'));
      reader.readAsDataURL(file);
    });
    if (/^data:image\/svg\+xml/i.test(source)) {
      if (source.length > 120000) throw new Error('That SVG file is too large. Use a smaller file or a link.');
      return source;
    }
    const image = await loadImage(source);
    const size = 128;
    const scale = Math.min(size / (image.width || size), size / (image.height || size));
    const width = Math.max(1, Math.round((image.width || size) * scale));
    const height = Math.max(1, Math.round((image.height || size) * scale));
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('This browser cannot resize images.');
    context.drawImage(image, (size - width) / 2, (size - height) / 2, width, height);
    const dataUrl = canvas.toDataURL('image/webp', 0.92);
    if (dataUrl.length > 120000) throw new Error('The resized image is still too large. Use a simpler image.');
    return dataUrl;
  }

  function saveState() {
    const snapshot = cloneDefinition();
    history.push({
      vectors: snapshot.vectors,
      parts: snapshot.parts ?? null,
      compoundPartIndex,
      piecePosition: { ...piecePosition },
      blockers: [...blockers],
      testMode,
    });
    if (history.length > 100) history.shift();
    future.length = 0;
  }

  function restoreState(state) {
    definition.vectors = structuredClone(state.vectors);
    if (state.parts) definition.parts = structuredClone(state.parts);
    compoundPartIndex = Number.isInteger(state.compoundPartIndex) ? state.compoundPartIndex : 0;
    piecePosition = { ...state.piecePosition };
    blockers = new Map(state.blockers);
    testMode = state.testMode;
    render();
  }

  function resetTestPosition() {
    piecePosition = { x: 0, y: 0 };
    blockers = new Map();
  }

  function loadDefinition(piece, id = null) {
    definition = withoutLegacyRules(structuredClone(piece));
    selectedId = id;
    definition.id = id ?? definition.id;
    history.length = 0;
    future.length = 0;
        testMode = false;
    compoundPartIndex = 0;
    resetTestPosition();

    syncControls();
    render();
  }

  function syncControls() {
    nameInput.value = definition.name;
    symbolInput.value = definition.symbol ?? '✦';
    descriptionInput.value = definition.description ?? '';
    const compound = isCompound(definition);
    const part = activePart();
    typeInput.value = compound ? 'compound' : definition.movementType;
    typeInput.disabled = compound;
    rangeInput.disabled = compound;
    captureInput.value = definition.captureMode ?? 'both';
    const activeRange = compound ? (part?.range ?? 1) : definition.range;
    rangeInput.value = String(activeRange);
    rangeOutput.value = String(activeRange);
    partRow.hidden = !compound;
    if (compound) {
      const parts = Array.isArray(definition.parts) ? definition.parts : [];
      partSelect.replaceChildren(...parts.map((entry, index) => new Option(
        `Part ${index + 1}: ${entry.movementType}${entry.movementType === 'slide' ? ` (${entry.range})` : ''}`,
        String(index),
      )));
      partSelect.value = String(compoundPartIndex);
      partTypeInput.value = part?.movementType ?? 'step';
      partRangeInput.value = String(part?.range ?? 1);
      partAddButton.disabled = parts.length >= 4;
      partRemoveButton.disabled = parts.length <= 1;
    }
    mirrorInput.checked = definition.mirror === true;
    jumpInput.checked = definition.jump === true;
    royalInput.checked = definition.royal === true;
    promotionInput.checked = definition.promotion === true;
    const projectileConfig = normalizeStudioProjectile(definition.projectile);
    projectileInput.checked = Boolean(projectileConfig);
    projectileSettings.hidden = !projectileConfig;
    projectileFields.directions.querySelector('option[value="vectors"]').disabled =
      projectileDirectionVectors(definition).length === 0;
    if (projectileConfig) {
      projectileFields.type.value = projectileConfig.type;
      projectileFields.range.value = String(projectileConfig.range);
      projectileFields.directions.value = projectileConfig.directions;
      projectileFields.blocked.checked = projectileConfig.blocked;
      projectileFields.targets.value = projectileConfig.targets;
    }
    infectionInput.checked = definition.infection === true;
    const image = previewImage();
    imageUrlInput.value = /^https?:/i.test(image) ? image : '';
    imagePreview.replaceChildren();
    imagePreview.dataset.empty = image ? 'false' : 'true';
    if (image) {
      const preview = document.createElement('img');
      preview.src = image;
      preview.alt = `${definition.name} custom image preview`;
      preview.addEventListener('error', () => {
        imagePreview.replaceChildren(document.createTextNode(definition.symbol || '✦'));
      }, { once: true });
      imagePreview.append(preview);
    } else {
      imagePreview.textContent = definition.symbol || '✦';
    }
    imageClearButton.disabled = !image;
  }

  function moveDestinations() {
    const destinations = new Map();
    for (const part of previewParts()) {
      for (const vector of part.vectors) {
        if (vector.mode === 'attack') continue;
        const dx = vector.dx;
        const dy = vector.dy;
        let stepX = dx;
        let stepY = dy;
        if (part.movementType === 'slide') {
          const divisor = greatestCommonDivisor(Math.abs(dx), Math.abs(dy)) || 1;
          stepX = dx / divisor;
          stepY = dy / divisor;
        }
        const limit = part.movementType === 'slide' ? part.range : 1;
        for (let distance = 1; distance <= limit; distance += 1) {
          const x = piecePosition.x + stepX * distance;
          const y = piecePosition.y + stepY * distance;
          if (!insideBoard(x, y)) break;
          const key = `${x},${y}`;
          const blocker = blockers.get(key);
          if (!blocker) {
            if (vector.mode === 'both' || vector.mode === 'move') destinations.set(key, 'move');
          } else {
            if (blocker === 'enemy' && (vector.mode === 'both' || vector.mode === 'capture')) destinations.set(key, 'capture');
            if (part.movementType !== 'leap' && !part.jump) break;
          }
          if (part.movementType !== 'slide') break;
        }
      }
    }
    return destinations;
  }

  function attackDestinations() {
    const destinations = new Set();
    for (const part of previewParts()) {
      for (const vector of part.vectors) {
        if (vector.mode !== 'attack' && vector.mode !== 'both' && vector.mode !== 'capture') continue;
        const divisor = part.movementType === 'slide'
          ? greatestCommonDivisor(Math.abs(vector.dx), Math.abs(vector.dy)) || 1
          : 1;
        const stepX = vector.dx / divisor;
        const stepY = vector.dy / divisor;
        const limit = part.movementType === 'slide' ? part.range : 1;
        for (let distance = 1; distance <= limit; distance += 1) {
          const x = piecePosition.x + stepX * distance;
          const y = piecePosition.y + stepY * distance;
          if (!insideBoard(x, y)) break;
          destinations.add(`${x},${y}`);
          if (blockers.has(`${x},${y}`) && !part.jump && part.movementType !== 'leap') break;
        }
      }
    }
    return destinations;
  }

  function greatestCommonDivisor(a, b) {
    while (b) [a, b] = [b, a % b];
    return a;
  }

  function insideBoard(x, y) {
    return x >= -boardRadius && x <= boardRadius && y >= -boardRadius && y <= boardRadius;
  }

  function renderBoard() {
    const ranges = previewParts().map((part) => Number(part.range) || 1);
    boardRadius = Math.max(4, ...(ranges.length ? ranges : [1]));
    const destinations = moveDestinations();
    const attacks = attackDestinations();
    board.style.setProperty('--studio-board-size', boardRadius * 2 + 1);
    board.replaceChildren();
    for (let y = boardRadius; y >= -boardRadius; y -= 1) {
      for (let x = -boardRadius; x <= boardRadius; x += 1) {
        const square = document.createElement('button');
        square.type = 'button';
        square.className = `studio-square ${(x + y) % 2 === 0 ? 'studio-square-light' : 'studio-square-dark'}`;
        square.dataset.x = String(x);
        square.dataset.y = String(y);
        square.setAttribute('role', 'gridcell');
        square.setAttribute('aria-label', `relative file ${x}, rank ${y}`);
        const key = `${x},${y}`;
        if (x === piecePosition.x && y === piecePosition.y) {
          square.classList.add('studio-piece-square');
          renderPiecePreview(square, previewImage());
          square.setAttribute('aria-label', `${definition.name} at relative ${x}, ${y}`);
        } else if (blockers.has(key)) {
          square.textContent = blockers.get(key) === 'enemy' ? '●' : '○';
          square.classList.add(blockers.get(key) === 'enemy' ? 'studio-enemy-blocker' : 'studio-friendly-blocker');
        } else if (destinations.has(key)) {
          square.classList.add(destinations.get(key) === 'capture' ? 'studio-capture-target' : 'studio-move-target');
          square.textContent = destinations.get(key) === 'capture' ? '×' : '·';
        } else if (attacks.has(key)) {
          square.classList.add('studio-attack-target');
          square.textContent = '×';
        }
        square.addEventListener('click', () => onSquareClick(x, y));
        board.append(square);
      }
    }
    document.querySelector('#studio-preview-title').textContent = `${definition.name || 'Custom piece'} · ${testMode ? 'test board' : 'movement preview'}`;
    document.querySelector('#studio-mode-pill').textContent = testMode ? 'TEST' : 'EDIT';
    document.querySelector('#studio-board-help').textContent = testMode
      ? 'Click a highlighted square to move. Click another square to toggle a friendly/enemy blocker.'
      : 'Click surrounding squares to add or remove a movement vector. The center is the piece.';
    document.querySelector('#studio-undo').disabled = history.length === 0;
    document.querySelector('#studio-redo').disabled = future.length === 0;
    document.querySelector('#studio-test-toggle').textContent = testMode ? 'Edit pattern' : 'Test mode';
    const testToolButton = document.querySelector('#studio-test-tool');
    testToolButton.hidden = !testMode;
    testToolButton.textContent = testTool === 'move' ? 'Place blockers' : 'Move piece';
    renderLibrary();
  }

  function onSquareClick(x, y) {
    const dx = x - piecePosition.x;
    const dy = y - piecePosition.y;
    if (dx === 0 && dy === 0) return;
    const key = `${x},${y}`;
    if (testMode) {
      const available = moveDestinations().get(key);
      if (available && testTool === 'move') {
        saveState();
        piecePosition = { x, y };
        blockers.delete(key);
        status.textContent = available === 'capture' ? 'Capture simulated. The piece moved onto the enemy blocker.' : 'Move simulated on the test board.';
        render();
        return;
      }
      saveState();
      const current = blockers.get(key);
      if (!current) blockers.set(key, 'friendly');
      else if (current === 'friendly') blockers.set(key, 'enemy');
      else blockers.delete(key);
      status.textContent = 'Blocker updated. Test how the selected movement handles occupied squares.';
      render();
      return;
    }
    if (Math.abs(dx) > 8 || Math.abs(dy) > 8) return;
    saveState();
    const vectorKey = `${dx},${dy}`;
    const vectors = editVectors();
    const index = vectors.findIndex((vector) => `${vector.dx},${vector.dy}` === vectorKey);
    if (index >= 0) {
      vectors.splice(index, 1);
      status.textContent = `Removed movement vector (${dx}, ${dy}).`;
    } else {
      vectors.push({ dx, dy, mode: captureInput.value });
      status.textContent = `Added ${captureInput.options[captureInput.selectedIndex].text.toLowerCase()} vector (${dx}, ${dy}).`;
    }
    renderBoard();
  }

  function presetPieces() {
    return Array.isArray(window.OpenboardPresetPieces) ? window.OpenboardPresetPieces : [];
  }

  function presetThumbnail(piece) {
    if (piece.images && isCustomImageValue(piece.images.w)) return piece.images.w;
    return isCustomImageValue(piece.image) ? piece.image : '';
  }

  function matchesPreset(piece, query) {
    if (!query) return true;
    const haystack = `${piece.name} ${piece.description ?? ''} ${piece.movement ?? ''} ${piece.ability ?? ''}`.toLowerCase();
    return query.toLowerCase().split(/\s+/).filter(Boolean).every((term) => haystack.includes(term));
  }

  function projectileDirectionVectors(piece) {
    if (!piece) return [];
    const partsList = isCompound(piece)
      ? (Array.isArray(piece.parts) ? piece.parts : [])
      : [{ movementType: piece.movementType, vectors: Array.isArray(piece.vectors) ? piece.vectors : [] }];
    const vectors = [];
    for (const part of partsList) {
      for (const vector of part.vectors ?? []) {
        const mode = vector.mode ?? piece.captureMode ?? 'both';
        if (mode === 'move') continue;
        let dx = vector.dx;
        let dy = vector.dy;
        if (part.movementType === 'slide') {
          const divisor = greatestCommonDivisor(Math.abs(dx), Math.abs(dy)) || 1;
          dx /= divisor;
          dy /= divisor;
        }
        if (!vectors.some((entry) => entry.dx === dx && entry.dy === dy)) vectors.push({ dx, dy });
      }
    }
    return vectors.slice(0, 16);
  }

  function renderPresetLibrary() {
    const presets = presetPieces();
    presetCount.textContent = String(presets.length);
    presetList.replaceChildren();
    const query = presetSearch.value.trim();
    const matches = presets.filter((piece) => matchesPreset(piece, query));
    for (const piece of matches) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `studio-piece-entry studio-preset-entry${selectedPresetId === piece.id ? ' active' : ''}`;
      button.dataset.presetId = piece.id;
      const symbol = document.createElement('span');
      symbol.className = 'studio-library-symbol';
      if (presetThumbnail(piece)) {
        const thumbnail = document.createElement('img');
        thumbnail.className = 'studio-library-image';
        thumbnail.src = presetThumbnail(piece);
        thumbnail.alt = '';
        symbol.append(thumbnail);
      } else {
        symbol.textContent = piece.symbol || '✦';
      }
      const title = document.createElement('span');
      title.className = 'studio-library-copy';
      const name = document.createElement('strong');
      name.textContent = piece.name;
      const kind = document.createElement('small');
      kind.textContent = piece.movement ?? 'Built-in preset';
      title.append(name, kind);
      button.append(symbol, title);
      button.addEventListener('click', () => {
        selectedPresetId = piece.id;
        renderPresetLibrary();
      });
      presetList.append(button);
    }
    if (!matches.length) {
      const empty = document.createElement('p');
      empty.className = 'studio-library-empty';
      empty.textContent = 'No preset matches that search.';
      presetList.append(empty);
    }
    renderPresetDetails(presets.find((piece) => piece.id === selectedPresetId) ?? null);
  }

  function renderPresetDetails(piece) {
    presetDetails.replaceChildren();
    if (!piece) {
      presetDetails.hidden = true;
      return;
    }
    presetDetails.hidden = false;
    const title = document.createElement('h4');
    title.textContent = `${piece.name} preset`;
    const art = document.createElement('div');
    art.className = 'studio-preset-art';
    for (const [color, label] of [['w', 'White'], ['b', 'Black']]) {
      const frame = document.createElement('figure');
      const image = document.createElement('img');
      image.src = piece.images?.[color] ?? presetThumbnail(piece);
      image.alt = `${label} ${piece.name} preset`;
      const caption = document.createElement('figcaption');
      caption.textContent = label;
      frame.append(image, caption);
      art.append(frame);
    }
    const description = document.createElement('p');
    description.textContent = piece.description ?? '';
    const movement = document.createElement('p');
    movement.className = 'studio-preset-rule';
    movement.textContent = `Movement: ${piece.movement ?? 'Custom pattern'}.`;
    const ability = document.createElement('p');
    ability.className = 'studio-preset-rule';
    const projectile = normalizeStudioProjectile(piece.projectile);
    const infectionText = piece.infection
      ? (piece.infectionArea === 'plus'
        ? '. Infection: enemies next to it on a rank or file change sides when it captures'
        : piece.infectionArea === 'diagonal'
          ? '. Infection: enemies next to it on a diagonal change sides when it captures'
          : '. Infection: adjacent enemy pieces change sides when it captures')
      : '';
    ability.textContent = `Ability: ${piece.ability ?? 'Standard movement'}${infectionText}${projectile ? `. Projectile: ${projectile.type}, ${projectile.range === 0 ? 'unlimited range' : `up to ${projectile.range} squares`}` : ''}.`;
    const actions = document.createElement('div');
    actions.className = 'studio-preset-actions';
    const duplicate = document.createElement('button');
    duplicate.type = 'button';
    duplicate.className = 'secondary-button';
    duplicate.textContent = 'Duplicate';
    duplicate.addEventListener('click', () => duplicatePreset(piece));
    const use = document.createElement('button');
    use.type = 'button';
    use.className = 'primary-button';
    use.textContent = 'Use in game';
    use.addEventListener('click', () => {
      const bridge = window.OpenboardPieceStudioBridge;
      if (bridge && bridge.useInGame(piece)) {
        status.textContent = `${piece.name} was added to the game variant.`;
        dialog.close();
      } else {
        status.textContent = 'The game could not take that preset. Check the variant custom piece limit.';
      }
    });
    const board = document.createElement('button');
    board.type = 'button';
    board.className = 'secondary-button';
    board.textContent = 'Add to board';
    board.addEventListener('click', () => {
      const bridge = window.OpenboardPieceStudioBridge;
      if (bridge && bridge.addToBoard(piece)) {
        status.textContent = `${piece.name} can now be placed in the board setup.`;
        dialog.close();
      } else {
        status.textContent = 'The board setup could not take that preset.';
      }
    });
    actions.append(duplicate, use, board);
    presetDetails.append(title, art, description, movement, ability, actions);
  }

  function duplicatePreset(piece) {
    const copy = structuredClone(piece);
    delete copy.preset;
    delete copy.slug;
    copy.id = `piece-${crypto.randomUUID()}`;
    copy.name = `${piece.name} copy`.slice(0, 24);
    loadDefinition(copy);
    status.textContent = `${piece.name} copied into your editor. Save it to keep your own version.`;
  }

  function renderLibrary() {
    pieceList.replaceChildren();
    const addRow = (piece, isSaved, id) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `studio-piece-entry${selectedId === id ? ' active' : ''}`;
      const symbol = document.createElement('span');
      symbol.className = 'studio-library-symbol';
      if (isCustomImageValue(piece.image)) {
        const thumbnail = document.createElement('img');
        thumbnail.className = 'studio-library-image';
        thumbnail.src = piece.image;
        thumbnail.alt = '';
        symbol.append(thumbnail);
      } else {
        symbol.textContent = piece.symbol || '✦';
      }
      const title = document.createElement('span');
      title.className = 'studio-library-copy';
      const name = document.createElement('strong');
      name.textContent = piece.name;
      const kind = document.createElement('small');
      kind.textContent = isSaved ? 'Saved piece' : 'Standard template';
      title.append(name, kind);
      button.append(symbol, title);
      button.addEventListener('click', () => loadDefinition(piece, isSaved ? id : null));
      pieceList.append(button);
    };
    const heading = document.createElement('p');
    heading.className = 'studio-library-heading';
    heading.textContent = 'Standard templates';
    pieceList.append(heading);
    for (const piece of builtInPieces) addRow(piece, false, null);
    if (savedPieces.length) {
      const savedHeading = document.createElement('p');
      savedHeading.className = 'studio-library-heading';
      savedHeading.textContent = 'Your pieces';
      pieceList.append(savedHeading);
      for (const piece of savedPieces) addRow(piece, true, piece.id);
    }
    renderPresetLibrary();
  }

  function render() {
    syncControls();
    renderBoard();
    jsonInput.value = JSON.stringify(exportableDefinition(), null, 2);
  }

  function exportableDefinition() {
    const exported = cloneDefinition();
    delete exported.id;
    delete exported.preset;
    return exported;
  }

  function persistLibrary() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(savedPieces));
    } catch (error) {
      console.error('Could not save custom piece studio library:', error);
      status.textContent = 'Could not save the piece library. Check browser storage availability.';
    }
  }

  function readControls() {
    definition.name = nameInput.value.trim().slice(0, 24) || 'Custom piece';
    definition.symbol = [...symbolInput.value.trim()].slice(0, 4).join('') || '✦';
    definition.description = descriptionInput.value.trim().slice(0, 160);
    if (isCompound(definition)) {
      const part = activePart();
      if (part) {
        if (['step', 'slide', 'leap'].includes(partTypeInput.value)) part.movementType = partTypeInput.value;
        const partRange = Number(partRangeInput.value);
        if (Number.isInteger(partRange) && partRange >= 1 && partRange <= 8) part.range = partRange;
      }
    } else {
      definition.movementType = typeInput.value;
      definition.range = Number(rangeInput.value);
    }
    definition.captureMode = captureInput.value;
    definition.mirror = mirrorInput.checked;
    definition.jump = jumpInput.checked;
    definition.royal = royalInput.checked;
    definition.promotion = promotionInput.checked;
    if (projectileInput.checked) {
      definition.projectile = {
        enabled: true,
        type: projectileTypes.includes(projectileFields.type.value) ? projectileFields.type.value : 'bolt',
        range: Math.max(1, Math.min(8, Number(projectileFields.range.value) || 3)),
        directions: projectileDirectionModes.includes(projectileFields.directions.value)
          ? projectileFields.directions.value
          : 'move',
        vectors: projectileDirectionVectors(definition),
        blocked: projectileFields.blocked.checked,
        targets: projectileFields.targets.value,
      };
    } else {
      delete definition.projectile;
    }
    definition.infection = infectionInput.checked;
    if (!isCustomImageValue(definition.image)) delete definition.image;
  }

  function setImage(image) {
    readControls();
    if (image) definition.image = image;
    else delete definition.image;
    syncControls();
    renderBoard();
  }

  imageFileInput.addEventListener('change', async () => {
    const [file] = imageFileInput.files || [];
    if (!file) return;
    try {
      setImage(await imageFileToDataUrl(file));
      status.textContent = 'Custom image added. It is scaled to fit each board square.';
    } catch (error) {
      console.error('Could not use that piece image:', error);
      status.textContent = error.message;
    } finally {
      imageFileInput.value = '';
    }
  });
  imageUrlInput.addEventListener('change', () => {
    const value = imageUrlInput.value.trim();
    if (!value) {
      setImage('');
      return;
    }
    if (!/^https?:\/\/[^\s]+$/i.test(value)) {
      status.textContent = 'Image links must start with http:// or https://.';
      imageUrlInput.value = '';
      return;
    }
    setImage(value);
    status.textContent = 'Image link added. Save the piece to keep it.';
  });
  imageClearButton.addEventListener('click', () => {
    imageFileInput.value = '';
    imageUrlInput.value = '';
    setImage('');
    status.textContent = 'Custom image removed. The symbol is used again.';
  });
  function renderPiecePreview(square, image) {
    if (image) {
      const picture = document.createElement('img');
      picture.className = 'studio-piece-image';
      picture.src = image;
      picture.alt = '';
      square.append(picture);
      return;
    }
    square.textContent = definition.symbol || '✦';
  }

  document.querySelector('#studio-create').addEventListener('click', () => {
    loadDefinition({
      id: `piece-${crypto.randomUUID()}`,
      name: 'New piece',
      symbol: '✦',
      description: '',
      vectors: [{ dx: 0, dy: 1, mode: 'both' }],
      movementType: 'step',
      captureMode: 'both',
      range: 1,
      mirror: true,
      jump: false,
      royal: false,
      promotion: false,
    });
    status.textContent = 'Click squares around the piece to define its moves, then save.';
  });
  document.querySelector('#studio-save').addEventListener('click', () => {
    readControls();
    const existing = selectedId ? savedPieces.findIndex((piece) => piece.id === selectedId) : -1;
    definition.id = existing >= 0 ? selectedId : `piece-${crypto.randomUUID()}`;
    if (existing >= 0) savedPieces[existing] = cloneDefinition();
    else savedPieces.push(cloneDefinition());
    selectedId = definition.id;
    persistLibrary();
    status.textContent = `${definition.name} saved on this device.`;
    render();
  });
  document.querySelector('#studio-duplicate').addEventListener('click', () => {
    readControls();
    definition.id = `piece-${crypto.randomUUID()}`;
    definition.name = `${definition.name} copy`.slice(0, 24);
    selectedId = null;
    nameInput.value = definition.name;
    status.textContent = 'Duplicate created. Save it to add it to your library.';
    renderBoard();
  });
  document.querySelector('#studio-delete').addEventListener('click', () => {
    if (!selectedId) {
      status.textContent = 'Select one of your saved pieces before deleting.';
      return;
    }
    savedPieces = savedPieces.filter((piece) => piece.id !== selectedId);
    persistLibrary();
    selectedId = null;
    status.textContent = 'Saved piece deleted.';
    render();
  });
  document.querySelector('#studio-export').addEventListener('click', () => {
    readControls();
    jsonInput.value = JSON.stringify(exportableDefinition(), null, 2);
    const file = new Blob([jsonInput.value], { type: 'application/json' });
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${definition.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'custom-piece'}.json`;
    link.click();
    URL.revokeObjectURL(url);
    status.textContent = 'Piece definition exported as JSON.';
  });
  document.querySelector('#studio-import').addEventListener('change', async (event) => {
    const [file] = event.target.files;
    if (!file) return;
    try {
      const imported = JSON.parse(await file.text());
      const candidates = Array.isArray(imported) ? imported : [imported];
      if (!candidates.length || !candidates.every(isValidDefinition)) throw new Error('The JSON does not contain a valid piece definition.');
      for (const candidate of candidates) {
        candidate.id = `piece-${crypto.randomUUID()}`;
        savedPieces.push(withoutLegacyRules(candidate));
      }
      persistLibrary();
      loadDefinition(candidates[0], candidates[0].id);
      status.textContent = `Imported ${candidates.length} piece definition${candidates.length === 1 ? '' : 's'}.`;
    } catch (error) {
      console.error('Could not import custom piece definitions:', error);
      status.textContent = `Import failed: ${error.message}`;
    } finally {
      event.target.value = '';
    }
  });
  document.querySelector('#studio-test-toggle').addEventListener('click', () => {
    readControls();
    saveState();
    testMode = !testMode;
    testTool = 'move';
    resetTestPosition();
    status.textContent = testMode
      ? 'Test mode: click a highlighted move or an empty square to place a blocker.'
      : 'Edit mode: click relative squares to change the pattern.';
    render();
  });
  document.querySelector('#studio-reset-test').addEventListener('click', () => {
    saveState();
    resetTestPosition();
    status.textContent = 'Test board reset. Your saved movement pattern was kept.';
    render();
  });
  document.querySelector('#studio-undo').addEventListener('click', () => {
    if (!history.length) return;
    future.push({
      vectors: cloneDefinition().vectors,
      piecePosition: { ...piecePosition },
      blockers: [...blockers],
      testMode,
    });
    restoreState(history.pop());
  });
  document.querySelector('#studio-redo').addEventListener('click', () => {
    if (!future.length) return;
    history.push({
      vectors: cloneDefinition().vectors,
      piecePosition: { ...piecePosition },
      blockers: [...blockers],
      testMode,
    });
    restoreState(future.pop());
  });
  document.querySelectorAll('[data-studio-rotate]').forEach((button) => {
    button.addEventListener('click', () => {
      const turns = Number(button.dataset.studioRotate);
      saveState();
      const sourceVectors = editVectors();
      const rotated = sourceVectors.map((vector) => {
        let { dx, dy } = vector;
        for (let turn = 0; turn < turns; turn += 1) [dx, dy] = [dy, -dx];
        return { ...vector, dx, dy };
      });
      const unique = [...new Map(rotated.map((vector) => [`${vector.dx},${vector.dy}`, vector])).values()];
      sourceVectors.splice(0, sourceVectors.length, ...unique);
      status.textContent = `Movement pattern rotated ${turns * 90} degrees.`;
      renderBoard();
    });
  });
  document.querySelector('#studio-test-tool').addEventListener('click', () => {
    testTool = testTool === 'move' ? 'blocker' : 'move';
    status.textContent = testTool === 'move'
      ? 'Move tool: click a highlighted destination to move the piece.'
      : 'Blocker tool: click any square to cycle empty, friendly blocker, enemy blocker.';
    renderBoard();
  });
  sideInput.addEventListener('change', () => {
    previewSide = sideInput.value;
    renderBoard();
  });
  [nameInput, symbolInput, descriptionInput, captureInput, rangeInput, mirrorInput, jumpInput, royalInput, promotionInput, projectileInput, infectionInput]
    .forEach((input) => input.addEventListener(input.type === 'text' || input.tagName === 'TEXTAREA' ? 'input' : 'change', () => {
      readControls();
      rangeOutput.value = String(isCompound(definition) ? (activePart()?.range ?? 1) : definition.range);
      renderBoard();
    }));
  typeInput.addEventListener('change', () => {
    if (typeInput.value === 'compound') {
      definition.parts = [{
        movementType: ['step', 'slide', 'leap'].includes(definition.movementType) ? definition.movementType : 'step',
        range: Number(definition.range) || 1,
        jump: definition.jump === true,
        vectors: structuredClone(definition.vectors),
      }];
      definition.movementType = 'compound';
      definition.range = 1;
      compoundPartIndex = 0;
      status.textContent = 'Compound movement: the piece combines the moves of every part.';
    } else if (isCompound(definition)) {
      const first = definition.parts[0] ?? { movementType: 'step', range: 1, vectors: [] };
      definition.vectors = structuredClone(first.vectors ?? []);
      definition.movementType = typeInput.value;
      definition.range = first.range ?? 1;
      delete definition.parts;
      compoundPartIndex = 0;
      status.textContent = 'Compound movement removed. The first part became the movement pattern.';
    }
    syncControls();
    renderBoard();
  });
  partSelect.addEventListener('change', () => {
    readControls();
    compoundPartIndex = Number(partSelect.value) || 0;
    syncControls();
    renderBoard();
  });
  [partTypeInput, partRangeInput].forEach((input) => input.addEventListener('change', () => {
    readControls();
    syncControls();
    renderBoard();
  }));
  partAddButton.addEventListener('click', () => {
    readControls();
    if (!isCompound(definition) || definition.parts.length >= 4) return;
    definition.parts.push({ movementType: 'step', range: 1, jump: false, vectors: [] });
    compoundPartIndex = definition.parts.length - 1;
    status.textContent = `Part ${definition.parts.length} added. Click squares to give it moves.`;
    syncControls();
    renderBoard();
  });
  partRemoveButton.addEventListener('click', () => {
    readControls();
    if (!isCompound(definition) || definition.parts.length <= 1) return;
    definition.parts.splice(compoundPartIndex, 1);
    compoundPartIndex = Math.max(0, compoundPartIndex - 1);
    status.textContent = 'Compound part removed.';
    syncControls();
    renderBoard();
  });
  Object.values(projectileFields).forEach((input) => input.addEventListener('change', () => {
    readControls();
    syncControls();
    renderBoard();
  }));
  projectileInput.addEventListener('change', () => {
    readControls();
    syncControls();
    renderBoard();
  });
  presetSearch.addEventListener('input', () => renderPresetLibrary());

  document.querySelector('#piece-studio-open').addEventListener('click', () => {
    render();
    dialog.showModal();
  });
  document.querySelector('#piece-studio-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    testMode = false;
    resetTestPosition();
    renderBoard();
  });

  syncControls();
  render();
})();
