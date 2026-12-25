export const BOARD_FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

export function boardCellAt(row, col, orientation = 'white') {
    const flipped = orientation === 'black';
    const rank = flipped ? row + 1 : 8 - row;
    const fileIndex = flipped ? 7 - col : col;
    const square = `${BOARD_FILES[fileIndex]}${rank}`;
    return {
        square,
        isLight: (fileIndex + rank) % 2 === 0,
        fileLabel: row === 7 ? BOARD_FILES[fileIndex] : null,
        rankLabel: col === 0 ? String(rank) : null,
    };
}
