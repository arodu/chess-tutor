export const BOARD_THEMES = {
    classic: { light: '#f0d9b5', dark: '#b58863' },
    tournament: { light: '#eeeed2', dark: '#769656' },
    blue: { light: '#dee3e6', dark: '#8ca2ad' },
    slate: { light: '#e2e8f0', dark: '#64748b' },
    highContrast: { light: '#ffffff', dark: '#111111' },
    plum: { light: '#eadfe8', dark: '#8f5f7b' },
};

export const BOARD_THEME_IDS = Object.keys(BOARD_THEMES);

export function getBoardTheme(id) {
    return BOARD_THEMES[id] || BOARD_THEMES.classic;
}

export const PIECE_SETS = [
    'cburnett',
    'merida',
    'chessnut',
    'fantasy',
    'spatial',
    'celtic',
    'kiwen-suwi',
    'firi',
    'totoy',
    'contrast',
    'shapes',
    'papercut',
    'mono',
    'pixel',
];

export function isValidPieceSet(id) {
    return PIECE_SETS.includes(id);
}
