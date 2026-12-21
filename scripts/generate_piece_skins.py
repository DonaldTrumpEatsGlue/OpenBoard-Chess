#!/usr/bin/env python3
"""Generate Openboard's fresh independent piece-skin library.

This script creates a unified 48-piece vector-art family and 50 fully independent
material/color skins. It intentionally does not derive any colors from board themes.
Run: python3 scripts/generate_piece_skins.py
"""
from __future__ import annotations

import json
import math
import os
import re
import shutil
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import cairosvg
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
PIECE_SLUGS = [
    'king', 'queen', 'rook', 'bishop', 'knight', 'pawn',
    'archbishop', 'chancellor', 'paladin', 'star', 'dragon', 'pegasus',
    'camel', 'elephant', 'unicorn', 'griffin', 'lion', 'hound', 'ram',
    'centaur', 'catapult', 'cannon', 'automaton', 'clocktower', 'bastion',
    'ship', 'anvil', 'chariot', 'clocktower_alt', 'ballista', 'spearpawn',
    'witch', 'halberdier', 'astral_globe', 'archer', 'jester', 'noble',
    'angel', 'phoenix', 'serpent', 'grim_reaper', 'monk', 'viking',
    'sea_serpent', 'valkyrie', 'samurai', 'gargoyle', 'templar',
]
CORE_SLUGS = ['king', 'queen', 'rook', 'bishop', 'knight', 'pawn']

# id, display name, category, material, white fill, white shade, white edge,
# black fill, black shade, black edge, highlight/accent.
SKINS = [
    ('porcelain-regent', 'Porcelain Regent', 'Metal & Alloy', 'ceramic', '#F6F0E5', '#D7C9B0', '#78664F', '#45505E', '#222B37', '#151C26', '#C9A35D'),
    ('sterling-atelier', 'Sterling Atelier', 'Metal & Alloy', 'metal', '#F4F6F7', '#CBD3D9', '#66727C', '#596672', '#283541', '#17212B', '#C1CED8'),
    ('rosewood-reserve', 'Rosewood Reserve', 'Metal & Alloy', 'wood', '#F0E1D2', '#D2B49A', '#785440', '#563A36', '#291E20', '#181417', '#C18B65'),
    ('champagne-crest', 'Champagne Crest', 'Metal & Alloy', 'metal', '#FFF2D7', '#E0C99A', '#927447', '#655337', '#35291C', '#21190F', '#D8B76A'),
    ('cobalt-inlay', 'Cobalt Inlay', 'Metal & Alloy', 'enamel', '#E9F0FA', '#B9CDE7', '#536D95', '#284E83', '#14294D', '#0D1A34', '#82B7EC'),
    ('garnet-velvet', 'Garnet Velvet', 'Metal & Alloy', 'enamel', '#F5E7E5', '#DAB7B7', '#855B62', '#713546', '#3D1B2B', '#24101B', '#D08A94'),
    ('verdigris-relic', 'Verdigris Relic', 'Metal & Alloy', 'metal', '#E7EEE4', '#B8C8B5', '#607A69', '#365B51', '#1A332F', '#0D1F1D', '#8DBBA6'),
    ('moonstone-glaze', 'Moonstone Glaze', 'Metal & Alloy', 'glass', '#F5F1FA', '#D0C9DE', '#786E8D', '#54506F', '#29263C', '#191626', '#B9B1E4'),
    ('amber-lacquer', 'Amber Lacquer', 'Metal & Alloy', 'lacquer', '#F9EBD0', '#DCC08A', '#88643C', '#76502B', '#3C2618', '#25170F', '#E2AC51'),
    ('platinum-circuit', 'Platinum Circuit', 'Metal & Alloy', 'metal', '#EFF3F4', '#C4D0D5', '#596B76', '#3B505F', '#182A39', '#0D1925', '#77C8D6'),

    ('obsidian-alloy', 'Obsidian Alloy', 'Stone & Crystal', 'stone', '#E9E8E8', '#B9B8BD', '#54535D', '#292B35', '#11131C', '#080A11', '#B6A6CB'),
    ('copper-filigree', 'Copper Filigree', 'Stone & Crystal', 'metal', '#F4E5D7', '#D6B49A', '#885F48', '#6C3F30', '#351D19', '#21110F', '#D58E62'),
    ('celadon-court', 'Celadon Court', 'Stone & Crystal', 'ceramic', '#EAF2E9', '#C4D6C1', '#617E69', '#456F5E', '#203D35', '#10251F', '#9DC6A1'),
    ('ruby-enamel', 'Ruby Enamel', 'Stone & Crystal', 'enamel', '#F7E6E3', '#DDB7B7', '#91545D', '#812D42', '#421526', '#290B17', '#E28A91'),
    ('opal-sheen', 'Opal Sheen', 'Stone & Crystal', 'glass', '#F3F0F7', '#CFC7E2', '#74658C', '#4E5273', '#24283F', '#111626', '#A8C5E5'),
    ('graphite-satin', 'Graphite Satin', 'Stone & Crystal', 'metal', '#E7E9EB', '#B9C0C8', '#5C6876', '#38414C', '#19212B', '#0C1119', '#A9B4C0'),
    ('brass-mechanica', 'Brass Mechanica', 'Stone & Crystal', 'metal', '#F5E9C8', '#D5BD83', '#8B6D35', '#65502B', '#352715', '#20170B', '#E1B84F'),
    ('violet-glass', 'Violet Glass', 'Stone & Crystal', 'glass', '#F0E8F7', '#C8B8DF', '#78618F', '#59417B', '#2B1D45', '#190F2D', '#C2A0F0'),
    ('arctic-titanium', 'Arctic Titanium', 'Stone & Crystal', 'metal', '#F1F5F6', '#CAD9DF', '#617B86', '#3D6576', '#183744', '#0B202B', '#9BD9E7'),
    ('pearl-mosaic', 'Pearl Mosaic', 'Stone & Crystal', 'ceramic', '#FBF2E5', '#DCCEB7', '#86745C', '#5B6272', '#2D3544', '#18202D', '#E3C6A0'),

    ('mahogany-crown', 'Mahogany Crown', 'Lacquer & Wood', 'wood', '#F2E2CF', '#D5B89A', '#805A3D', '#5C382C', '#2D1A18', '#190E0D', '#C58C5E'),
    ('jadeite-carving', 'Jadeite Carving', 'Lacquer & Wood', 'stone', '#E9F0E4', '#C1D0B4', '#61775C', '#276052', '#10382F', '#08231D', '#A2C88A'),
    ('azure-porcelain', 'Azure Porcelain', 'Lacquer & Wood', 'ceramic', '#EDF4FA', '#C1D7E8', '#5D7896', '#315E8B', '#18314F', '#0C1D32', '#7BB3DD'),
    ('smoky-quartz', 'Smoky Quartz', 'Lacquer & Wood', 'stone', '#EEE8E3', '#C7B9AE', '#77675E', '#55505A', '#28262F', '#17151D', '#BCA5A1'),
    ('coral-enamel', 'Coral Enamel', 'Lacquer & Wood', 'enamel', '#F8E8DE', '#E0BFB1', '#99695F', '#9A5660', '#512A35', '#321721', '#E9A48F'),
    ('bronze-patina', 'Bronze Patina', 'Lacquer & Wood', 'metal', '#F0E7D6', '#CCBEA1', '#7E7254', '#5B5640', '#2B2B22', '#171812', '#B4A36C'),
    ('amethyst-veil', 'Amethyst Veil', 'Lacquer & Wood', 'glass', '#F0EAF6', '#D1C2E1', '#7D6895', '#563F78', '#2B1D43', '#180E2A', '#C6A7E6'),
    ('carbon-weave', 'Carbon Weave', 'Lacquer & Wood', 'metal', '#E9EDF0', '#C0C9D0', '#5A6873', '#343D49', '#171F28', '#0A1119', '#8EA4B5'),
    ('solar-brass', 'Solar Brass', 'Lacquer & Wood', 'metal', '#F8EDCF', '#DCC68F', '#8E713B', '#715322', '#3A2711', '#241605', '#EBC45A'),
    ('glacier-chrome', 'Glacier Chrome', 'Lacquer & Wood', 'glass', '#EFF7F8', '#C5DEE3', '#5B8590', '#356C7A', '#173A48', '#0A222E', '#A0E1EA'),

    ('ivory-damascus', 'Ivory Damascus', 'Ceramic & Enamel', 'metal', '#F8F0DE', '#D7C6A1', '#89764E', '#4A4A4B', '#25272B', '#141619', '#D7B96E'),
    ('peacock-alloy', 'Peacock Alloy', 'Ceramic & Enamel', 'metal', '#E6F1EC', '#B8D1C8', '#537F79', '#255C67', '#12313B', '#091C25', '#65BCC0'),
    ('scarlet-lacquer', 'Scarlet Lacquer', 'Ceramic & Enamel', 'lacquer', '#F8E9E1', '#DDBBAA', '#8C5B4C', '#8D3040', '#471523', '#2A0A15', '#E58A69'),
    ('moss-agate', 'Moss Agate', 'Ceramic & Enamel', 'stone', '#E9EEDC', '#C3CFAD', '#71805A', '#41543B', '#1E2D20', '#0D1A11', '#A5B975'),
    ('crystal-prism', 'Crystal Prism', 'Ceramic & Enamel', 'glass', '#F0F5FB', '#C6D3EA', '#637B9B', '#3D4D79', '#1E2749', '#10152C', '#9FBFF6'),
    ('sepia-wood', 'Sepia Wood', 'Ceramic & Enamel', 'wood', '#F0E3CE', '#D3BDA0', '#80674D', '#594333', '#30251B', '#1B120C', '#BE9361'),
    ('rose-gold', 'Rose Gold', 'Ceramic & Enamel', 'metal', '#F8E9E3', '#E2C1B7', '#936C65', '#6E464A', '#39232B', '#23131B', '#D9A18D'),
    ('deep-sapphire', 'Deep Sapphire', 'Ceramic & Enamel', 'enamel', '#E6EEF9', '#B5CAE6', '#546F9C', '#21487E', '#102546', '#08162E', '#7EABED'),
    ('frosted-platinum', 'Frosted Platinum', 'Ceramic & Enamel', 'metal', '#F4F6F7', '#D1DADF', '#70818B', '#596B76', '#2B3B47', '#182630', '#B6D5E0'),
    ('onyx-filigree', 'Onyx Filigree', 'Ceramic & Enamel', 'lacquer', '#ECE9E4', '#C8BFB3', '#756C60', '#272A31', '#10131A', '#06080D', '#D1AF71'),

    ('lavender-silk', 'Lavender Silk', 'Modern & Art', 'lacquer', '#F1EAF7', '#D0C1E0', '#76658A', '#57446E', '#2A203C', '#181025', '#C7A2E9'),
    ('copper-ember', 'Copper Ember', 'Modern & Art', 'metal', '#F4E3D7', '#D8B29B', '#875B43', '#7A3829', '#3D1A16', '#230D0B', '#E49A62'),
    ('lapis-ceramic', 'Lapis Ceramic', 'Modern & Art', 'ceramic', '#E8EFF8', '#BBCDE4', '#5E7391', '#2D4F7A', '#162A49', '#0A1930', '#9BAFDE'),
    ('sandstone-relic', 'Sandstone Relic', 'Modern & Art', 'stone', '#F2E7D2', '#D8C29F', '#8A704D', '#806445', '#40301F', '#261A10', '#D5AC6A'),
    ('emerald-cut', 'Emerald Cut', 'Modern & Art', 'glass', '#E6F1E9', '#B9D8C6', '#557F68', '#276747', '#103825', '#071F15', '#8FD7A5'),
    ('neon-circuit', 'Neon Circuit', 'Modern & Art', 'neon', '#E9F5F8', '#B9DDE5', '#527F93', '#1F455A', '#0B1E2A', '#050F18', '#58E0DA'),
    ('antique-pewter', 'Antique Pewter', 'Modern & Art', 'metal', '#EAE9E4', '#C4C0B5', '#777367', '#4C5155', '#252C31', '#11171C', '#B4AA93'),
    ('silver-birch', 'Silver Birch', 'Modern & Art', 'wood', '#F4F1E9', '#D6D0C1', '#777363', '#535B56', '#29332F', '#18211D', '#BEC7B9'),
    ('obsidian-pearl', 'Obsidian Pearl', 'Modern & Art', 'glass', '#F2F0EC', '#C9C5C0', '#706D70', '#252B3C', '#101724', '#070C15', '#B7B9DB'),
    ('imperial-cinnabar', 'Imperial Cinnabar', 'Modern & Art', 'lacquer', '#F4E5D8', '#D5B39A', '#8C5D43', '#70293B', '#371320', '#210A14', '#D9AA58'),
]

DESCRIPTIONS = {
    'metal': 'A polished metal finish with engraved bevels and bright edge highlights.',
    'glass': 'A luminous glass finish with crisp facets and small light-catching details.',
    'wood': 'A hand-finished wood look with warm grain lines and carved trim.',
    'stone': 'A cut-stone finish with mineral veins and sculpted edges.',
    'ceramic': 'A smooth glazed ceramic finish with refined inset details.',
    'enamel': 'A richly colored enamel finish with glossy accents and precise trim.',
    'lacquer': 'A deep lacquer finish with layered gloss and elegant ornamental bands.',
    'neon': 'A modern luminous finish with bright circuit-inspired accent lines.',
}

# Special piece symbols and replacement classes are read from the source piece
# definitions so each variant keeps a distinct insignia while rules remain intact.
def read_piece_definitions() -> dict[str, dict[str, str]]:
    source = (ROOT / 'src' / 'preset-pieces.js').read_text(encoding='utf-8')
    found: dict[str, dict[str, str]] = {}
    pattern = re.compile(
        r"slug:\s*'([^']+)'\s*,\s*name:\s*'([^']+)'\s*,\s*symbol:\s*'([^']+)'\s*,\s*replaces:\s*'([^']+)'",
        re.MULTILINE,
    )
    for slug, name, symbol, replaces in pattern.findall(source):
        found[slug] = {'name': name, 'symbol': symbol, 'replaces': replaces}
    # Core types remain supported even if a future source definition omits a field.
    defaults = {
        'king': ('King', 'K', 'q'), 'queen': ('Queen', 'Q', 'q'),
        'rook': ('Rook', 'R', 'r'), 'bishop': ('Bishop', 'B', 'b'),
        'knight': ('Knight', 'N', 'n'), 'pawn': ('Pawn', 'P', 'p'),
    }
    for slug, (name, symbol, replaces) in defaults.items():
        found.setdefault(slug, {'name': name, 'symbol': symbol, 'replaces': replaces})
    missing = [slug for slug in PIECE_SLUGS if slug not in found]
    if missing:
        raise RuntimeError(f'Could not read preset piece definitions for: {missing}')
    return found


def archetype(slug: str, definition: dict[str, str]) -> str:
    if slug == 'king':
        return 'king'
    if slug == 'queen':
        return 'queen'
    return {'q': 'queen', 'r': 'rook', 'b': 'bishop', 'n': 'knight', 'p': 'pawn'}.get(definition['replaces'], 'pawn')


def svg_piece(slug: str, side: str, skin: dict, definition: dict[str, str], is_default: bool = False) -> str:
    if side == 'White':
        body, shade, edge = skin['white'], skin['whiteShade'], skin['whiteEdge']
        highlight = skin.get('whiteHighlight', '#FFFFFF')
    else:
        body, shade, edge = skin['black'], skin['blackShade'], skin['blackEdge']
        highlight = skin.get('blackHighlight', '#DDE7F0')
    accent = skin['accent']
    kind = skin['material']
    piece_type = archetype(slug, definition)
    symbol = definition.get('symbol', slug[:1].upper())
    # Keep the insignia compact; it gives the 42 variant pieces their own identity.
    is_core = slug in CORE_SLUGS
    emblem = '' if is_core else f'''<g transform="translate(64 87)">
      <circle r="8.2" fill="url(#accent)" stroke="{edge}" stroke-width="1.8"/>
      <circle r="5.8" fill="none" stroke="{highlight}" stroke-width="0.7" opacity=".8"/>
      <text x="0" y="2.55" text-anchor="middle" font-family="DejaVu Sans, sans-serif" font-size="7.1" font-weight="700" fill="{edge}">{symbol}</text>
    </g>'''

    if piece_type == 'king':
        body_shape = r'''M45 103 L49 79 Q50 71 57 67 L57 48 L71 48 L71 67 Q78 71 79 79 L83 103 Z'''
        top = '''<path d="M61 14 H67 V25 H78 V31 H67 V42 H61 V31 H50 V25 H61 Z" fill="url(#accent)" stroke="url(#edge)" stroke-width="2" stroke-linejoin="round"/>
          <path d="M59 46 Q64 40 69 46" fill="none" stroke="url(#highlight)" stroke-width="2" stroke-linecap="round"/>'''
        detail = '''<path d="M56 55 V64 M72 55 V64" stroke="url(#highlight)" stroke-width="1.5" opacity=".85"/>'''
    elif piece_type == 'queen':
        body_shape = r'''M44 103 L49 78 Q52 70 57 67 L57 49 L71 49 L71 67 Q77 70 80 78 L84 103 Z'''
        top = '''<path d="M48 45 L45 27 L56 35 L64 19 L72 35 L83 27 L80 45 Z" fill="url(#accent)" stroke="url(#edge)" stroke-width="2" stroke-linejoin="round"/>
          <circle cx="45" cy="25" r="3.2" fill="url(#highlight)"/><circle cx="64" cy="17" r="3.8" fill="url(#highlight)"/><circle cx="83" cy="25" r="3.2" fill="url(#highlight)"/>'''
        detail = '''<path d="M53 54 Q64 61 75 54" fill="none" stroke="url(#highlight)" stroke-width="1.8"/>'''
    elif piece_type == 'rook':
        body_shape = r'''M42 103 L43 43 L51 43 L51 33 L58 33 L58 43 L70 43 L70 33 L77 33 L77 43 L85 43 L86 103 Z'''
        top = '''<path d="M42 44 V25 H53 V33 H59 V24 H70 V33 H76 V25 H86 V44 Z" fill="url(#accent)" stroke="url(#edge)" stroke-width="2" stroke-linejoin="round"/>'''
        detail = '''<path d="M52 57 H76 M50 67 H78 M49 78 H79" stroke="url(#highlight)" stroke-width="1.6" opacity=".85"/>'''
    elif piece_type == 'bishop':
        body_shape = r'''M43 103 L50 78 Q44 67 45 53 Q46 34 64 20 Q82 34 83 53 Q84 67 78 78 L85 103 Z'''
        top = '''<path d="M64 16 L73 29 L64 40 L55 29 Z" fill="url(#accent)" stroke="url(#edge)" stroke-width="1.7"/>
          <path d="M71 35 L57 58" stroke="url(#edge)" stroke-width="4" stroke-linecap="round"/>
          <path d="M69 35 L58 55" stroke="url(#highlight)" stroke-width="1.2" stroke-linecap="round"/>'''
        detail = '''<path d="M52 72 Q64 79 76 72" fill="none" stroke="url(#highlight)" stroke-width="1.7"/>'''
    elif piece_type == 'knight':
        body_shape = r'''M42 103 L47 84 Q51 77 48 69 L39 56 L45 42 L56 45 L65 35 L80 43 L84 57 L76 68 L72 82 L83 103 Z'''
        top = '''<path d="M45 45 L44 25 L57 38 L66 30 L83 42 L75 49 L60 48 L53 56 Z" fill="url(#accent)" stroke="url(#edge)" stroke-width="2" stroke-linejoin="round"/>
          <path d="M78 49 Q88 55 77 63" fill="none" stroke="url(#highlight)" stroke-width="2" stroke-linecap="round"/>
          <circle cx="69" cy="46" r="2.2" fill="url(#highlight)"/>'''
        detail = '''<path d="M52 60 Q60 69 73 62 M51 70 L58 79" fill="none" stroke="url(#highlight)" stroke-width="1.5" opacity=".9"/>'''
    else:  # pawn
        body_shape = r'''M43 103 L48 84 Q51 77 57 74 L57 62 Q46 56 46 44 Q46 28 64 27 Q82 28 82 44 Q82 56 71 62 L71 74 Q77 77 80 84 L85 103 Z'''
        top = '''<circle cx="64" cy="43" r="14.8" fill="url(#accent)" stroke="url(#edge)" stroke-width="2"/>
          <path d="M56 40 Q64 32 72 40" fill="none" stroke="url(#highlight)" stroke-width="2.2" stroke-linecap="round"/>'''
        detail = '''<path d="M53 82 Q64 88 75 82" fill="none" stroke="url(#highlight)" stroke-width="1.7"/>'''

    if kind == 'wood':
        texture = '''<path d="M48 73 Q62 69 77 74 M45 80 Q63 76 80 81 M42 92 Q63 87 84 92" fill="none" stroke="url(#accent)" stroke-width="1.2" opacity=".58"/>
          <path d="M51 76 Q61 73 75 77" fill="none" stroke="url(#highlight)" stroke-width=".8" opacity=".7"/>'''
    elif kind == 'stone':
        texture = '''<path d="M49 57 L56 62 L51 68 M71 76 L65 82 L75 87 M48 93 L57 96" fill="none" stroke="url(#accent)" stroke-width="1.5" opacity=".65"/>'''
    elif kind == 'glass':
        texture = '''<path d="M47 56 L51 60 L47 64 L43 60 Z M80 71 L84 75 L80 79 L76 75 Z" fill="url(#highlight)" opacity=".8"/>
          <path d="M64 72 L66 77 L71 79 L66 81 L64 86 L62 81 L57 79 L62 77 Z" fill="url(#accent)" opacity=".65"/>'''
    elif kind == 'neon':
        texture = '''<path d="M47 65 H55 L59 71 H69 L73 65 H81 M48 93 H59 L64 98 L69 93 H80" fill="none" stroke="url(#accent)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'''
    elif kind == 'metal':
        texture = '''<path d="M49 76 H79 M46 88 H82 M51 96 H77" fill="none" stroke="url(#highlight)" stroke-width="1" opacity=".6"/>'''
    elif kind == 'enamel':
        texture = '''<circle cx="51" cy="77" r="1.6" fill="url(#highlight)"/><circle cx="77" cy="77" r="1.6" fill="url(#highlight)"/>
          <circle cx="53" cy="94" r="1.5" fill="url(#accent)"/><circle cx="75" cy="94" r="1.5" fill="url(#accent)"/>'''
    else:  # ceramic / lacquer
        texture = '''<path d="M51 75 Q64 81 77 75 M48 94 Q64 100 80 94" fill="none" stroke="url(#accent)" stroke-width="1.4" opacity=".68"/>'''

    # Use a distinctive top crest for the 42 non-standard pieces, so custom variants
    # remain individually identifiable while sharing the new sculpted visual language.
    special_crest = ''
    if not is_core:
        special_crest = f'''<g transform="translate(64 13)">
          <path d="M-5 0 L0 -5 L5 0 L0 5 Z" fill="url(#accent)" stroke="url(#edge)" stroke-width="1" opacity=".9"/>
        </g>'''

    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
      <defs>
        <linearGradient id="body" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{highlight}"/><stop offset=".34" stop-color="{body}"/><stop offset=".72" stop-color="{body}"/><stop offset="1" stop-color="{shade}"/></linearGradient>
        <linearGradient id="base" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{body}"/><stop offset="1" stop-color="{shade}"/></linearGradient>
        <linearGradient id="accent" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{skin['accent']}"/><stop offset="1" stop-color="{shade}"/></linearGradient>
        <linearGradient id="edge" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{edge}"/><stop offset="1" stop-color="{shade}"/></linearGradient>
        <linearGradient id="highlight" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{highlight}"/><stop offset="1" stop-color="{body}"/></linearGradient>
      </defs>
      <ellipse cx="64" cy="121" rx="34" ry="4.4" fill="#000000" opacity=".22"/>
      <path d="M31 109 Q64 101 97 109 L102 120 Q64 130 26 120 Z" fill="url(#base)" stroke="url(#edge)" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M35 111 Q64 105 93 111" fill="none" stroke="url(#accent)" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M38 101 Q64 96 90 101 L95 110 Q64 117 33 110 Z" fill="url(#body)" stroke="url(#edge)" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M43 100 Q64 105 85 100" fill="none" stroke="url(#highlight)" stroke-width="1.5" opacity=".9"/>
      <path d="{body_shape}" fill="url(#body)" stroke="url(#edge)" stroke-width="3" stroke-linejoin="round"/>
      <path d="M50 98 Q46 91 51 82" fill="none" stroke="url(#highlight)" stroke-width="2" stroke-linecap="round" opacity=".8"/>
      {texture}
      {detail}
      {top}
      {special_crest}
      {emblem}
      <path d="M43 106 Q64 112 85 106" fill="none" stroke="url(#accent)" stroke-width="1.7" opacity=".9"/>
      <circle cx="37" cy="115" r="1.5" fill="url(#accent)"/><circle cx="91" cy="115" r="1.5" fill="url(#accent)"/>
    </svg>'''


def _render_png_task(task):
    path_string, svg, size = task
    path = Path(path_string)
    path.parent.mkdir(parents=True, exist_ok=True)
    cairosvg.svg2png(bytestring=svg.encode('utf-8'), write_to=str(path), output_width=size, output_height=size)
    return 1

def render_png_tasks(tasks):
    # SVG rendering is CPU-bound; parallel workers make the 4,800-asset batch practical.
    with ProcessPoolExecutor(max_workers=min(8, (os.cpu_count() or 4))) as pool:
        count = 0
        for rendered in pool.map(_render_png_task, tasks, chunksize=24):
            count += rendered
    return count


def palette_to_js(skins: list[dict]) -> str:
    skin_js = json.dumps(skins, ensure_ascii=False, indent=4)
    return f'''// Independent piece-skin catalogue. Board themes are intentionally separate.
(function (root) {{
  const pieceSlugs = {json.dumps(PIECE_SLUGS, indent=4)};
  const coreSlugs = {json.dumps(CORE_SLUGS, indent=4)};
  const categories = [
    {{ id: 'metal-alloy', name: 'Metal & Alloy' }},
    {{ id: 'stone-crystal', name: 'Stone & Crystal' }},
    {{ id: 'lacquer-wood', name: 'Lacquer & Wood' }},
    {{ id: 'ceramic-enamel', name: 'Ceramic & Enamel' }},
    {{ id: 'modern-art', name: 'Modern & Art' }},
  ];
  const definitions = {skin_js};
  const collections = definitions.map((skin) => ({{
    ...skin,
    kind: 'complete',
    source: 'fresh-vector-skin',
    pieces: pieceSlugs.slice(),
    assetBase: `./piece-skins/${{skin.id}}`,
    preview: `./piece-skins/previews/${{skin.id}}.png`,
    matchThemes: [],
  }}));
  const byId = new Map(collections.map((skin) => [skin.id, skin]));
  const original = {{
    id: 'supplied',
    name: 'Fresh Classic Pieces',
    category: 'original',
    description: 'The new Openboard sculpted set: clean ivory and graphite pieces with restrained brass trim.',
    kind: 'complete',
    source: 'fresh-default',
    pieces: pieceSlugs.slice(),
    assetBase: './pieces',
    preview: './piece-skins/previews/default.png',
  }};
  const api = {{
    version: 3, pieceSlugs, coreSlugs, categories, collections, byId,
    autoMap: {{}}, original,
    defaultCollectionId: 'supplied', autoCollectionId: null,
    getCollection(id) {{ return byId.get(id) || null; }},
    resolve(selectedId) {{
      if (!selectedId || selectedId === 'supplied' || selectedId === 'auto') return original;
      return byId.get(selectedId) || null;
    }},
    previewFor(style) {{ return style?.preview || original.preview; }},
  }};
  root.OpenboardPieceStyles = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
}})(typeof window !== 'undefined' ? window : globalThis);
'''


def make_preview(preview_path: Path, skin: dict | None, definitions: dict[str, dict[str, str]]):
    # Compose from the generated output PNGs; do not rerender assets for previews.
    width, height = 760, 270
    canvas = Image.new('RGBA', (width, height), (17, 23, 31, 255))
    draw = ImageDraw.Draw(canvas)
    try:
        title_font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 19)
        label_font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 13)
    except OSError:
        title_font = ImageFont.load_default()
        label_font = ImageFont.load_default()
    title = 'FRESH CLASSIC' if skin is None else skin['name'].upper()
    draw.text((24, 16), title, font=title_font, fill=(239, 231, 211, 255))
    draw.text((24, 42), 'Independent piece skin · White and Black', font=label_font, fill=(163, 177, 190, 255))
    slugs = ['king', 'queen', 'knight', 'rook']
    positions = [(52, 76), (225, 76), (398, 76), (571, 76)]
    base = ROOT / 'pieces' if skin is None else ROOT / 'piece-skins' / skin['id']
    for slug, (x, y) in zip(slugs, positions):
        for side, offset in [('White', 0), ('Black', 74)]:
            source = base / side / f'{side.lower()}-{slug}.png'
            img = Image.open(source).convert('RGBA').resize((80, 80), Image.Resampling.LANCZOS)
            canvas.alpha_composite(img, (x + 31, y + offset))
        label = slug.capitalize()
        box = draw.textbbox((0, 0), label, font=label_font)
        label_w = box[2] - box[0]
        draw.text((x + 70 - label_w / 2, 235), label, font=label_font, fill=(214, 222, 228, 255))
    preview_path.parent.mkdir(parents=True, exist_ok=True)
    canvas.convert('RGB').save(preview_path, quality=92)


def main():
    definitions = read_piece_definitions()
    if len(PIECE_SLUGS) != 48 or len(SKINS) != 50:
        raise RuntimeError('Expected exactly 48 piece types and 50 piece skins.')
    if len({item[0] for item in SKINS}) != 50:
        raise RuntimeError('Piece skin IDs must be unique.')

    # Remove every old custom skin collection and duplicated staging folder.
    # Keep the new output folder on reruns; existing generated files are reused.
    for old in [ROOT / 'piece-styles', ROOT / 'openboard_new_piece_skins', ROOT / 'pieces' / 'themes']:
        if old.exists():
            shutil.rmtree(old)
    (ROOT / 'piece-skins' / 'previews').mkdir(parents=True, exist_ok=True)
    for side_dir in [ROOT / 'pieces' / 'White', ROOT / 'pieces' / 'Black']:
        side_dir.mkdir(parents=True, exist_ok=True)

    skins: list[dict] = []
    for raw in SKINS:
        sid, name, category, material, w, ws, we, b, bs, be, accent = raw
        skin = {
            'id': sid,
            'name': name,
            'category': {
                'Metal & Alloy': 'metal-alloy',
                'Stone & Crystal': 'stone-crystal',
                'Lacquer & Wood': 'lacquer-wood',
                'Ceramic & Enamel': 'ceramic-enamel',
                'Modern & Art': 'modern-art',
            }[category],
            'categoryName': category,
            'material': material,
            'white': w,
            'whiteShade': ws,
            'whiteEdge': we,
            'whiteHighlight': '#FFFDF8' if material in ['ceramic', 'enamel', 'glass'] else '#F4F5F6',
            'black': b,
            'blackShade': bs,
            'blackEdge': be,
            'blackHighlight': '#E7EEF2' if material in ['metal', 'glass', 'neon'] else '#D7D9D5',
            'accent': accent,
            'description': DESCRIPTIONS[material],
        }
        skins.append(skin)

    default_skin = {
        'white': '#F4EBDD', 'whiteShade': '#CDBD9F', 'whiteEdge': '#74634C',
        'whiteHighlight': '#FFFDF7', 'black': '#35404D', 'blackShade': '#171F2A',
        'blackEdge': '#0C121B', 'blackHighlight': '#A9B7C5', 'accent': '#C49A54', 'material': 'ceramic'
    }
    tasks = []
    for slug in PIECE_SLUGS:
        for side in ['White', 'Black']:
            svg = svg_piece(slug, side, default_skin, definitions[slug], is_default=True)
            output_path = ROOT / 'pieces' / side / f'{side.lower()}-{slug}.png'
            if not output_path.exists():
                tasks.append((str(output_path), svg, 128))

    for skin in skins:
        for slug in PIECE_SLUGS:
            for side in ['White', 'Black']:
                svg = svg_piece(slug, side, skin, definitions[slug])
                output_path = ROOT / 'piece-skins' / skin['id'] / side / f'{side.lower()}-{slug}.png'
                if not output_path.exists():
                    tasks.append((str(output_path), svg, 128))
    total_rendered = render_png_tasks(tasks)
    for skin in skins:
        make_preview(ROOT / 'piece-skins' / 'previews' / f"{skin['id']}.png", skin, definitions)
    make_preview(ROOT / 'piece-skins' / 'previews' / 'default.png', None, definitions)
    (ROOT / 'src' / 'piece-styles.js').write_text(palette_to_js(skins), encoding='utf-8')

    catalog = {
        'version': 3,
        'generated_by': 'scripts/generate_piece_skins.py',
        'separation': 'Piece skins are independent of the 50 board themes.',
        'piece_type_count': len(PIECE_SLUGS),
        'side_count': 2,
        'skin_count': len(skins),
        'assets_per_skin': len(PIECE_SLUGS) * 2,
        'piece_slugs': PIECE_SLUGS,
        'categories': sorted({s['categoryName'] for s in skins}),
        'skins': [{k: s[k] for k in ['id', 'name', 'categoryName', 'material', 'description']} for s in skins],
    }
    (ROOT / 'piece-skins' / 'catalog.json').write_text(json.dumps(catalog, indent=2), encoding='utf-8')
    readme = '''# Openboard Piece Skins v3\n\nThis folder contains **50 new piece skins**, independent from the 50 board themes.\nEach skin contains 48 piece designs for White and Black (96 transparent PNGs per skin).\nThe artwork is regenerated from a single, consistent vector family; old overlapping skin\ncollections and staging assets have been removed. The underlying chess-variant rules and\npiece definitions remain unchanged.\n\nTo regenerate the default pieces, all 4,800 skin images, catalogue, and preview images:\n\n```bash\npython3 scripts/generate_piece_skins.py\n```\n\nThe app uses `src/piece-styles.js` as the browser catalogue and `catalog.json` as a\nhuman-readable inventory.\n'''
    (ROOT / 'piece-skins' / 'README.md').write_text(readme, encoding='utf-8')
    print(f'Generated {len(skins)} skins × {len(PIECE_SLUGS)} pieces × 2 sides = {len(skins)*len(PIECE_SLUGS)*2:,} skin images.')
    print('Generated 96 fresh default piece images, 51 previews, and updated src/piece-styles.js.')


if __name__ == '__main__':
    main()
