/* Original vector chess-piece art renderer for the expanded collections.
 * Runs in a browser (headless Chrome) and paints each piece on a canvas.
 * Every drawing uses the same 100 x 100 design space and 128 x 128 output. */
(function (root) {
  'use strict';

  const TAU = Math.PI * 2;
  const VIEW_SCALE = 1.12;
  const VIEW_X = 8;
  const VIEW_Y = 6;

  // ---------- small helpers ----------
  function rgb(hex) {
    let value = String(hex || '#808080').replace('#', '');
    if (value.length === 3) value = value.split('').map((c) => c + c).join('');
    return [parseInt(value.slice(0, 2), 16), parseInt(value.slice(2, 4), 16), parseInt(value.slice(4, 6), 16)];
  }
  function toHex(parts) {
    return '#' + parts.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  }
  function mix(a, b, t) {
    const A = rgb(a);
    const B = rgb(b);
    return toHex([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]);
  }
  const lighten = (color, t) => mix(color, '#ffffff', t);
  const darken = (color, t) => mix(color, '#000000', t);
  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i += 1) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function rng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  // ---------- path shapes ----------
  function sh(role, d, opts) {
    const options = opts || {};
    const path = typeof d === 'string' ? new Path2D(d) : new Path2D(d);
    return {
      role,
      path,
      fill: options.fill !== false,
      stroke: options.stroke !== false,
      lw: options.lw == null ? 1 : options.lw,
      opacity: options.opacity == null ? 1 : options.opacity,
      tex: options.tex === true,
    };
  }
  function dt(role, d, opts) {
    return sh(role, d, Object.assign({ fill: true, stroke: false }, opts || {}));
  }
  function st(role, d, lw, opts) {
    return sh(role, d, Object.assign({ fill: false, stroke: true, lw: lw == null ? 1 : lw }, opts || {}));
  }
  function circlePath(cx, cy, r) {
    const p = new Path2D();
    p.arc(cx, cy, r, 0, TAU);
    p.closePath();
    return p;
  }
  function ellipsePath(cx, cy, rx, ry, rot) {
    const p = new Path2D();
    p.ellipse(cx, cy, rx, ry, rot || 0, 0, TAU);
    p.closePath();
    return p;
  }
  function rectPath(x, y, w, h) {
    const p = new Path2D();
    p.rect(x, y, w, h);
    return p;
  }
  function polyPath(points) {
    const p = new Path2D();
    points.forEach(([x, y], index) => {
      if (index === 0) p.moveTo(x, y);
      else p.lineTo(x, y);
    });
    p.closePath();
    return p;
  }
  function starPath(cx, cy, outer, inner, points, rot) {
    const coords = [];
    const start = rot == null ? -Math.PI / 2 : rot;
    for (let i = 0; i < points * 2; i += 1) {
      const radius = i % 2 === 0 ? outer : inner;
      const angle = start + (i * Math.PI) / points;
      coords.push([cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius]);
    }
    return polyPath(coords);
  }
  function c(role, cx, cy, r, opts) {
    return sh(role, circlePath(cx, cy, r), opts);
  }
  function el(role, cx, cy, rx, ry, rot, opts) {
    return sh(role, ellipsePath(cx, cy, rx, ry, rot), opts);
  }
  function moveShapes(shapes, dx, dy, scale) {
    const s = scale == null ? 1 : scale;
    const matrix = new DOMMatrix().translate(dx, dy).scale(s, s);
    return shapes.map((shape) => {
      const p = new Path2D();
      p.addPath(shape.path, matrix);
      return Object.assign({}, shape, { path: p });
    });
  }
  function gearPath(cx, cy, outer, inner, teeth) {
    const points = [];
    const n = teeth || 8;
    for (let i = 0; i < n * 4; i += 1) {
      const angle = (i / (n * 4)) * TAU;
      const ratio = i % 4 < 2 ? outer : inner;
      points.push([cx + Math.cos(angle) * ratio, cy + Math.sin(angle) * ratio]);
    }
    return polyPath(points);
  }

  // ---------- shared pedestal shapes ----------
  function pedestal(style, w) {
    const hw = (w || 46) / 2;
    const cx = 50;
    const top = 84;
    const bottom = 96;
    const out = [];
    switch (style.base) {
      case 'round':
        out.push(el('body2', cx, top + 7, hw + 1, 5.5));
        out.push(el('base', cx, top + 2, hw - 2, 3.5));
        break;
      case 'square':
        out.push(sh('base', rectPath(cx - hw + 4, top, hw * 2 - 8, 5)));
        out.push(sh('body2', rectPath(cx - hw, top + 5, hw * 2, 7)));
        break;
      case 'cloud':
        out.push(sh('body2', `M${cx - hw} ${bottom - 4} C${cx - hw + 2} ${top + 2} ${cx - hw / 2} ${top - 2} ${cx} ${top + 3} C${cx + hw / 2} ${top - 2} ${cx + hw - 2} ${top + 2} ${cx + hw} ${bottom - 4} C${cx + hw - 6} ${bottom + 1} ${cx - hw + 6} ${bottom + 1} ${cx - hw} ${bottom - 4} Z`));
        break;
      case 'crystal':
        out.push(sh('base', `M${cx - hw + 8} ${top} L${cx + hw - 8} ${top} L${cx + hw} ${top + 5} L${cx + hw - 6} ${bottom} L${cx - hw + 6} ${bottom} L${cx - hw} ${top + 5} Z`));
        break;
      case 'planks':
        out.push(sh('base', rectPath(cx - hw + 4, top, hw * 2 - 8, 5)));
        out.push(sh('body2', rectPath(cx - hw, top + 5, hw * 2, 7)));
        break;
      case 'rune':
        out.push(sh('base', `M${cx - hw + 5} ${top} H${cx + hw - 5} L${cx + hw - 1} ${top + 5} L${cx + hw - 4} ${bottom} H${cx - hw + 4} L${cx - hw - 1} ${top + 5} Z`));
        break;
      case 'steps':
        out.push(sh('base', rectPath(cx - hw + 8, top, hw * 2 - 16, 4)));
        out.push(sh('body2', rectPath(cx - hw + 2, top + 4, hw * 2 - 4, 4)));
        out.push(sh('base', rectPath(cx - hw, top + 8, hw * 2, 4)));
        break;
      case 'column':
        out.push(sh('base', `M${cx - hw + 6} ${top} H${cx + hw - 6} L${cx + hw} ${top + 3} H${cx - hw} Z`));
        out.push(sh('body2', rectPath(cx - hw + 3, top + 3, hw * 2 - 6, 9)));
        break;
      case 'wave':
        out.push(sh('body2', `M${cx - hw} ${bottom - 5} C${cx - hw - 2} ${top + 2} ${cx - 10} ${top - 2} ${cx} ${top + 3} C${cx + 10} ${top - 2} ${cx + hw + 2} ${top + 2} ${cx + hw} ${bottom - 5} C${cx + 16} ${bottom} ${cx - 16} ${bottom} ${cx - hw} ${bottom - 5} Z`));
        break;
      case 'lotus':
        out.push(sh('base', `M${cx} ${top} C${cx - 8} ${top + 4} ${cx - hw} ${top + 8} ${cx - hw} ${bottom - 3} H${cx + hw} C${cx + hw} ${top + 8} ${cx + 8} ${top + 4} ${cx} ${top} Z`));
        out.push(dt('accent', `M${cx - hw + 8} ${bottom - 2} C${cx - 6} ${top + 6} ${cx - 3} ${top + 4} ${cx} ${top + 2} C${cx + 3} ${top + 4} ${cx + 6} ${top + 6} ${cx + hw - 8} ${bottom - 2} Z`, { opacity: 0.9 }));
        break;
      case 'cog': {
        const cy = top + 4;
        const outer = Math.min(hw - 1, 11);
        out.push(sh('base', gearPath(cx, cy, outer, Math.max(3, outer - 4), 8)));
        out.push(dt('body2', circlePath(cx, cy, Math.max(2.2, outer - 6))));
        break;
      }
      default: {
        const y1 = top + 4;
        out.push(sh('base', `M${cx - hw + 5} ${top} H${cx + hw - 5} L${cx + hw} ${y1} H${cx - hw} Z`));
        out.push(sh('body2', `M${cx - hw - 1} ${y1} H${cx + hw + 1} L${cx + hw + 4} ${bottom} H${cx - hw - 4} Z`));
        break;
      }
    }
    return out;
  }

  // ---------- horse helper for knight, unicorn, and pegasus ----------
  function horseShapes() {
    return [
      sh('body', 'M32 86 C34 74 40 66 46 60 C38 60 30 56 26 50 L17 46 L26 41 L27 31 L34 33 L36 19 L44 23 L48 10 L55 19 C68 22 79 35 78 52 C77 66 69 73 68 86 Z'),
      dt('detail', circlePath(35, 34, 2)),
      dt('detail', circlePath(23, 45, 1.4)),
      sh('accent', 'M62 26 C68 34 70 42 69 52 C68 60 64 66 62 72 C65 62 65 52 63 44 C62 38 60 32 58 28 Z'),
      dt('light', 'M52 22 C58 26 63 32 65 40 C60 34 56 30 51 27 Z', { opacity: 0.55 }),
      st('detail', 'M67 45 L72 47 M65 55 L70 57', 0.9),
    ];
  }

  // ---------- 48 piece glyphs ----------
  const glyphs = {
    king() {
      return [
        sh('accent', 'M46 6 H54 V15 H63 V23 H54 V33 H46 V23 H37 V15 H46 Z'),
        sh('body', 'M36 60 C26 48 27 31 38 28 C42 36 44 48 45 60 Z'),
        sh('body', 'M64 60 C74 48 73 31 62 28 C58 36 56 48 55 60 Z'),
        sh('body', 'M44 60 C42 44 44 28 50 20 C56 28 58 44 56 60 Z'),
        sh('body2', 'M35 58 H65 L68 69 H32 Z'),
        c('accent', 42, 63.5, 1.7), c('accent', 50, 63.5, 1.7), c('accent', 58, 63.5, 1.7),
        sh('body', 'M39 69 H61 L64 86 H36 Z'),
      ];
    },
    queen() {
      return [
        sh('body', 'M33 59 L28 35 L37 46 L40 24 L46 45 L50 16 L54 45 L60 24 L63 46 L72 35 L67 59 Z'),
        c('accent', 28, 33, 3), c('accent', 40, 22, 3), c('accent', 50, 14, 3), c('accent', 60, 22, 3), c('accent', 72, 33, 3),
        sh('body2', 'M34 57 H66 L68 68 H32 Z'),
        c('accent', 41, 62.5, 1.5), c('accent', 50, 62.5, 1.5), c('accent', 59, 62.5, 1.5),
        sh('body', 'M39 68 H61 L64 86 H36 Z'),
      ];
    },
    rook() {
      return [
        sh('body', 'M33 86 L36 38 H64 L67 86 Z'),
        sh('body', 'M28 38 V18 H37 V26 H43.5 V18 H56.5 V26 H63 V18 H72 V38 Z'),
        dt('accent', 'M34 46 H66 V50 H34 Z'),
        dt('detail', 'M44 86 V72 Q50 64 56 72 V86 Z'),
        st('detail', 'M40 57 H60 M38 66 H62', 0.9),
      ];
    },
    bishop() {
      return [
        c('accent', 50, 8, 4),
        sh('body', 'M50 12 C62 22 68 36 64 50 C62 56 56 60 50 60 C44 60 38 56 36 50 C32 36 38 22 50 12 Z'),
        st('detail', 'M53 27 L46 49', 1.7),
        sh('body2', 'M36 58 H64 L66 68 H34 Z'),
        c('accent', 50, 63, 1.6),
        sh('body', 'M39 68 H61 L64 86 H36 Z'),
      ];
    },
    knight() { return horseShapes(); },
    pawn() {
      return [
        c('body', 50, 31, 14),
        sh('body2', 'M37 45 H63 L65 53 H35 Z'),
        c('accent', 50, 49, 1.6),
        sh('body', 'M40 53 H60 C62 65 66 76 67 86 H33 C34 76 38 65 40 53 Z'),
      ];
    },
    archbishop() {
      return [
        st('accent', 'M27 86 V22 C27 9 39 9 39 19 C39 25 32 27 30 21', 3.2),
        c('accent', 56, 13, 3.2),
        sh('body', 'M56 16 C66 26 69 40 65 52 C63 58 59 61 56 61 C53 61 49 58 47 52 C43 40 46 26 56 16 Z'),
        st('detail', 'M59 29 L52 49', 1.6),
        sh('body2', 'M43 60 H69 L70 68 H42 Z'),
        sh('body', 'M46 68 H66 L68 86 H44 Z'),
      ];
    },
    chancellor() {
      return [
        sh('body', 'M35 86 L37 44 H63 L65 86 Z'),
        dt('accent', 'M37 50 H63 V53 H37 Z'),
        dt('detail', 'M46 86 V72 Q50 66 54 72 V86 Z'),
        sh('accent', 'M33 44 L29 24 L40 34 L42 14 L50 28 L58 14 L60 34 L71 24 L67 44 Z'),
        c('accent', 29, 22, 2.4), c('accent', 42, 12, 2.4), c('accent', 58, 12, 2.4), c('accent', 71, 22, 2.4),
      ];
    },
    paladin() {
      return [
        sh('body2', 'M58 42 H83 V64 C83 74 73 82 70 85 C67 82 57 74 57 64 Z'),
        sh('accent', 'M67 49 H73 V59 H81 V65 H73 V76 H67 V65 H59 V59 H67 Z'),
        c('accent', 45, 14, 3.5),
        sh('body', 'M25 86 V45 C25 27 33 16 45 16 C57 16 63 27 63 45 V86 Z'),
        dt('detail', 'M31 43 H57 V49 H31 Z'),
        dt('accent', 'M31 58 H57 V61 H31 Z'),
        sh('accent', 'M44 16 C42 8 48 4 56 7 C51 9 49 13 49 19 Z'),
      ];
    },
    star() {
      return [
        sh('body', starPath(50, 48, 35, 15, 8)),
        c('accent', 50, 48, 7.5),
        c('detail', 50, 48, 2.6),
        st('accent', 'M50 18 V8 M50 78 V88', 1.4),
      ];
    },
    dragon() {
      return [
        sh('body2', 'M56 46 C64 30 78 18 90 16 C86 26 88 34 84 42 C88 42 90 40 92 40 C86 52 76 60 64 60 C62 54 60 50 56 46 Z'),
        st('detail', 'M64 52 C72 44 80 36 86 24', 1.0),
        sh('body', 'M38 86 C38 76 42 68 48 62 C54 57 58 52 56 46 C54 40 48 36 42 36 L34 38 L38 30 L32 26 L43 22 C46 16 54 14 60 18 C57 22 57 26 58 30 C52 36 58 42 62 46 C60 54 56 60 50 66 C46 70 44 76 44 86 Z'),
        sh('body', 'M46 30 C40 22 32 20 24 22 L14 25 L22 30 L14 35 L27 36 L33 41 L42 40 Z'),
        sh('accent', 'M40 22 L44 10 L48 22 Z'),
        sh('accent', 'M47 24 L55 14 L54 26 Z'),
        dt('detail', circlePath(31, 30, 1.7)),
        sh('body', 'M50 82 C60 80 68 84 76 80 L82 72 L84 82 L76 86 C66 88 58 86 52 86 Z'),
        dt('accent', 'M78 74 L84 68 L86 80 Z'),
      ];
    },
    pegasus() {
      return [
        sh('body2', 'M54 60 C60 38 74 18 91 8 C88 20 88 30 84 38 C88 36 90 34 93 32 C88 48 78 62 62 68 Z'),
        st('detail', 'M62 62 C70 48 78 34 88 18', 1.0),
        ...moveShapes(horseShapes(), 2, 10, 0.86),
        st('accent', 'M38 28 C44 22 52 20 58 22', 1.1),
      ];
    },
    camel() {
      return [
        sh('body', 'M30 84 L30 68 C30 60 36 56 43 56 C47 44 58 38 68 46 C77 52 81 62 81 72 L81 84 L75 84 L73 72 L64 72 L62 84 L56 84 L58 70 L46 70 L44 84 Z'),
        sh('body2', 'M34 66 C29 54 29 44 25 36 C23 30 25 25 31 25 C37 25 39 30 38 37 L40 46 C41 52 38 58 38 64 Z'),
        sh('body', 'M18 32 C22 26 30 24 36 27 L36 36 L26 39 L18 36 Z'),
        dt('detail', circlePath(29, 31, 1.5)),
        dt('detail', circlePath(20, 34, 1.1)),
        sh('accent', 'M46 54 C50 40 63 36 69 45 C62 44 54 48 50 56 Z'),
      ];
    },
    elephant() {
      return [
        sh('body2', 'M30 54 C12 38 11 20 25 22 C35 24 41 34 43 44 Z'),
        sh('body2', 'M70 54 C88 38 89 20 75 22 C65 24 59 34 57 44 Z'),
        sh('body', 'M30 40 C30 24 42 15 50 15 C58 15 70 24 70 40 V56 C70 68 60 76 50 78 C40 76 30 68 30 56 Z'),
        sh('body2', 'M44 64 C44 74 40 80 44 86 H52 C56 80 57 72 56 64 Z'),
        sh('accent', 'M38 68 L31 80 L36 82 L42 70 Z'),
        sh('accent', 'M62 68 L69 80 L64 82 L58 70 Z'),
        dt('detail', circlePath(40, 44, 2)),
        dt('detail', circlePath(60, 44, 2)),
        st('detail', 'M40 70 Q42 74 46 72 M60 70 Q58 74 54 72', 1.0),
      ];
    },
    unicorn() {
      return [
        sh('accent', 'M43 25 L32 2 L50 22 Z'),
        st('detail', 'M38 14 L46 16 M36 20 L43 22', 0.9),
        ...horseShapes(),
      ];
    },
    griffin() {
      return [
        sh('body2', 'M46 56 C50 32 64 12 88 8 C84 18 86 26 82 34 C86 32 90 30 93 28 C88 46 74 60 56 64 Z'),
        st('detail', 'M60 56 C68 42 76 28 86 14', 1.0),
        st('accent', 'M84 70 C92 62 94 50 88 44', 2.2),
        sh('body2', 'M62 64 C74 62 84 68 84 78 L86 86 H76 L74 76 L64 78 Z'),
        sh('body', 'M38 40 C50 42 62 50 66 64 L72 86 H34 C34 72 30 60 34 48 Z'),
        sh('body', 'M48 30 C42 20 32 16 22 18 L8 24 L20 30 L12 36 L26 36 C32 42 42 42 50 36 Z'),
        sh('accent', 'M8 24 L21 27 L15 33 Z'),
        dt('detail', circlePath(28, 27, 1.7)),
      ];
    },
    lion() {
      return [
        sh('body2', starPath(50, 48, 37, 25, 12)),
        c('accent', 36, 25, 5), c('accent', 64, 25, 5),
        c('body', 50, 49, 22),
        sh('light', 'M38 56 C44 50 56 50 62 56 C62 66 56 72 50 73 C44 72 38 66 38 56 Z'),
        dt('detail', 'M45 56 L55 56 L50 62 Z'),
        dt('detail', circlePath(41, 45, 2.2)),
        dt('detail', circlePath(59, 45, 2.2)),
        st('detail', 'M50 62 V66 M50 66 Q46 69 44 67 M50 66 Q54 69 56 67', 1.0),
      ];
    },
    hound() {
      return [
        sh('body2', 'M46 24 C62 20 74 32 70 52 C64 58 54 52 50 42 Z'),
        sh('body', 'M48 22 C40 18 32 20 24 26 L12 34 L22 40 L20 50 C28 56 42 56 51 50 L57 40 C59 32 55 26 48 22 Z'),
        sh('body', 'M45 52 L63 56 C61 68 65 78 70 86 H38 C44 74 46 64 45 52 Z'),
        sh('accent', 'M43 62 L64 66 L62 72 L41 68 Z'),
        dt('detail', circlePath(33, 31, 2)),
        dt('detail', circlePath(14, 34, 2.2)),
      ];
    },
    ram() {
      return [
        st('accent', 'M50 24 C67 16 82 29 79 46 C76 60 59 65 49 55 C41 47 43 35 53 33 C61 31 67 39 63 47 C61 51 55 51 53 47', 4.2, { lw: 1.6 }),
        sh('body', 'M42 48 L64 52 C64 64 68 76 72 86 H36 C42 76 46 64 42 48 Z'),
        sh('body', 'M46 20 C38 18 31 22 27 29 L16 41 L25 47 C30 52 38 54 45 51 L52 42 L54 30 Z'),
        dt('detail', circlePath(33, 34, 2)),
        dt('detail', circlePath(21, 41, 1.2)),
        sh('accent', 'M45 50 C50 44 56 44 60 48 L58 54 C54 50 48 52 44 56 Z'),
      ];
    },
    centaur() {
      return [
        st('accent', 'M22 28 C8 42 8 60 22 74', 2.4),
        st('detail', 'M22 28 L22 74', 0.8),
        st('detail', 'M12 51 H44', 1.2),
        sh('accent', 'M44 46 L52 51 L44 56 Z'),
        st('accent', 'M82 62 C90 58 92 50 88 44', 2.2),
        sh('body', 'M36 64 C44 56 62 54 76 58 C84 60 86 68 84 78 L82 86 H76 L75 72 L64 72 L62 86 H56 L58 70 L48 72 L46 86 H40 L42 68 Z'),
        sh('body2', 'M36 62 C32 52 32 42 36 34 H49 C53 42 51 56 49 62 Z'),
        c('body2', 42, 26, 8),
        sh('accent', 'M35 26 C36 17 46 15 51 22 C46 20 40 22 37 28 Z'),
        dt('detail', circlePath(40, 27, 1.4)),
      ];
    },
    catapult() {
      return [
        c('body2', 50, 74, 11), c('accent', 50, 74, 3.5),
        st('detail', 'M50 63 V85 M39 74 H61', 0.9),
        sh('body', 'M32 86 L45 52 H55 L68 86 Z'),
        dt('detail', 'M50 64 L44 80 H56 Z'),
        st('accent', 'M47 66 L72 22 L84 32', 3.0),
        sh('accent', 'M74 32 H90 L86 46 H78 Z'),
        c('body', 82, 27, 6),
      ];
    },
    cannon() {
      return [
        sh('body2', 'M22 62 L74 48 L78 60 L62 66 L60 86 H50 L48 70 L28 74 Z'),
        c('accent', 42, 76, 11), c('detail', 42, 76, 3.5),
        sh('body', 'M20 48 L76 32 L80 46 L28 62 Z'),
        sh('accent', 'M74 30 L82 28 L86 46 L78 48 Z'),
        dt('detail', circlePath(72, 38, 4.2)),
      ];
    },
    automaton() {
      return [
        st('accent', 'M50 22 V12', 2.2), c('accent', 50, 9, 3.5),
        sh('body2', 'M23 56 H29 V75 H23 Z'), sh('body2', 'M71 56 H77 V75 H71 Z'),
        sh('body', 'M30 22 H70 V50 H30 Z'),
        c('accent', 40, 33, 4.2), c('accent', 60, 33, 4.2),
        dt('detail', circlePath(40, 33, 1.6)), dt('detail', circlePath(60, 33, 1.6)),
        dt('detail', 'M42 43 H58 V46 H42 Z'),
        sh('body2', 'M34 52 H66 L72 86 H28 Z'),
        c('accent', 50, 64, 6.5), c('detail', 50, 64, 2.2),
        dt('accent', 'M40 76 H60 V79 H40 Z'),
      ];
    },
    clocktower() {
      return [
        c('accent', 50, 8, 2.5),
        sh('accent', 'M32 32 L50 8 L68 32 Z'),
        sh('body', 'M34 32 H66 L68 86 H32 Z'),
        c('accent', 50, 46, 10), c('light', 50, 46, 7.6),
        st('detail', 'M50 46 V40 M50 46 L55 49', 1.5),
        dt('detail', circlePath(50, 46, 1.4)),
        dt('detail', 'M45 86 V74 Q50 68 55 74 V86 Z'),
        dt('accent', 'M34 34 H66 V37 H34 Z'),
      ];
    },
    bastion() {
      return [
        sh('body', 'M22 86 V36 H30 V24 H38 V36 H45 V24 H55 V36 H62 V24 H70 V36 H78 V86 Z'),
        st('detail', 'M30 50 H44 M56 50 H72 M30 66 H48 M56 66 H70', 1.0),
        sh('accent', 'M40 52 H60 V68 C60 76 52 82 50 84 C48 82 40 76 40 68 Z'),
        dt('detail', 'M47 57 H53 V64 H58 V70 H53 V77 H47 V70 H42 V64 H47 Z'),
      ];
    },
    ship() {
      return [
        sh('body2', 'M16 70 H84 L73 86 H27 Z'),
        st('accent', 'M50 72 V14', 2.4),
        sh('body2', 'M45 30 C36 37 30 48 30 60 H45 Z'),
        sh('body', 'M55 22 C68 29 76 43 74 61 H55 Z'),
        sh('accent', 'M50 14 L63 18 L50 23 Z'),
        dt('detail', 'M38 64 H76 V67 H38 Z'),
      ];
    },
    anvil() {
      return [
        st('accent', 'M66 18 L84 52', 3.2),
        sh('accent', 'M57 10 L74 6 L80 19 L63 23 Z'),
        sh('body', 'M15 42 L30 34 H75 C75 42 69 46 58 48 L52 60 H67 L71 73 H29 L33 60 H44 L40 48 C32 48 24 46 15 42 Z'),
        dt('detail', 'M33 64 H67 V67 H33 Z'),
      ];
    },
    chariot() {
      return [
        st('accent', 'M52 48 V12', 2.6),
        sh('accent', 'M52 14 L73 20 L52 27 Z'),
        st('detail', 'M73 60 L90 72', 2.2),
        c('accent', 38, 72, 13), c('detail', 38, 72, 4),
        st('detail', 'M38 59 V85 M25 72 H51 M29 63 L47 81 M47 63 L29 81', 0.9),
        sh('body2', 'M58 48 L71 38 L76 45 L66 57 Z'),
        sh('body', 'M35 48 H68 L75 62 H33 Z'),
      ];
    },
    clocktower_alt() {
      return [
        st('accent', circlePath(50, 13, 5), 2.4),
        sh('accent', 'M45 22 H55 V16 H45 Z'),
        c('accent', 78, 30, 6), c('detail', 78, 30, 2),
        c('accent', 50, 56, 26), c('light', 50, 56, 20),
        st('detail', 'M50 38 V42 M50 70 V74 M32 56 H36 M64 56 H68', 1.3),
        st('detail', 'M50 56 V43 M50 56 L61 60', 1.8),
        c('detail', 50, 56, 2.2),
      ];
    },
    ballista() {
      return [
        st('accent', 'M12 34 C24 52 76 52 88 34', 3.2),
        st('detail', 'M12 34 L50 52 L88 34', 0.9),
        st('body2', 'M44 80 L28 86 M56 80 L72 86', 2.6),
        sh('body', 'M42 50 H58 L56 86 H44 Z'),
        st('accent', 'M50 66 V14', 2.0),
        sh('body', 'M43 20 L50 6 L57 20 Z'),
        dt('detail', 'M50 60 L45 52 L55 52 Z'),
      ];
    },
    spearpawn() {
      return [
        st('accent', 'M28 86 V16', 2.4),
        sh('accent', 'M21 20 L28 5 L35 20 Z'),
        sh('accent', 'M28 24 L39 28 L28 32 Z'),
        c('body', 56, 29, 11),
        sh('body2', 'M44 41 H68 L70 49 H42 Z'),
        sh('body', 'M46 49 H66 C68 62 71 76 72 86 H40 C41 76 44 62 46 49 Z'),
      ];
    },
    witch() {
      return [
        st('accent', 'M76 86 V20', 2.4),
        sh('accent', starPath(76, 13, 7, 3, 5)),
        sh('body', 'M16 48 C28 44 40 36 46 10 C53 27 62 36 78 40 L76 47 C60 53 34 55 16 48 Z'),
        sh('accent', 'M29 43 C44 42 62 40 77 40 L76 46 C60 49 42 51 26 49 Z'),
        c('light', 47, 58, 10),
        sh('body2', 'M32 86 L39 66 H55 L64 86 Z'),
        dt('detail', circlePath(43, 57, 1.3)), dt('detail', circlePath(51, 57, 1.3)),
        st('detail', 'M44 62 Q47 65 50 62', 0.9),
      ];
    },
    halberdier() {
      return [
        st('accent', 'M27 86 V10', 2.4),
        sh('accent', 'M27 6 L32 17 L22 17 Z'),
        sh('body2', 'M27 18 L48 10 L44 29 L27 31 Z'),
        st('accent', 'M27 36 C20 38 16 42 14 46', 2.2),
        sh('body2', 'M38 86 V66 C38 59 45 56 58 56 C70 56 79 60 79 68 V86 Z'),
        dt('accent', 'M40 74 H78 V78 H40 Z'),
        sh('body', 'M42 44 C42 29 50 20 60 20 C70 20 77 29 77 44 V58 H42 Z'),
        dt('detail', 'M47 42 H72 V47 H47 Z'),
        sh('accent', 'M58 20 C58 12 63 8 68 8 C65 11 64 15 65 20 Z'),
      ];
    },
    astral_globe() {
      return [
        sh('body', 'M45 64 H55 L59 86 H41 Z'),
        c('accent', 50, 42, 22),
        sh('body2', 'M34 38 C40 32 44 36 48 32 C54 28 58 34 64 32 C60 40 56 42 50 46 C44 50 40 46 34 48 Z'),
        sh('accent', starPath(50, 10, 6, 2.5, 5)),
        st('accent', ellipsePath(50, 42, 28, 9, -0.5), 1.7),
        st('accent', ellipsePath(50, 42, 28, 9, 0.5), 1.7),
        st('accent', ellipsePath(50, 42, 9, 28, 0), 1.5),
        dt('light', circlePath(43, 34, 2.4), { opacity: 0.7 }),
      ];
    },
    archer() {
      return [
        st('accent', 'M21 24 C7 42 7 62 21 80', 2.6),
        st('detail', 'M21 24 L21 80', 0.8),
        st('detail', 'M12 52 H58', 1.5),
        sh('accent', 'M58 47 L67 52 L58 57 Z'),
        st('accent', 'M12 52 L7 47 M12 52 L7 57', 1.3),
        sh('body2', 'M38 22 C48 12 62 16 66 28 L70 42 H34 L36 32 Z'),
        sh('body', 'M35 86 C35 62 40 48 50 44 C60 48 66 62 66 86 Z'),
        c('light', 51, 32, 8),
        dt('detail', circlePath(48, 31, 1.3)), dt('detail', circlePath(54, 31, 1.3)),
        dt('accent', 'M43 52 L50 58 L57 52 L55 68 L45 68 Z'),
      ];
    },
    jester() {
      return [
        sh('body2', 'M50 36 C42 26 34 22 26 24 C22 14 10 14 10 24 C18 24 24 30 26 38 C34 38 42 40 48 44 Z'),
        sh('body', 'M50 36 C58 26 66 22 74 24 C78 14 90 14 90 24 C82 24 76 30 74 38 C66 38 58 40 52 44 Z'),
        sh('accent', 'M46 36 C46 20 50 8 58 6 C58 16 58 24 54 36 Z'),
        c('accent', 12, 22, 4), c('accent', 88, 22, 4), c('accent', 60, 7, 4),
        sh('accent', 'M33 66 L41 76 L50 68 L59 76 L67 66 L65 86 H35 Z'),
        c('light', 50, 52, 14),
        dt('detail', circlePath(45, 49, 2)), dt('detail', circlePath(55, 49, 2)),
        st('detail', 'M44 57 Q50 63 56 57', 1.4),
      ];
    },
    noble() {
      return [
        sh('body', 'M28 34 C28 20 40 14 52 16 C64 16 72 24 72 34 Z'),
        sh('body2', 'M21 34 H79 L85 40 H15 Z'),
        sh('accent', 'M62 18 C72 6 86 8 90 16 C82 16 76 22 74 28 Z'),
        sh('body2', 'M36 44 C32 54 34 64 38 70 L42 54 Z'),
        sh('body2', 'M64 44 C68 54 66 64 62 70 L58 54 Z'),
        sh('body', 'M33 73 H67 L71 86 H29 Z'),
        sh('accent', 'M27 62 L35 56 L43 64 L50 56 L57 64 L65 56 L73 62 L69 73 H31 Z'),
        c('light', 50, 46, 10),
        dt('detail', circlePath(46, 45, 1.5)), dt('detail', circlePath(54, 45, 1.5)),
        st('detail', 'M46 51 Q50 54 54 51', 1.0),
        c('accent', 50, 80, 4.2), c('detail', 50, 80, 1.8),
      ];
    },
    angel() {
      return [
        st('accent', ellipsePath(50, 12, 14, 4, 0), 2.4),
        sh('body2', 'M45 44 C30 30 17 30 10 38 C18 40 20 46 24 52 C18 52 14 53 12 55 C22 65 36 66 46 60 Z'),
        sh('body2', 'M55 44 C70 30 83 30 90 38 C82 40 80 46 76 52 C82 52 86 53 88 55 C78 65 64 66 54 60 Z'),
        c('accent', 39, 52, 3), c('accent', 61, 52, 3),
        sh('body', 'M50 27 C44 27 40 33 40 42 L33 86 H67 L60 42 C60 33 56 27 50 27 Z'),
        sh('accent', 'M36 62 H64 V66 H36 Z'),
        c('light', 50, 23, 8),
        dt('detail', circlePath(47, 22, 1.2)), dt('detail', circlePath(53, 22, 1.2)),
      ];
    },
    phoenix() {
      return [
        sh('accent', 'M44 60 C35 68 32 78 36 86 H46 L44 76 L50 86 L54 76 L56 86 H64 C68 78 64 68 56 60 Z'),
        sh('body2', 'M44 46 C34 31 20 22 8 24 C14 32 16 40 18 48 C12 48 10 49 8 51 C18 61 32 65 45 59 Z'),
        sh('body2', 'M56 46 C66 31 80 22 92 24 C86 32 84 40 82 48 C88 48 90 49 92 51 C82 61 68 65 55 59 Z'),
        st('detail', 'M20 38 C28 40 36 46 42 54 M80 38 C72 40 64 46 58 54', 0.9),
        sh('body', 'M50 60 C43 54 42 42 46 36 L50 28 L54 36 C58 42 57 54 50 60 Z'),
        c('body', 50, 25, 7),
        sh('accent', 'M50 21 L59 25 L50 29 Z'),
        sh('accent', 'M46 19 L43 9 L49 16 L52 7 L54 19 Z'),
        dt('detail', circlePath(48, 24, 1.2)),
      ];
    },
    serpent() {
      return [
        st('body', 'M28 82 C40 90 62 88 70 78 C78 68 66 58 56 54 C46 50 48 40 58 36 C66 33 72 28 72 22', 9.5),
        dt('accent', 'M36 84 C44 86 54 84 62 78', { fill: false, stroke: true, lw: 0.4 }),
        sh('body', 'M66 24 C68 15 76 12 84 16 L94 22 L82 25 L88 31 L74 28 C70 27 67 26 66 24 Z'),
        dt('detail', circlePath(76, 20, 1.7)),
        st('accent', 'M94 22 L98 20 M94 22 L98 25', 1.4),
        dt('accent', 'M62 44 L72 40 L70 50 Z'),
      ];
    },
    grim_reaper() {
      return [
        st('accent', 'M72 86 V12', 2.8),
        sh('accent', 'M70 14 C82 8 93 14 95 26 C87 21 79 20 70 23 Z'),
        sh('body', 'M31 86 C29 62 34 42 42 32 C48 23 58 23 63 32 C69 46 71 66 69 86 Z'),
        sh('detail', 'M42 42 C42 34 46 30 52 30 C58 30 62 34 62 42 C62 50 58 56 52 56 C46 56 42 50 42 42 Z'),
        sh('light', 'M46 39 C46 34 49 33 52 33 C55 33 58 34 58 39 C58 45 55 50 52 50 C49 50 46 45 46 39 Z'),
        dt('detail', circlePath(49.5, 40, 1.6)), dt('detail', circlePath(54.5, 40, 1.6)),
        dt('accent', 'M38 70 H64 V74 H38 Z'),
      ];
    },
    monk() {
      return [
        st('accent', circlePath(50, 24, 16), 2.2),
        sh('body', 'M31 86 C33 64 40 44 50 42 C60 44 67 64 69 86 Z'),
        sh('body2', 'M38 44 C42 38 58 38 62 44 C60 55 40 55 38 44 Z'),
        c('light', 50, 29, 10),
        dt('detail', circlePath(46, 28, 1.4)), dt('detail', circlePath(54, 28, 1.4)),
        st('detail', 'M46 34 Q50 37 54 34', 1.0),
        c('accent', 39, 56, 2.3), c('accent', 44, 62, 2.3), c('accent', 50, 65, 2.3), c('accent', 56, 62, 2.3), c('accent', 61, 56, 2.3),
        c('accent', 50, 72, 3.4), c('detail', 50, 71, 1.4),
      ];
    },
    viking() {
      return [
        sh('accent', 'M28 32 C14 29 8 19 12 10 C18 14 24 18 32 22 Z'),
        sh('accent', 'M72 32 C86 29 92 19 88 10 C82 14 76 18 68 22 Z'),
        sh('body', 'M28 38 C28 22 38 14 50 14 C62 14 72 22 72 38 V46 H28 Z'),
        sh('light', 'M36 46 C36 56 42 63 50 63 C58 63 64 56 64 46 Z'),
        sh('accent', 'M46 34 H54 V56 H46 Z'),
        dt('detail', circlePath(43, 46, 1.7)), dt('detail', circlePath(57, 46, 1.7)),
        sh('body2', 'M35 58 C35 72 41 86 50 86 C59 86 65 72 65 58 C58 66 42 66 35 58 Z'),
        st('detail', 'M44 68 Q50 74 56 68', 1.0),
      ];
    },
    sea_serpent() {
      return [
        st('body', 'M28 82 C40 90 62 88 70 78 C78 68 66 58 56 54 C46 50 48 40 58 36 C66 33 72 28 72 22', 9.5),
        sh('accent', 'M50 60 L60 56 L58 66 Z'),
        sh('accent', 'M46 72 L56 68 L54 78 Z'),
        sh('body', 'M66 24 C68 15 76 12 84 16 L94 22 L82 25 L88 31 L74 28 C70 27 67 26 66 24 Z'),
        dt('detail', circlePath(76, 20, 1.7)),
        st('accent', 'M94 22 L98 20 M94 22 L98 25', 1.4),
        sh('body2', 'M14 82 C20 73 30 73 36 79 C42 71 52 71 58 79 C64 73 73 73 79 79 L84 86 H12 Z'),
        dt('accent', 'M24 82 C27 78 31 78 34 82 M46 81 C49 77 53 77 56 81 M68 81 C71 77 75 77 78 81', { fill: true }),
      ];
    },
    valkyrie() {
      return [
        sh('accent', 'M36 30 C24 20 15 18 9 22 C15 25 18 30 21 35 C17 35 14 35 12 37 C20 43 30 42 37 36 Z'),
        sh('accent', 'M64 30 C76 20 85 18 91 22 C85 25 82 30 79 35 C83 35 86 35 88 37 C80 43 70 42 63 36 Z'),
        st('accent', 'M77 86 V12', 2.4),
        sh('body2', 'M70 17 L77 4 L84 17 Z'),
        sh('body2', 'M36 42 C30 52 30 64 35 74 L42 60 Z'),
        sh('body2', 'M64 42 C70 52 70 64 65 74 L58 60 Z'),
        c('accent', 25, 68, 11), c('detail', 25, 68, 3),
        sh('body', 'M33 86 C35 70 41 62 50 62 C59 62 65 70 67 86 Z'),
        dt('accent', 'M35 78 H65 V82 H35 Z'),
        sh('light', 'M40 38 H60 V50 C60 58 56 62 50 62 C44 62 40 58 40 50 Z'),
        dt('detail', circlePath(45, 46, 1.4)), dt('detail', circlePath(55, 46, 1.4)),
        sh('body', 'M34 34 C34 22 42 16 50 16 C58 16 66 22 66 34 V40 H34 Z'),
      ];
    },
    samurai() {
      return [
        sh('accent', 'M28 18 C34 5 66 5 72 18 C64 14 56 12 50 12 C44 12 36 14 28 18 Z'),
        sh('accent', 'M49 12 V20 H51 V12 Z'),
        sh('body2', 'M22 38 L31 34 V56 H22 Z'),
        sh('body2', 'M78 38 L69 34 V56 H78 Z'),
        sh('body2', 'M31 86 V72 H69 V86 Z'),
        sh('body', 'M30 40 C30 24 38 16 50 16 C62 16 70 24 70 40 V48 H30 Z'),
        sh('light', 'M36 47 H64 V59 C64 68 58 72 50 72 C42 72 36 68 36 59 Z'),
        dt('detail', 'M43 51 H48 M52 51 H57'),
        st('detail', 'M42 59 Q50 53 58 59', 1.8),
        dt('accent', 'M34 42 H66 V45 H34 Z'),
      ];
    },
    gargoyle() {
      return [
        sh('body2', 'M38 46 C26 32 14 29 8 35 C14 37 17 42 20 48 C15 48 13 49 11 51 C21 60 33 62 43 56 Z'),
        sh('body2', 'M62 46 C74 32 86 29 92 35 C86 37 83 42 80 48 C85 48 87 49 89 51 C79 60 67 62 57 56 Z'),
        sh('body', 'M34 86 C30 74 33 62 41 54 C47 48 57 48 63 54 C71 62 74 74 70 86 H61 L60 73 L44 73 L43 86 Z'),
        sh('body2', 'M33 72 C30 78 31 84 34 86 H42 L40 76 Z'),
        sh('body2', 'M67 72 C70 78 69 84 66 86 H58 L60 76 Z'),
        sh('body', 'M40 48 C34 44 30 38 32 30 L26 22 L36 25 L39 14 L46 23 C54 21 60 25 62 33 C64 40 60 46 54 50 Z'),
        sh('accent', 'M36 24 L30 10 L42 19 Z'),
        sh('accent', 'M50 22 L57 8 L59 23 Z'),
        dt('detail', circlePath(43, 36, 2)), dt('detail', circlePath(55, 36, 2)),
        st('detail', 'M45 43 Q50 47 56 42', 1.4),
      ];
    },
    templar() {
      return [
        sh('body', 'M28 86 C28 68 34 58 44 56 H56 C66 58 72 68 72 86 Z'),
        sh('accent', 'M46 60 H54 V68 H62 V76 H54 V86 H46 V76 H38 V68 H46 Z'),
        sh('body', 'M34 36 C34 22 42 14 50 14 C58 14 66 22 66 36 V52 H34 Z'),
        dt('detail', 'M38 37 H62 V42 H38 Z'),
        dt('detail', 'M48 20 H52 V44 H48 Z'),
        dt('accent', 'M34 48 H66 V52 H34 Z'),
      ];
    },
  };

  const baseWidths = {
    ship: 58, cannon: 50, centaur: 48, griffin: 48, phoenix: 50, angel: 46, dragon: 48,
    camel: 46, clocktower: 42, clocktower_alt: 46, chariot: 48, catapult: 46, ballista: 50,
    elephant: 48, lion: 46, pegasus: 46, astral_globe: 42, sea_serpent: 46,
  };

  // ---------- palettes for the 38 new original collections ----------
  // side(body, body2, accent, detail, outline, glow, light, tex, rim, extra)
  function side(body, body2, accent, detail, outline, glow, light, tex, rim, extra) {
    return Object.assign({ body, body2, accent, detail, outline, glow, light, tex, rim: rim || null }, extra || {});
  }
  function finishPalette(p) {
    const out = Object.assign({}, p);
    out.bodyHi = p.bodyHi || lighten(p.body, 0.38);
    out.bodyLo = p.bodyLo || darken(p.body, 0.32);
    out.body2Hi = p.body2Hi || lighten(p.body2, 0.3);
    out.body2Lo = p.body2Lo || darken(p.body2, 0.3);
    out.accentHi = p.accentHi || lighten(p.accent, 0.42);
    out.accentLo = p.accentLo || darken(p.accent, 0.28);
    out.tex = p.tex || lighten(p.accent, 0.2);
    out.rim = p.rim || null;
    return out;
  }

  const STYLE_DEFS = [
    // Heritage
    { id: 'staunton-heritage', mode: 'enamel', base: 'classic', texture: 'wood', motif: 'none', outline: 2.5, gloss: 0.2, texAlpha: 0.22,
      sides: {
        w: side('#efe0c2', '#c9a878', '#9a6a32', '#5b3a1d', '#3c2714', '#fff3d0', '#fffaf0', '#b08a58'),
        b: side('#4b2f1d', '#2f1d12', '#d9b36a', '#1f130b', '#140c07', '#ffe2a2', '#e8d6b8', '#6b4a2f', '#d9b36a'),
      } },
    { id: 'regency-court', mode: 'enamel', base: 'column', texture: 'none', motif: 'diamond', outline: 2.3, gloss: 0.3,
      sides: {
        w: side('#f3e6d8', '#d9bfaa', '#9c2f48', '#5a1c2b', '#3d1420', '#ffe9ef', '#fffaf5', '#c9a58f'),
        b: side('#51202c', '#33131c', '#e8c17a', '#1f0b10', '#17080c', '#ffd9a8', '#efd9cf', '#6a2e3a', '#e8c17a'),
      } },
    { id: 'dragon-court', mode: 'enamel', base: 'lotus', texture: 'clouds', motif: 'sun', outline: 2.3, gloss: 0.26, texAlpha: 0.3,
      sides: {
        w: side('#f4e3c1', '#d8b98a', '#b3261e', '#5e140f', '#3b0d0a', '#ffd98a', '#fff7e6', '#c69a5f'),
        b: side('#3a1410', '#220b09', '#e7b94b', '#120504', '#0c0303', '#ffcf5a', '#f3dfb8', '#8a3a24', '#e7b94b'),
      } },
    { id: 'edo-lacquer', mode: 'enamel', base: 'wave', texture: 'waves', motif: 'sun', outline: 2.2, gloss: 0.38, texAlpha: 0.28,
      sides: {
        w: side('#f2ead9', '#d5c7ad', '#c63a2b', '#2a1d18', '#1c1411', '#ffe0c4', '#fffaf0', '#b9a88a'),
        b: side('#1f1b1c', '#121011', '#e2b04a', '#e2b04a', '#000000', '#ffc55c', '#efe2c8', '#4d342c', '#e2b04a'),
      } },
    { id: 'norse-runestone', mode: 'stone', base: 'rune', texture: 'runes', motif: 'rune', outline: 2.2, gloss: 0.1, texAlpha: 0.5,
      sides: {
        w: side('#d9e2e4', '#aebcc0', '#2f7d86', '#22383d', '#1d3035', '#c6f7ff', '#f5fbfc', '#7e9398'),
        b: side('#36454b', '#232f34', '#e0b45a', '#131c20', '#0c1316', '#ffd783', '#d9e4e7', '#5a6c72', '#d8b56a'),
      } },
    { id: 'nile-dynasty', mode: 'enamel', base: 'steps', texture: 'stripes', motif: 'sun', outline: 2.2, gloss: 0.16, texAlpha: 0.34,
      sides: {
        w: side('#efd9ad', '#cdb07b', '#22558f', '#12345e', '#3e2c18', '#ffe6a8', '#fff5dd', '#b28d54'),
        b: side('#2b4c73', '#18304d', '#ecc25a', '#0e1d33', '#0a1526', '#ffe089', '#f3dfb5', '#4873a4', '#ecc25a'),
      } },
    { id: 'classical-laurel', mode: 'stone', base: 'column', texture: 'greek', motif: 'leaf', outline: 2.3, gloss: 0.14, texAlpha: 0.38,
      sides: {
        w: side('#f0eee6', '#c9c4b6', '#3f7d6a', '#234a3f', '#2f3a34', '#e6fff5', '#ffffff', '#93a69a'),
        b: side('#3a4a45', '#222e2b', '#e4c36a', '#101715', '#080d0c', '#ffe3a3', '#efede4', '#597068', '#e4c36a'),
      } },
    { id: 'medieval-tournament', mode: 'enamel', base: 'square', texture: 'checker', motif: 'diamond', outline: 2.4, gloss: 0.12, texAlpha: 0.22,
      sides: {
        w: side('#efe2c8', '#cfb894', '#2f4f9e', '#1b2f63', '#35281c', '#fff0c8', '#fff9ee', '#b5382e'),
        b: side('#3b2a22', '#251912', '#e0b24a', '#120c08', '#090604', '#ffe0a0', '#efe0c6', '#8a2a24', '#e0b24a'),
      } },
    // Fantasy
    { id: 'dragonfire-scales', mode: 'crystal', base: 'crystal', texture: 'scales', motif: 'flame', outline: 2.3, gloss: 0.22, texAlpha: 0.35, aura: 0.16,
      sides: {
        w: side('#e8ddc8', '#b9a98c', '#c33a1c', '#5e1b0e', '#33110a', '#ff8a3d', '#fff4e2', '#9c5a3c'),
        b: side('#2c2625', '#191514', '#ff7a2a', '#0c0909', '#050404', '#ff5a1f', '#e8d8c4', '#8a3a22', '#ff8a45'),
      } },
    { id: 'shadow-demon', mode: 'crystal', base: 'crystal', texture: 'cracks', motif: 'diamond', outline: 2.3, gloss: 0.2, texAlpha: 0.45, aura: 0.24,
      sides: {
        w: side('#e6dcf0', '#b6a4cc', '#8e2bb8', '#3a1458', '#29103d', '#e07bff', '#f8f2ff', '#7b5a9e'),
        b: side('#1a1224', '#0e0914', '#ff4d6d', '#e6d5f2', '#000000', '#ff2e63', '#e3d5f2', '#7a2b9e', '#ff5d7a'),
      } },
    { id: 'celestial-halo', mode: 'glass', base: 'cloud', texture: 'stars', motif: 'star', outline: 2.0, gloss: 0.34, texAlpha: 0.55, aura: 0.24,
      sides: {
        w: side('#fbf3df', '#e3d3a8', '#4a7fc9', '#274b86', '#233b68', '#ffe99a', '#ffffff', '#c7b07a'),
        b: side('#2c4a7e', '#1a2f54', '#f6d67a', '#0f1d3a', '#0a142a', '#ffe58f', '#fbf1d8', '#8aa8d8', '#f6d67a'),
      } },
    { id: 'necromancer-bone', mode: 'enamel', base: 'crystal', texture: 'cracks', motif: 'rune', outline: 2.3, gloss: 0.18, texAlpha: 0.4, aura: 0.14,
      sides: {
        w: side('#e9e6cf', '#bdba9a', '#4d9a3a', '#254d1e', '#1f2b16', '#8cff5a', '#fbffe9', '#8b8a66'),
        b: side('#262b22', '#161a14', '#8dff4f', '#e6e7cf', '#040604', '#6dff2e', '#e6e7cf', '#3e4a2e', '#8dff4f'),
      } },
    { id: 'arcane-wizard', mode: 'glass', base: 'steps', texture: 'stars', motif: 'star', outline: 2.1, gloss: 0.28, texAlpha: 0.5, aura: 0.22,
      sides: {
        w: side('#ded8fa', '#ada3de', '#6b4dd6', '#2f2170', '#221650', '#a99bff', '#f7f4ff', '#8a7dc9'),
        b: side('#1e1a4a', '#100d2b', '#ffcf5a', '#e9e2ff', '#04030d', '#ffd86b', '#e9e2ff', '#7b6ee0', '#ffcf5a'),
      } },
    { id: 'elven-moonwood', mode: 'glass', base: 'lotus', texture: 'leaves', motif: 'leaf', outline: 2.1, gloss: 0.26, texAlpha: 0.35,
      sides: {
        w: side('#eef3e2', '#c5d1b0', '#5d8a4c', '#31502b', '#274026', '#d8ffb0', '#fbfff4', '#96aa7a'),
        b: side('#2f4a3b', '#1c3026', '#e6d28a', '#0e1d15', '#08130d', '#d8ffb5', '#eff3dc', '#5c7a60', '#e6d28a'),
      } },
    { id: 'dwarven-forge', mode: 'metal', base: 'cog', texture: 'gears', motif: 'gear', outline: 2.3, gloss: 0.3, texAlpha: 0.3,
      sides: {
        w: side('#d8d8d2', '#a8aaa4', '#b9772f', '#4a3320', '#2c241f', '#ffd28a', '#f8f6ee', '#8a6a44'),
        b: side('#3c3c40', '#232327', '#f0a83a', '#e3e1d8', '#070708', '#ffb347', '#e3e1d8', '#6e4a2a', '#f0a83a'),
      } },
    { id: 'gothic-stained', mode: 'enamel', base: 'column', texture: 'mosaic', motif: 'cross', outline: 2.3, gloss: 0.2, texAlpha: 0.34,
      sides: {
        w: side('#ded9d6', '#aaa2a0', '#7b2338', '#3a1020', '#251018', '#d36a8a', '#faf5f2', '#8a7a80'),
        b: side('#2a2830', '#17151c', '#b04a6e', '#e0d7dc', '#050408', '#d85a86', '#e0d7dc', '#4d3a55', '#b04a6e'),
      } },
    // Materials
    { id: 'carrara-marble', mode: 'crystal', base: 'classic', texture: 'marble', motif: 'diamond', outline: 2.2, gloss: 0.3, texAlpha: 0.38,
      sides: {
        w: side('#f2f0ea', '#cfccc4', '#b08a3e', '#6b5a36', '#45413a', '#ffffff', '#ffffff', '#9a9892'),
        b: side('#4a4c52', '#2d2f35', '#dcb765', '#16171b', '#0e0f12', '#ffe6a8', '#efeee9', '#7a7d86', '#dcb765'),
      } },
    { id: 'obsidian-gold', mode: 'glass', base: 'crystal', texture: 'cracks', motif: 'diamond', outline: 2.2, gloss: 0.42, texAlpha: 0.55,
      sides: {
        w: side('#f0e6c8', '#c9b98e', '#b8892e', '#4e3a12', '#2a1f0c', '#ffe08a', '#fff8e6', '#a38a55'),
        b: side('#1c1b1f', '#0e0d10', '#f0c24e', '#ecd28e', '#000000', '#ffd55e', '#ecd28e', '#4b3a1c', '#f0c24e'),
      } },
    { id: 'royal-gold', mode: 'metal', base: 'steps', texture: 'rivets', motif: 'diamond', outline: 2.2, gloss: 0.36, texAlpha: 0.4,
      sides: {
        w: side('#f7e3a1', '#d9b45a', '#a51f33', '#5a1420', '#3f2210', '#fff0b0', '#fffbe6', '#b88e3e'),
        b: side('#3a2a12', '#24190a', '#ffd766', '#f7e7b0', '#070401', '#ffe08a', '#f7e7b0', '#6b4c1e', '#ffd766'),
      } },
    { id: 'jade-temple', mode: 'glass', base: 'lotus', texture: 'clouds', motif: 'leaf', outline: 2.1, gloss: 0.36, texAlpha: 0.36,
      sides: {
        w: side('#dff1e4', '#a8cfb8', '#2f8a65', '#17503b', '#123d2d', '#c8ffe4', '#f7fff9', '#7eb79e'),
        b: side('#184a3a', '#0d2d23', '#f0d07a', '#dff1e4', '#03100c', '#ffe4a0', '#dff1e4', '#3d7c64', '#f0d07a'),
      } },
    { id: 'cobalt-porcelain', mode: 'enamel', base: 'round', texture: 'floral', motif: 'flower', outline: 2.2, gloss: 0.4, texAlpha: 0.48,
      sides: {
        w: side('#f7f8fa', '#d8deea', '#2756a8', '#15346b', '#1a2d57', '#dbe8ff', '#ffffff', '#8fa8d6'),
        b: side('#1d376b', '#112247', '#e8eef8', '#081128', '#050b1c', '#bcd4ff', '#f2f6fc', '#3f62a8', '#e8eef8'),
      } },
    { id: 'polished-silver', mode: 'metal', base: 'classic', texture: 'none', motif: 'diamond', outline: 2.2, gloss: 0.36,
      sides: {
        w: side('#eef2f5', '#c3cad2', '#64748b', '#334155', '#263240', '#ffffff', '#ffffff', '#8f9dab'),
        b: side('#363c46', '#20252d', '#dbe6f2', '#0f1319', '#080b0f', '#e8f4ff', '#e6edf5', '#5c6674', '#dbe6f2'),
      } },
    // Futuristic
    { id: 'cyberpunk-circuit', mode: 'neon', base: 'square', texture: 'circuit', motif: 'circuit', outline: 2.4, glowBlur: 6, aura: 0.22, texAlpha: 0.5,
      sides: {
        w: side('#0d1730', '#131f42', '#36f4ff', '#7df9ff', '#36f4ff', '#36f4ff', '#e8fdff', '#36f4ff'),
        b: side('#1c0b2a', '#2b1040', '#ff3fd4', '#ff9be6', '#ff3fd4', '#ff3fd4', '#ffe6fb', '#ff3fd4'),
      } },
    { id: 'neon-grid', mode: 'neon', base: 'steps', texture: 'grid', motif: 'spark', outline: 2.4, glowBlur: 6, aura: 0.22, texAlpha: 0.4,
      sides: {
        w: side('#0d1b14', '#123022', '#78ff4f', '#c6ff9e', '#78ff4f', '#78ff4f', '#f0ffe6', '#78ff4f'),
        b: side('#1a0a29', '#29113e', '#c77dff', '#e6c6ff', '#c77dff', '#c77dff', '#f4e8ff', '#c77dff'),
      } },
    { id: 'holo-prism', mode: 'holo', base: 'crystal', texture: 'none', motif: 'spark', outline: 2.5, gloss: 0.4,
      sides: {
        w: side('#c7a6ff', '#9bf6ff', '#ffffff', '#4b2a7a', '#ffffff', '#b7f7ff', '#ffffff', '#ffffff', '#8f7bff',
          { stops: ['#9bf6ff', '#c7a6ff', '#ff9de2', '#ffe29a', '#9bf6ff'] }),
        b: side('#5a2bc2', '#2a4bd0', '#ffe9a8', '#120a30', '#ffe9ff', '#ff9de2', '#f8ecff', '#ffffff', '#ff9de2',
          { stops: ['#2a2f9e', '#7a2bd9', '#d42bb0', '#2a7bd9', '#2a2f9e'] }),
      } },
    { id: 'galactic-starfield', mode: 'glass', base: 'crystal', texture: 'stars', motif: 'star', outline: 2.2, gloss: 0.3, texAlpha: 0.62, aura: 0.3,
      sides: {
        w: side('#dedff8', '#a9acdf', '#6d4fd0', '#2a2470', '#1d1a4d', '#b9b4ff', '#ffffff', '#8a86d6'),
        b: side('#1b1942', '#0e0d26', '#ffd66b', '#eae7ff', '#03020a', '#9c8cff', '#eae7ff', '#7d6ee0', '#ffd66b'),
      } },
    { id: 'steampunk-clockwork', mode: 'metal', base: 'cog', texture: 'gears', motif: 'gear', outline: 2.4, gloss: 0.26, texAlpha: 0.36,
      sides: {
        w: side('#e9d2a6', '#c2a16d', '#7a4a28', '#3e2514', '#2e1c0f', '#ffe3ad', '#fff5e4', '#a67c44'),
        b: side('#4a3220', '#2b1d12', '#e2aa55', '#ecdcb6', '#0b0704', '#ffc66b', '#ecd8b6', '#75502c', '#e2aa55'),
      } },
    { id: 'arcade-8bit', mode: 'pixel', base: 'square', texture: 'none', motif: 'none', outline: 1.8, gloss: 0,
      sides: {
        w: side('#f7f7ff', '#8bd3ff', '#2b6fff', '#14204a', '#101a3a', '#fff36b', '#ffffff', '#ffe14d'),
        b: side('#271b52', '#412a8c', '#ff5bd0', '#120b29', '#090416', '#ff5bd0', '#f7f0ff', '#ff9de6', '#ff5bd0'),
      } },
    // Nature
    { id: 'forest-moss', mode: 'wood', base: 'classic', texture: 'leaves', motif: 'leaf', outline: 2.4, gloss: 0.1, texAlpha: 0.34,
      sides: {
        w: side('#e8dcb8', '#bfa87a', '#4f7a3a', '#2b4622', '#33291a', '#e2ffb0', '#fbf6e4', '#8e7a4e'),
        b: side('#3b3223', '#241e15', '#9fc95a', '#e7dcbd', '#0a0804', '#b9e56e', '#e7dcbd', '#5c4d31', '#9fc95a'),
      } },
    { id: 'ocean-pearl', mode: 'glass', base: 'wave', texture: 'bubbles', motif: 'bubble', outline: 2.1, gloss: 0.36, texAlpha: 0.5,
      sides: {
        w: side('#e3f4f1', '#b3d9d4', '#1f8a99', '#0f4955', '#113b42', '#c8fbff', '#f7fffe', '#7fb8b5'),
        b: side('#12495a', '#0a2b37', '#ff9e8a', '#d9f0ef', '#031117', '#ffb6a3', '#d9f0ef', '#4b93a4', '#ffb3a0'),
      } },
    { id: 'glacier-crystal', mode: 'crystal', base: 'crystal', texture: 'snow', motif: 'snowflake', outline: 2.1, gloss: 0.34, texAlpha: 0.58, aura: 0.12,
      sides: {
        w: side('#e8f4fb', '#b8d6ea', '#4a8fc4', '#24567f', '#1d3f5e', '#d9f6ff', '#ffffff', '#94bfe0'),
        b: side('#274b70', '#16304c', '#bfe9ff', '#0a1b2e', '#06111e', '#aee6ff', '#e6f5ff', '#6b9cc8', '#bfe9ff'),
      } },
    { id: 'inferno-lava', mode: 'crystal', base: 'crystal', texture: 'cracks', motif: 'flame', outline: 2.3, gloss: 0.2, texAlpha: 0.55, aura: 0.26,
      sides: {
        w: side('#f3d9bd', '#d0a47e', '#d6481f', '#73200d', '#421208', '#ffae3d', '#fff3e2', '#a8643a'),
        b: side('#2b1b1a', '#170d0d', '#ff7a1f', '#f7d9ba', '#040202', '#ff9d2e', '#f7d9ba', '#b84a20', '#ff8a2e'),
      } },
    { id: 'sakura-petals', mode: 'glass', base: 'lotus', texture: 'petals', motif: 'petal', outline: 2.1, gloss: 0.36, texAlpha: 0.5,
      sides: {
        w: side('#fbecef', '#e9c6d2', '#c25a80', '#79304d', '#5b263c', '#ffd6e6', '#fffafc', '#d79caf'),
        b: side('#5e2d49', '#3d1b30', '#ffc2d6', '#200d18', '#140810', '#ffb8d2', '#fbe6ee', '#a05a7c', '#ffc2d6'),
      } },
    // Seasonal and Playful
    { id: 'halloween-haunt', mode: 'enamel', base: 'classic', texture: 'stripes', motif: 'star', outline: 2.4, gloss: 0.22, texAlpha: 0.3,
      sides: {
        w: side('#f7e4c0', '#d6a45c', '#7a2fb0', '#3a1460', '#2a0f45', '#b6ff5a', '#fff7e6', '#e07a1f'),
        b: side('#2a1636', '#170b1f', '#ff8a1f', '#f8e8c8', '#050208', '#b6ff5a', '#f8e8c8', '#7a2fb0', '#ff9a2e'),
      } },
    { id: 'christmas-garland', mode: 'enamel', base: 'round', texture: 'snow', motif: 'snowflake', outline: 2.3, gloss: 0.28, texAlpha: 0.55,
      sides: {
        w: side('#f8f5ec', '#d7dccf', '#b5282c', '#5f1417', '#2f1a16', '#fff1c4', '#ffffff', '#9fb59f'),
        b: side('#1f3d2b', '#12261a', '#e8c15a', '#eef3e6', '#030a06', '#ffe08a', '#eef3e6', '#3f6b4c', '#e8c15a'),
      } },
    { id: 'sweet-shop', mode: 'enamel', base: 'round', texture: 'dots', motif: 'heart', outline: 2.4, gloss: 0.4, texAlpha: 0.8,
      sides: {
        w: side('#ffe1ee', '#f6b3cf', '#4fb7e8', '#a63a71', '#7a2a54', '#ffffff', '#ffffff', '#ff8fc1'),
        b: side('#7a3d6b', '#4d2244', '#ffe36e', '#fff0f8', '#160915', '#fff0a0', '#fff0f8', '#c06a9f', '#ffe36e'),
      } },
    { id: 'pirate-cove', mode: 'wood', base: 'planks', texture: 'planks', motif: 'skull', outline: 2.4, gloss: 0.08, texAlpha: 0.42,
      sides: {
        w: side('#e6d4b0', '#bda27a', '#b23a2e', '#5a241a', '#33241a', '#ffe3a8', '#fff5e2', '#8e7450'),
        b: side('#3a2c22', '#221912', '#e0b45a', '#e8d8bd', '#070503', '#ffd27a', '#e8d8bd', '#5c4632', '#e0b45a'),
      } },
    { id: 'toy-chest', mode: 'flat', base: 'square', texture: 'none', motif: 'star', outline: 2.8, gloss: 0, shadow: 0.18,
      sides: {
        w: side('#f7e9c8', '#e6c68f', '#d9402e', '#234a9e', '#3a2a1a', '#fff5cc', '#fffaf0', '#2f72d6'),
        b: side('#2c4d9e', '#1c326b', '#ffd23e', '#f6ecd4', '#081026', '#ffe57a', '#f6ecd4', '#e04a38', '#ffd23e'),
      } },
  ];

  const STYLES = {};
  for (const def of STYLE_DEFS) {
    STYLES[def.id] = Object.assign({}, def, {
      sides: { w: finishPalette(def.sides.w), b: finishPalette(def.sides.b) },
    });
  }

  // ---------- textures, facets, gloss ----------
  function drawTexture(ctx, kind, style, pal, seed) {
    if (!kind || kind === 'none') return;
    const r = rng(seed);
    const ink = pal.tex || pal.accent;
    const alpha = style.texAlpha == null ? 0.3 : style.texAlpha;
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.fillStyle = ink;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const line = (x1, y1, x2, y2, w, a) => {
      ctx.globalAlpha = a == null ? alpha : a;
      ctx.lineWidth = w || 1;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    };
    const dot = (x, y, rad, a) => {
      ctx.globalAlpha = a == null ? alpha : a;
      ctx.beginPath(); ctx.arc(x, y, rad, 0, TAU); ctx.fill();
    };
    switch (kind) {
      case 'wood': {
        for (let i = 0; i < 8; i += 1) {
          const y = 4 + i * 12 + r() * 6;
          ctx.globalAlpha = alpha;
          ctx.lineWidth = 0.8 + r() * 0.9;
          ctx.beginPath();
          ctx.moveTo(-4, y);
          ctx.bezierCurveTo(22, y - 4 + r() * 8, 48, y + 4 - r() * 8, 104, y - 2 + r() * 4);
          ctx.stroke();
        }
        for (let i = 0; i < 2; i += 1) {
          ctx.globalAlpha = alpha * 1.25;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.ellipse(24 + r() * 52, 20 + r() * 62, 5 + r() * 3, 2.4 + r() * 2, 0.2, 0, TAU);
          ctx.stroke();
        }
        break;
      }
      case 'marble': {
        for (let i = 0; i < 5; i += 1) {
          const y = 4 + r() * 92;
          ctx.globalAlpha = alpha * 0.9;
          ctx.lineWidth = 0.8 + r() * 1.3;
          ctx.beginPath();
          ctx.moveTo(-4, y);
          ctx.bezierCurveTo(20 + r() * 20, y - 18 + r() * 10, 46 + r() * 18, y + 16 - r() * 10, 104, y - 12 + r() * 24);
          ctx.stroke();
          ctx.globalAlpha = alpha * 0.45;
          ctx.lineWidth = 3 + r() * 2;
          ctx.beginPath();
          ctx.moveTo(-4, y + 3);
          ctx.bezierCurveTo(26, y - 10, 56, y + 12, 104, y - 8);
          ctx.stroke();
        }
        break;
      }
      case 'scales': {
        ctx.globalAlpha = alpha;
        ctx.lineWidth = 1.1;
        for (let row = 0; row < 9; row += 1) {
          const y = 12 + row * 9;
          const offset = row % 2 ? 5 : 0;
          for (let x = -4 + offset; x < 104; x += 10) {
            ctx.beginPath();
            ctx.arc(x, y, 5, 0.15, Math.PI - 0.15);
            ctx.stroke();
          }
        }
        break;
      }
      case 'runes': {
        for (let i = 0; i < 11; i += 1) {
          const x = 10 + r() * 76;
          const y = 10 + r() * 78;
          const h = 4 + r() * 4;
          ctx.globalAlpha = alpha;
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.moveTo(x, y - h); ctx.lineTo(x, y + h);
          if (r() > 0.3) { ctx.moveTo(x, y - h * 0.5); ctx.lineTo(x + 3.5, y - h); }
          if (r() > 0.3) { ctx.moveTo(x, y + h * 0.3); ctx.lineTo(x - 3.5, y + h); }
          ctx.stroke();
        }
        break;
      }
      case 'circuit': {
        for (let i = 0; i < 7; i += 1) {
          let x = Math.round((8 + r() * 78) / 8) * 8;
          let y = Math.round((8 + r() * 78) / 8) * 8;
          ctx.globalAlpha = alpha;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(x, y);
          for (let s = 0; s < 3; s += 1) {
            if (s % 2 === 0) x += (r() > 0.5 ? 1 : -1) * (10 + Math.floor(r() * 3) * 8);
            else y += (r() > 0.5 ? 1 : -1) * (8 + Math.floor(r() * 2) * 8);
            ctx.lineTo(x, y);
          }
          ctx.stroke();
          dot(x, y, 1.4, alpha);
          ctx.globalAlpha = alpha;
          ctx.beginPath(); ctx.arc(x, y, 2.6, 0, TAU); ctx.stroke();
        }
        break;
      }
      case 'stars': {
        for (let i = 0; i < 18; i += 1) dot(8 + r() * 84, 8 + r() * 84, 0.5 + r() * 1.3, alpha);
        for (let i = 0; i < 4; i += 1) {
          const x = 16 + r() * 68, y = 14 + r() * 68, s = 2.2 + r() * 1.8;
          ctx.globalAlpha = Math.min(1, alpha + 0.2);
          ctx.beginPath();
          ctx.moveTo(x, y - s); ctx.lineTo(x + s * 0.35, y - s * 0.35); ctx.lineTo(x + s, y);
          ctx.lineTo(x + s * 0.35, y + s * 0.35); ctx.lineTo(x, y + s); ctx.lineTo(x - s * 0.35, y + s * 0.35);
          ctx.lineTo(x - s, y); ctx.lineTo(x - s * 0.35, y - s * 0.35); ctx.closePath(); ctx.fill();
        }
        break;
      }
      case 'gears': {
        for (let i = 0; i < 5; i += 1) {
          const x = 16 + r() * 68, y = 16 + r() * 66, rad = 5 + r() * 5;
          ctx.globalAlpha = alpha;
          ctx.lineWidth = 1.3;
          ctx.beginPath(); ctx.arc(x, y, rad, 0, TAU); ctx.stroke();
          for (let k = 0; k < 8; k += 1) {
            const a = (k / 8) * TAU;
            ctx.beginPath();
            ctx.moveTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
            ctx.lineTo(x + Math.cos(a) * (rad + 2.5), y + Math.sin(a) * (rad + 2.5));
            ctx.stroke();
          }
          dot(x, y, rad * 0.28, alpha);
        }
        break;
      }
      case 'leaves': {
        for (let i = 0; i < 10; i += 1) {
          const x = 12 + r() * 76, y = 10 + r() * 78, a = r() * Math.PI;
          ctx.globalAlpha = alpha;
          ctx.beginPath();
          ctx.ellipse(x, y, 5, 2.1, a, 0, TAU);
          ctx.fill();
          ctx.globalAlpha = alpha * 0.55;
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(x - Math.cos(a) * 4.5, y - Math.sin(a) * 4.5);
          ctx.lineTo(x + Math.cos(a) * 4.5, y + Math.sin(a) * 4.5);
          ctx.stroke();
        }
        break;
      }
      case 'bubbles': {
        for (let i = 0; i < 12; i += 1) {
          const x = 10 + r() * 80, y = 10 + r() * 80, rad = 2 + r() * 5;
          ctx.globalAlpha = alpha * 0.85;
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.arc(x, y, rad, 0, TAU); ctx.stroke();
          dot(x - rad * 0.35, y - rad * 0.35, Math.max(0.6, rad * 0.2), alpha);
        }
        break;
      }
      case 'cracks': {
        for (let i = 0; i < 6; i += 1) {
          let x = 10 + r() * 80, y = 8 + r() * 60;
          ctx.globalAlpha = alpha;
          ctx.lineWidth = 1.1 + r() * 0.8;
          ctx.beginPath(); ctx.moveTo(x, y);
          for (let s = 0; s < 5; s += 1) {
            x += (-1 + r() * 2) * 8; y += 4 + r() * 6;
            ctx.lineTo(x, y);
            if (r() > 0.55) { ctx.lineTo(x + (-1 + r() * 2) * 7, y - r() * 4); ctx.moveTo(x, y); }
          }
          ctx.stroke();
        }
        break;
      }
      case 'snow': {
        for (let i = 0; i < 13; i += 1) {
          const x = 8 + r() * 84, y = 8 + r() * 84, rad = 2 + r() * 3;
          if (r() > 0.35) {
            ctx.globalAlpha = alpha;
            ctx.lineWidth = 0.9;
            for (let k = 0; k < 3; k += 1) {
              const a = (k / 3) * Math.PI;
              ctx.beginPath();
              ctx.moveTo(x - Math.cos(a) * rad, y - Math.sin(a) * rad);
              ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
              ctx.stroke();
            }
          } else dot(x, y, 1.2, alpha);
        }
        break;
      }
      case 'petals': {
        for (let i = 0; i < 11; i += 1) {
          const x = 10 + r() * 80, y = 10 + r() * 80, a = r() * Math.PI;
          ctx.globalAlpha = alpha;
          ctx.beginPath(); ctx.ellipse(x, y, 4.2, 2.2, a, 0, TAU); ctx.fill();
          dot(x, y, 0.8, Math.min(1, alpha + 0.2));
        }
        break;
      }
      case 'stripes': {
        ctx.globalAlpha = alpha * 1.1;
        for (let y = 6; y < 98; y += 10) ctx.fillRect(-6, y, 112, 2.8);
        break;
      }
      case 'dots': {
        for (let i = 0; i < 24; i += 1) {
          const x = 8 + r() * 84, y = 8 + r() * 84;
          const a = r() * Math.PI;
          ctx.globalAlpha = alpha;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x - Math.cos(a) * 2.3, y - Math.sin(a) * 2.3);
          ctx.lineTo(x + Math.cos(a) * 2.3, y + Math.sin(a) * 2.3);
          ctx.stroke();
        }
        break;
      }
      case 'grid': {
        ctx.globalAlpha = alpha * 0.7;
        ctx.lineWidth = 0.8;
        for (let i = 4; i < 100; i += 8) {
          ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 100); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(100, i); ctx.stroke();
        }
        break;
      }
      case 'mosaic': {
        for (let i = 0; i < 40; i += 1) {
          const x = 4 + r() * 90, y = 4 + r() * 90, s = 3 + r() * 4;
          ctx.globalAlpha = alpha * (0.45 + r() * 0.7);
          ctx.beginPath();
          if (r() > 0.5) ctx.rect(x, y, s, s);
          else { ctx.moveTo(x, y); ctx.lineTo(x + s, y); ctx.lineTo(x + s / 2, y + s); ctx.closePath(); }
          ctx.fill();
        }
        break;
      }
      case 'checker': {
        ctx.globalAlpha = alpha * 0.9;
        for (let y = 0; y < 100; y += 12) {
          for (let x = 0; x < 100; x += 12) {
            if (((x + y) / 12) % 2 === 0) ctx.fillRect(x, y, 12, 12);
          }
        }
        break;
      }
      case 'clouds': {
        ctx.globalAlpha = alpha;
        ctx.lineWidth = 1.2;
        for (let i = 0; i < 6; i += 1) {
          const x = 14 + r() * 66, y = 12 + r() * 72;
          ctx.beginPath();
          ctx.arc(x, y, 5, 0.3, Math.PI * 1.8);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(x + 7, y - 1, 4, 0.5, Math.PI * 1.9);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(x - 9, y + 3); ctx.lineTo(x + 15, y + 2);
          ctx.stroke();
        }
        break;
      }
      case 'greek': {
        ctx.globalAlpha = alpha;
        ctx.lineWidth = 1.5;
        for (let row = 0; row < 3; row += 1) {
          const y = 14 + row * 30;
          ctx.beginPath();
          ctx.moveTo(-4, y + 8);
          for (let x = -4; x < 104; x += 12) {
            ctx.lineTo(x, y + 8); ctx.lineTo(x, y); ctx.lineTo(x + 8, y);
            ctx.lineTo(x + 8, y + 5); ctx.lineTo(x + 4, y + 5); ctx.lineTo(x + 4, y + 3);
            ctx.moveTo(x + 8, y + 8); ctx.lineTo(x + 12, y + 8);
          }
          ctx.stroke();
        }
        break;
      }
      case 'planks': {
        ctx.globalAlpha = alpha;
        ctx.lineWidth = 1.2;
        for (let row = 0; row < 7; row += 1) {
          const y = 8 + row * 13;
          ctx.beginPath(); ctx.moveTo(-4, y); ctx.lineTo(104, y); ctx.stroke();
          const seam = row % 2 ? 28 : 64;
          ctx.beginPath(); ctx.moveTo(seam, y); ctx.lineTo(seam, y + 13); ctx.stroke();
          dot((seam + 18) % 96 + 2, y + 5, 0.9, alpha);
        }
        break;
      }
      case 'waves': {
        ctx.globalAlpha = alpha * 0.85;
        ctx.lineWidth = 1.1;
        for (let row = 0; row < 8; row += 1) {
          const y = 8 + row * 12;
          ctx.beginPath();
          for (let x = -6; x < 106; x += 16) {
            ctx.moveTo(x, y);
            ctx.quadraticCurveTo(x + 4, y - 4, x + 8, y);
            ctx.quadraticCurveTo(x + 12, y + 4, x + 16, y);
          }
          ctx.stroke();
        }
        break;
      }
      case 'rivets': {
        ctx.globalAlpha = alpha * 0.9;
        ctx.lineWidth = 1;
        for (let y = 10; y < 98; y += 14) {
          for (let x = 8 + ((y / 14) % 2 ? 7 : 0); x < 100; x += 14) {
            ctx.beginPath(); ctx.arc(x, y, 1.5, 0, TAU); ctx.stroke();
            dot(x, y, 0.6, alpha);
          }
        }
        break;
      }
      case 'speckle': {
        for (let i = 0; i < 40; i += 1) dot(5 + r() * 90, 5 + r() * 90, 0.4 + r() * 1.1, alpha * (0.5 + r() * 0.6));
        break;
      }
      case 'floral': {
        ctx.globalAlpha = alpha;
        ctx.lineWidth = 1.1;
        for (let f = 0; f < 5; f += 1) {
          const x = 14 + r() * 72, y = 12 + r() * 76, rad = 3.2 + r() * 1.6;
          for (let k = 0; k < 5; k += 1) {
            const a = (k / 5) * TAU + r() * 0.1;
            ctx.beginPath();
            ctx.ellipse(x + Math.cos(a) * rad, y + Math.sin(a) * rad, rad * 0.8, rad * 0.5, a, 0, TAU);
            ctx.stroke();
          }
          dot(x, y, 1.2, alpha);
        }
        break;
      }
      default: break;
    }
    ctx.restore();
  }

  function drawFacets(ctx, style, pal, seed, role) {
    if (!['body', 'body2', 'base'].includes(role)) return;
    const r = rng(seed ^ 0x9e3779b9);
    ctx.save();
    if (style.mode === 'holo') {
      ctx.globalAlpha = 0.34;
      for (let x = -130; x < 130; x += 26) {
        ctx.fillStyle = x % 52 === 0 ? '#ffffff' : '#ffffff';
        ctx.beginPath();
        ctx.moveTo(x, 0); ctx.lineTo(x + 9, 0); ctx.lineTo(x + 96, 100); ctx.lineTo(x + 87, 100);
        ctx.closePath(); ctx.fill();
      }
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = '#0b1d5a';
      for (let x = -146; x < 130; x += 42) {
        ctx.beginPath();
        ctx.moveTo(x, 0); ctx.lineTo(x + 14, 0); ctx.lineTo(x + 104, 100); ctx.lineTo(x + 90, 100);
        ctx.closePath(); ctx.fill();
      }
    }
    if (['crystal', 'glass', 'holo'].includes(style.mode)) {
      ctx.globalAlpha = style.mode === 'holo' ? 0.12 : 0.16;
      for (let i = 0; i < 7; i += 1) {
        const x = 8 + r() * 84;
        const y = 6 + r() * 88;
        ctx.fillStyle = i % 2 ? '#ffffff' : '#000000';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 10 + r() * 20, y + 8 + r() * 18);
        ctx.lineTo(x - 12 + r() * 24, y - 4 + r() * 12);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawGloss(ctx, style, pal, role) {
    if (!style.gloss || !['body', 'body2', 'base', 'accent'].includes(role)) return;
    ctx.save();
    ctx.globalAlpha = style.gloss;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(35, 26, 19, 6, -0.55, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(27, 40, 3.2, 1.4, -0.55, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = style.gloss * 0.45;
    ctx.beginPath();
    ctx.ellipse(34, 80, 11, 2.2, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // ---------- fill and stroke rendering ----------
  function roleColor(pal, role) {
    if (role === 'accent') return pal.accent;
    if (role === 'base' || role === 'body2') return pal.body2;
    if (role === 'light') return pal.light;
    if (role === 'detail') return pal.detail;
    if (role === 'glow') return pal.glow;
    return pal.body;
  }
  function makeGradient(ctx, style, pal, role) {
    if (role === 'light' || role === 'detail' || role === 'glow') return roleColor(pal, role);
    if (style.mode === 'flat' || style.mode === 'pixel') return roleColor(pal, role);
    if (style.mode === 'holo' && role !== 'accent') {
      const grad = ctx.createLinearGradient(8, 10, 92, 92);
      const stops = pal.stops || ['#9bf6ff', '#c7a6ff', '#ff9de2', '#ffe29a', '#9bf6ff'];
      stops.forEach((color, index) => grad.addColorStop(index / (stops.length - 1), color));
      return grad;
    }
    if (style.mode === 'neon' && ['body', 'body2', 'base'].includes(role)) {
      const grad = ctx.createLinearGradient(20, 4, 80, 96);
      grad.addColorStop(0, pal.bodyHi);
      grad.addColorStop(0.45, pal.body);
      grad.addColorStop(1, pal.body2);
      return grad;
    }
    if (role === 'accent') {
      const grad = ctx.createLinearGradient(15, 4, 85, 96);
      grad.addColorStop(0, pal.accentHi);
      grad.addColorStop(0.55, pal.accent);
      grad.addColorStop(1, pal.accentLo);
      return grad;
    }
    const isBody2 = role === 'body2' || role === 'base';
    const hi = isBody2 ? pal.body2Hi : pal.bodyHi;
    const mid = isBody2 ? pal.body2 : pal.body;
    const lo = isBody2 ? pal.body2Lo : pal.bodyLo;
    const grad = ctx.createLinearGradient(22, 4, 78, 96);
    if (style.mode === 'metal') {
      grad.addColorStop(0, hi);
      grad.addColorStop(0.22, lighten(mid, 0.5));
      grad.addColorStop(0.45, mid);
      grad.addColorStop(0.7, lo);
      grad.addColorStop(1, mix(lo, mid, 0.4));
    } else {
      grad.addColorStop(0, hi);
      grad.addColorStop(0.48, mid);
      grad.addColorStop(1, lo);
    }
    return grad;
  }

  function drawStandard(ctx, style, pal, shapes, seed) {
    const W = style.outline || 2.3;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    // A soft aura helps glow styles stand out on any board.
    if (style.aura) {
      const grad = ctx.createRadialGradient(50, 48, 8, 50, 48, 56);
      grad.addColorStop(0, hexA(pal.glow, style.aura));
      grad.addColorStop(0.62, hexA(pal.glow, style.aura * 0.38));
      grad.addColorStop(1, hexA(pal.glow, 0));
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(50, 48, 56, 0, TAU); ctx.fill();
    }
    // Sticker drop shadow for flat toy styles.
    if (style.mode === 'flat' && style.shadow) {
      ctx.save();
      ctx.translate(1.6, 2.4);
      ctx.fillStyle = `rgba(20, 20, 34, ${style.shadow})`;
      for (const s of shapes) if (s.fill) ctx.fill(s.path);
      ctx.restore();
    }
    // Light rim behind dark figures so they do not vanish on dark squares.
    if (pal.rim && style.mode !== 'neon') {
      ctx.strokeStyle = pal.rim;
      for (const s of shapes) {
        if (s.stroke === false) continue;
        ctx.lineWidth = W * s.lw + 2.0;
        ctx.globalAlpha = 0.9;
        ctx.stroke(s.path);
      }
      ctx.globalAlpha = 1;
    }
    for (const s of shapes) {
      const role = s.role;
      ctx.globalAlpha = s.opacity == null ? 1 : s.opacity;
      if (s.fill !== false) {
        ctx.fillStyle = makeGradient(ctx, style, pal, role);
        ctx.fill(s.path);
        if (s.opacity == null || s.opacity === 1) {
          if (['body', 'body2', 'base'].includes(role)) {
            if (style.texture && style.texture !== 'none') {
              ctx.save();
              ctx.clip(s.path);
              drawTexture(ctx, style.texture, style, pal, seed + hash(role));
              ctx.restore();
            }
            if (['crystal', 'glass', 'holo'].includes(style.mode)) {
              ctx.save();
              ctx.clip(s.path);
              drawFacets(ctx, style, pal, seed + hash(role), role);
              ctx.restore();
            }
          }
          if (['body', 'body2', 'base', 'accent'].includes(role)) {
            ctx.save();
            ctx.clip(s.path);
            drawGloss(ctx, style, pal, role);
            ctx.restore();
          }
        }
      }
      if (s.stroke !== false) {
        ctx.strokeStyle = pal.outline;
        ctx.lineWidth = W * s.lw * (role === 'detail' ? 0.65 : 1);
        ctx.stroke(s.path);
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawNeon(ctx, style, pal, shapes, seed) {
    const W = style.outline || 2.4;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (style.aura) {
      const grad = ctx.createRadialGradient(50, 48, 8, 50, 48, 56);
      grad.addColorStop(0, hexA(pal.glow, style.aura));
      grad.addColorStop(0.62, hexA(pal.glow, style.aura * 0.35));
      grad.addColorStop(1, hexA(pal.glow, 0));
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(50, 48, 56, 0, TAU); ctx.fill();
    }
    for (const s of shapes) {
      const role = s.role;
      ctx.globalAlpha = s.opacity == null ? 1 : s.opacity;
      if (s.fill !== false) {
        if (['body', 'base', 'body2'].includes(role)) {
          ctx.save();
          ctx.shadowBlur = 0;
          ctx.fillStyle = makeGradient(ctx, style, pal, role);
          ctx.fill(s.path);
          ctx.restore();
          if (style.texture && style.texture !== 'none') {
            ctx.save(); ctx.clip(s.path);
            drawTexture(ctx, style.texture, style, pal, seed + hash(role));
            ctx.restore();
          }
        } else if (role === 'accent') {
          ctx.save();
          ctx.shadowColor = pal.glow;
          ctx.shadowBlur = Math.min((style.glowBlur || 5) * 0.7, 10);
          ctx.fillStyle = makeGradient(ctx, style, pal, role);
          ctx.fill(s.path);
          ctx.restore();
        } else {
          ctx.fillStyle = roleColor(pal, role);
          ctx.fill(s.path);
        }
      }
      if (s.stroke !== false) {
        ctx.save();
        ctx.strokeStyle = pal.outline;
        ctx.lineWidth = W * s.lw;
        ctx.shadowColor = pal.glow;
        ctx.shadowBlur = Math.min((style.glowBlur || 5) * s.lw, 16);
        ctx.stroke(s.path);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawFlat(ctx, style, pal, shapes) {
    const W = style.outline || 2.6;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (style.shadow) {
      ctx.save();
      ctx.translate(1.6, 2.4);
      ctx.fillStyle = `rgba(20, 20, 34, ${style.shadow})`;
      for (const s of shapes) if (s.fill) ctx.fill(s.path);
      ctx.restore();
    }
    if (pal.rim) {
      ctx.strokeStyle = pal.rim;
      for (const s of shapes) {
        if (s.stroke === false) continue;
        ctx.lineWidth = W * s.lw + 1.4;
        ctx.stroke(s.path);
      }
    }
    for (const s of shapes) {
      ctx.globalAlpha = s.opacity == null ? 1 : s.opacity;
      if (s.fill !== false) {
        ctx.fillStyle = roleColor(pal, s.role);
        ctx.fill(s.path);
        if (['body', 'body2', 'base', 'accent'].includes(s.role)) {
          ctx.save(); ctx.clip(s.path); drawGloss(ctx, style, pal, s.role); ctx.restore();
        }
      }
      if (s.stroke !== false) {
        ctx.strokeStyle = pal.outline;
        ctx.lineWidth = W * s.lw;
        ctx.stroke(s.path);
      }
    }
    ctx.globalAlpha = 1;
  }

  function hexA(hex, alpha) {
    const [r, g, b] = rgb(hex);
    return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
  }

  function drawMotif(ctx, kind, x, y, r, color) {
    if (!kind || kind === 'none') return;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.1;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const star = (n, ro, ri, rot) => {
      ctx.beginPath();
      for (let i = 0; i < n * 2; i += 1) {
        const rad = i % 2 === 0 ? ro : ri;
        const a = (rot || -Math.PI / 2) + (i * Math.PI) / n;
        const px = Math.cos(a) * rad, py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill();
    };
    switch (kind) {
      case 'star': star(5, r, r * 0.42); break;
      case 'spark': star(4, r * 1.1, r * 0.28); break;
      case 'diamond': ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(r * 0.72, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.72, 0); ctx.closePath(); ctx.stroke(); break;
      case 'cross': ctx.fillRect(-r * 0.28, -r, r * 0.56, r * 2); ctx.fillRect(-r, -r * 0.28, r * 2, r * 0.56); break;
      case 'rune': ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(0, r); ctx.moveTo(0, -r * 0.5); ctx.lineTo(r * 0.7, -r); ctx.moveTo(0, r * 0.4); ctx.lineTo(-r * 0.7, r); ctx.stroke(); break;
      case 'snowflake': for (let k = 0; k < 3; k += 1) { const a = (k * Math.PI) / 3; ctx.beginPath(); ctx.moveTo(-Math.cos(a) * r, -Math.sin(a) * r); ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); ctx.stroke(); } ctx.beginPath(); ctx.arc(0, 0, r * 1.15, 0, TAU); ctx.stroke(); break;
      case 'petal': ctx.beginPath(); ctx.ellipse(0, 0, r * 0.9, r * 0.5, -0.6, 0, TAU); ctx.fill(); break;
      case 'leaf': ctx.beginPath(); ctx.moveTo(-r, r * 0.5); ctx.quadraticCurveTo(0, -r * 1.1, r, -r * 0.5); ctx.quadraticCurveTo(0, r * 0.5, -r, r * 0.5); ctx.fill(); break;
      case 'bubble': ctx.beginPath(); ctx.arc(0, 0, r * 0.82, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.arc(-r * 0.28, -r * 0.28, r * 0.2, 0, TAU); ctx.fill(); break;
      case 'flame': ctx.beginPath(); ctx.moveTo(0, -r); ctx.quadraticCurveTo(r, -r * 0.1, r * 0.55, r * 0.7); ctx.quadraticCurveTo(0, r * 1.15, -r * 0.55, r * 0.7); ctx.quadraticCurveTo(-r, 0, 0, -r); ctx.fill(); break;
      case 'gear': ctx.beginPath(); ctx.arc(0, 0, r * 0.62, 0, TAU); ctx.stroke(); for (let k = 0; k < 8; k += 1) { const a = (k / 8) * TAU; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62); ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); ctx.stroke(); } break;
      case 'circuit': ctx.beginPath(); ctx.moveTo(-r, r * 0.5); ctx.lineTo(-r * 0.2, r * 0.5); ctx.lineTo(-r * 0.2, -r * 0.5); ctx.lineTo(r * 0.7, -r * 0.5); ctx.stroke(); ctx.beginPath(); ctx.arc(-r, r * 0.5, r * 0.24, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(r * 0.7, -r * 0.5, r * 0.24, 0, TAU); ctx.fill(); break;
      case 'sun': ctx.beginPath(); ctx.arc(0, 0, r * 0.55, 0, TAU); ctx.fill(); for (let k = 0; k < 8; k += 1) { const a = (k / 8) * TAU; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8); ctx.lineTo(Math.cos(a) * r * 1.15, Math.sin(a) * r * 1.15); ctx.stroke(); } break;
      case 'heart': ctx.beginPath(); ctx.moveTo(0, r * 0.9); ctx.bezierCurveTo(-r * 1.4, -r * 0.1, -r * 0.55, -r * 1.1, 0, -r * 0.35); ctx.bezierCurveTo(r * 0.55, -r * 1.1, r * 1.4, -r * 0.1, 0, r * 0.9); ctx.fill(); break;
      case 'flower': for (let k = 0; k < 5; k += 1) { const a = (k / 5) * TAU; ctx.beginPath(); ctx.arc(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.42, 0, TAU); ctx.fill(); } break;
      case 'skull': ctx.beginPath(); ctx.arc(0, -r * 0.15, r * 0.72, 0, TAU); ctx.fill(); ctx.fillRect(-r * 0.38, r * 0.25, r * 0.76, r * 0.55); ctx.fillStyle = '#2a1636'; ctx.beginPath(); ctx.arc(-r * 0.28, -r * 0.15, r * 0.2, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(r * 0.28, -r * 0.15, r * 0.2, 0, TAU); ctx.fill(); break;
      case 'cloud': ctx.beginPath(); ctx.arc(-r * 0.45, 0, r * 0.5, Math.PI, TAU); ctx.arc(r * 0.45, 0, r * 0.5, Math.PI, TAU); ctx.lineTo(r * 0.95, r * 0.35); ctx.lineTo(-r * 0.95, r * 0.35); ctx.closePath(); ctx.fill(); break;
      default: break;
    }
    ctx.restore();
  }

  // ---------- public render functions ----------
  function drawShapesFor(ctx, style, pal, shapes, seed) {
    if (style.mode === 'neon') drawNeon(ctx, style, pal, shapes, seed);
    else if (style.mode === 'flat') drawFlat(ctx, style, pal, shapes);
    else drawStandard(ctx, style, pal, shapes, seed);
  }

  function renderPieceCanvas(styleId, sideName, slug, size) {
    const style = STYLES[styleId];
    if (!style) throw new Error(`Unknown art style: ${styleId}`);
    const builder = glyphs[slug];
    if (!builder) throw new Error(`Unknown piece glyph: ${slug}`);
    const pal = style.sides[sideName];
    const seed = hash(`${styleId}|${sideName}|${slug}`);
    const outSize = size || 128;
    const iconShapes = builder();
    const allShapes = iconShapes.concat(pedestal(style, baseWidths[slug] || 46));

    if (style.mode === 'pixel') {
      const low = document.createElement('canvas');
      low.width = 32; low.height = 32;
      const lctx = low.getContext('2d');
      lctx.clearRect(0, 0, 32, 32);
      lctx.save();
      lctx.scale(0.30, 0.30);
      lctx.translate(1.1 / 0.30, 1.5 / 0.30);
      const flatPal = {
        body: pal.body, body2: pal.body2, accent: pal.accent, detail: pal.detail,
        outline: pal.outline, glow: pal.glow, light: pal.light, tex: pal.tex, rim: pal.rim || null,
      };
      const flatStyle = { mode: 'flat', outline: style.outline || 2.0, shadow: 0 };
      drawFlat(lctx, flatStyle, flatPal, allShapes);
      lctx.restore();
      const img = lctx.getImageData(0, 0, 32, 32);
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 96) { d[i] = 0; d[i + 1] = 0; d[i + 2] = 0; d[i + 3] = 0; }
        else d[i + 3] = 255;
      }
      lctx.putImageData(img, 0, 0);
      const out = document.createElement('canvas');
      out.width = outSize; out.height = outSize;
      const octx = out.getContext('2d');
      octx.imageSmoothingEnabled = false;
      octx.clearRect(0, 0, outSize, outSize);
      octx.drawImage(low, 0, 0, outSize, outSize);
      return out;
    }

    const hi = document.createElement('canvas');
    hi.width = 256; hi.height = 256;
    const hctx = hi.getContext('2d');
    hctx.clearRect(0, 0, 256, 256);
    hctx.save();
    hctx.scale(2, 2);
    hctx.translate(VIEW_X, VIEW_Y);
    hctx.scale(VIEW_SCALE, VIEW_SCALE);
    drawShapesFor(hctx, style, pal, allShapes, seed);
    hctx.restore();

    // Small corner motifs give each collection a recognizable extra signature.
    if (style.motif && style.motif !== 'none') {
      const color = pal.accent;
      hctx.save();
      hctx.globalAlpha = 0.92;
      drawMotif(hctx, style.motif, 222, 30, 9.4, color);
      drawMotif(hctx, style.motif, 30, 212, 8.4, color);
      hctx.restore();
    }

    const out = document.createElement('canvas');
    out.width = outSize; out.height = outSize;
    const octx = out.getContext('2d');
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = 'high';
    octx.clearRect(0, 0, outSize, outSize);
    octx.drawImage(hi, 0, 0, 256, 256, 0, 0, outSize, outSize);
    return out;
  }

  function renderPieceDataUrl(styleId, sideName, slug, size) {
    return renderPieceCanvas(styleId, sideName, slug, size || 128).toDataURL('image/png');
  }

  // ---------- posters (one per collection) ----------
  const categoryName = (meta) => {
    const styles = root.OpenboardPieceStyles;
    if (!styles) return '';
    const cat = styles.categories.find((entry) => entry.id === meta.category);
    if (meta.id === 'supplied') return 'Original Artwork';
    return cat ? cat.name : meta.category;
  };
  function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
    const words = String(text || '').split(' ');
    let line = '';
    let lines = 0;
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && line) {
        ctx.fillText(line, x, y + lines * lineHeight);
        lines += 1;
        line = word;
        if (maxLines && lines >= maxLines) return lines;
      } else line = test;
    }
    if (line && (!maxLines || lines < maxLines)) { ctx.fillText(line, x, y + lines * lineHeight); lines += 1; }
    return lines;
  }
  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`Could not load ${src}`));
      img.src = src;
    });
  }
  async function renderPoster(styleId, targetCanvas) {
    const catalog = root.OpenboardPieceStyles;
    const visualStyles = (root.OpenboardVisualStyles || []).slice();
    const fallbackThemes = [{ id: 'meadow', name: 'Meadow', light: '#e8e9d8', dark: '#78965f', frame: '#26342d' }];
    const themes = visualStyles.length ? visualStyles : fallbackThemes;
    const meta = styleId === 'supplied' ? catalog.original : catalog.byId.get(styleId);
    if (!meta) throw new Error(`Unknown collection: ${styleId}`);
    const W = 760, H = 236;
    const canvas = targetCanvas || document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, W, H);
    const matchIds = meta.matchThemes && meta.matchThemes.length ? meta.matchThemes : ['meadow'];
    const boardTheme = themes.find((t) => t.id === matchIds[0]) || themes[0] || fallbackThemes[0];
    const frame = boardTheme.frame || '#26342d';
    const light = boardTheme.light || '#e8e9d8';
    const dark = boardTheme.dark || '#78965f';

    // background and header band
    ctx.fillStyle = '#f5f2ea';
    ctx.fillRect(0, 0, W, H);
    const header = ctx.createLinearGradient(0, 0, W, 46);
    header.addColorStop(0, frame);
    header.addColorStop(1, mix(frame, '#000000', 0.35));
    ctx.fillStyle = header;
    ctx.fillRect(0, 0, W, 46);
    ctx.fillStyle = '#fffdf7';
    ctx.font = '700 21px "Segoe UI", Arial, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(meta.name, 16, 24);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#e7e0cf';
    ctx.font = '600 10px "Segoe UI", Arial, sans-serif';
    ctx.fillText(categoryName(meta).toUpperCase().split('').join('\u2009'), W - 16, 24);

    // mini board: two rows of 12 squares with white and black examples
    const x0 = 68, y0 = 54, cell = 52;
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x0 - 0.5, y0 - 0.5, cell * 12 + 1, cell * 2 + 1);
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < 12; col += 1) {
        ctx.fillStyle = (row + col) % 2 === 0 ? light : dark;
        ctx.fillRect(x0 + col * cell, y0 + row * cell, cell, cell);
      }
    }
    ctx.fillStyle = '#3a382f';
    ctx.font = '700 10px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('WHITE', 12, y0 + cell / 2 + 1);
    ctx.fillText('BLACK', 12, y0 + cell * 1.5 + 1);
    const slugs = catalog.coreSlugs;
    const sides = [['White', 'white'], ['Black', 'black']];
    for (let row = 0; row < 2; row += 1) {
      const [folder, prefix] = sides[row];
      for (let col = 0; col < slugs.length; col += 1) {
        const slug = slugs[col];
        let src;
        const base = (meta.assetBase || `/piece-styles/${styleId}`).replace(/^\./, '');
        src = `${base}/${folder}/${prefix}-${slug}.png`;
        try {
          const img = await loadImage(src);
          const size = 46;
          const px = x0 + col * cell + (cell - size) / 2;
          const py = y0 + row * cell + (cell - size) / 2;
          ctx.drawImage(img, px, py, size, size);
        } catch (error) {
          try {
            const fallback = await loadImage(`/pieces/${folder}/${prefix}-${slug}.png`);
            const size = 46;
            const px = x0 + col * cell + (cell - size) / 2;
            const py = y0 + row * cell + (cell - size) / 2;
            ctx.drawImage(fallback, px, py, size, size);
          } catch (fallbackError) { /* leave square empty if both fail */ }
        }
      }
    }

    // footer text
    ctx.textAlign = 'left';
    ctx.fillStyle = '#3c3a33';
    ctx.font = '600 12px "Segoe UI", Arial, sans-serif';
    wrapText(ctx, meta.description || '', 16, 176, W - 32, 16, 2);
    const themeNames = meta.matchThemes && meta.matchThemes.length
      ? meta.matchThemes.map((id) => {
          const theme = themes.find((t) => t.id === id);
          return theme ? theme.name : id;
        }).slice(0, 5).join(' · ')
      : '';
    ctx.fillStyle = '#6c675c';
    ctx.font = '11px "Segoe UI", Arial, sans-serif';
    const footer = themeNames
      ? `Good with boards: ${themeNames}  ·  48 piece types  ·  96 PNG files  ·  128 × 128`
      : '48 piece types  ·  96 PNG files  ·  128 × 128';
    ctx.fillText(footer, 16, 218);
    return canvas;
  }

  root.PieceArtRenderer = {
    styles: STYLES,
    glyphs,
    pedestal,
    renderPieceCanvas,
    renderPieceDataUrl,
    renderPoster,
  };
})(window);
