import { Chess } from 'chess.js';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

function center(square, orientation) {
    const fileIdx = FILES.indexOf(square[0]);
    const rank = parseInt(square[1], 10);
    if (orientation === 'black') {
        return { x: 7 - fileIdx + 0.5, y: rank - 1 + 0.5 };
    }
    return { x: fileIdx + 0.5, y: 8 - rank + 0.5 };
}

function loadImage(src) {
    return new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error(`Could not load piece image: ${src}`));
        image.src = src;
    });
}

function drawArrow(ctx, arrow, orientation, cell) {
    if (!arrow || !arrow.from || !arrow.to) return;
    const start = center(arrow.from, orientation);
    const end = center(arrow.to, orientation);
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const headLength = 0.42;
    const headWidth = 0.2;
    const startPad = 0.18;
    const tipPad = 0.08;
    const sx = (start.x + ux * startPad) * cell;
    const sy = (start.y + uy * startPad) * cell;
    const baseX = (end.x - ux * headLength) * cell;
    const baseY = (end.y - uy * headLength) * cell;
    const tipX = (end.x - ux * tipPad) * cell;
    const tipY = (end.y - uy * tipPad) * cell;
    const px = -uy;
    const py = ux;
    const color = arrow.color || '#3b82f6';

    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = Math.max(2, 0.16 * cell);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(baseX, baseY);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(baseX + px * headWidth * cell, baseY + py * headWidth * cell);
    ctx.lineTo(baseX - px * headWidth * cell, baseY - py * headWidth * cell);
    ctx.closePath();
    ctx.fill();

    if (arrow.label) {
        const labelX = (start.x + dx * 0.45) * cell;
        const labelY = (start.y + dy * 0.45) * cell;
        const radius = 0.21 * cell;
        ctx.beginPath();
        ctx.arc(labelX, labelY, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = Math.max(1, 0.035 * cell);
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = `700 ${0.27 * cell}px ui-sans-serif, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(arrow.label), labelX, labelY + 0.01 * cell);
    }
    ctx.restore();
}

export async function renderBoardImage({
    fen,
    orientation = 'white',
    boardTheme,
    pieceSet = 'cburnett',
    baseUrl = '/',
    lastMove = null,
    highlights = [],
    arrows = [],
    size = 1024,
}) {
    if (typeof document === 'undefined') {
        throw new Error('Canvas is not available');
    }

    const chess = new Chess(fen);
    const pieces = [];
    let checkSquare = null;
    const turn = chess.turn();
    for (const row of chess.board()) {
        for (const piece of row) {
            if (!piece) continue;
            pieces.push(piece);
            if (chess.isCheck() && piece.color === turn && piece.type === 'k') {
                checkSquare = piece.square;
            }
        }
    }

    const light = boardTheme?.light || '#f0d9b5';
    const dark = boardTheme?.dark || '#b58863';
    const cell = size / 8;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not create canvas context');

    const highlightSet = new Set(highlights || []);

    for (let r = 0; r < 8; r += 1) {
        for (let c = 0; c < 8; c += 1) {
            const fileIdx = orientation === 'black' ? 7 - c : c;
            const rank = orientation === 'black' ? r + 1 : 8 - r;
            const square = `${FILES[fileIdx]}${rank}`;
            const isLight = (fileIdx + rank) % 2 === 0;
            const x = c * cell;
            const y = r * cell;

            ctx.fillStyle = isLight ? light : dark;
            ctx.fillRect(x, y, cell, cell);

            if (lastMove && (lastMove.from === square || lastMove.to === square)) {
                ctx.fillStyle = 'rgba(253, 224, 71, 0.45)';
                ctx.fillRect(x, y, cell, cell);
            }

            if (highlightSet.has(square)) {
                const inset = Math.max(2, cell * 0.0625);
                ctx.strokeStyle = 'rgba(245, 158, 11, 0.95)';
                ctx.lineWidth = inset;
                ctx.strokeRect(x + inset / 2, y + inset / 2, cell - inset, cell - inset);
            }

            if (checkSquare === square) {
                const gradient = ctx.createRadialGradient(
                    x + cell / 2,
                    y + cell / 2,
                    0,
                    x + cell / 2,
                    y + cell / 2,
                    cell * 0.72,
                );
                gradient.addColorStop(0, 'rgba(239, 68, 68, 0.85)');
                gradient.addColorStop(0.45, 'rgba(239, 68, 68, 0.3)');
                gradient.addColorStop(0.72, 'rgba(239, 68, 68, 0)');
                ctx.fillStyle = gradient;
                ctx.fillRect(x, y, cell, cell);
            }
        }
    }

    const pieceSrc = (piece) =>
        `${baseUrl}pieces/${pieceSet}/${piece.color}${piece.type.toUpperCase()}.svg`;
    const uniqueSources = [...new Set(pieces.map(pieceSrc))];
    const loaded = await Promise.all(uniqueSources.map(loadImage));
    const images = new Map(uniqueSources.map((src, index) => [src, loaded[index]]));

    for (let r = 0; r < 8; r += 1) {
        for (let c = 0; c < 8; c += 1) {
            const fileIdx = orientation === 'black' ? 7 - c : c;
            const rank = orientation === 'black' ? r + 1 : 8 - r;
            const square = `${FILES[fileIdx]}${rank}`;
            const piece = pieces.find((item) => item.square === square);
            if (!piece) continue;
            const image = images.get(pieceSrc(piece));
            if (!image) continue;
            const pieceSize = cell * 0.88;
            const x = c * cell + (cell - pieceSize) / 2;
            const y = r * cell + (cell - pieceSize) / 2;
            ctx.save();
            ctx.shadowColor = piece.color === 'w' ? 'rgba(0, 0, 0, 0.45)' : 'rgba(255, 255, 255, 0.16)';
            ctx.shadowBlur = cell * 0.03;
            ctx.shadowOffsetY = cell * 0.015;
            ctx.drawImage(image, x, y, pieceSize, pieceSize);
            ctx.restore();
        }
    }

    ctx.save();
    ctx.font = `600 ${Math.max(10, cell * 0.14)}px ui-sans-serif, system-ui, sans-serif`;
    for (let r = 0; r < 8; r += 1) {
        for (let c = 0; c < 8; c += 1) {
            const fileIdx = orientation === 'black' ? 7 - c : c;
            const rank = orientation === 'black' ? r + 1 : 8 - r;
            const isLight = (fileIdx + rank) % 2 === 0;
            const x = c * cell;
            const y = r * cell;
            const color = isLight ? 'rgba(120, 53, 15, 0.7)' : 'rgba(254, 243, 199, 0.8)';
            ctx.fillStyle = color;

            const showFile = orientation === 'black' ? r === 0 : r === 7;
            const showRank = orientation === 'black' ? c === 7 : c === 0;
            if (showFile) {
                ctx.textAlign = 'right';
                ctx.textBaseline = 'bottom';
                ctx.fillText(FILES[fileIdx], x + cell - cell * 0.07, y + cell - cell * 0.05);
            }
            if (showRank) {
                ctx.textAlign = 'left';
                ctx.textBaseline = 'top';
                ctx.fillText(String(rank), x + cell * 0.07, y + cell * 0.05);
            }
        }
    }
    ctx.restore();

    for (const arrow of arrows || []) {
        drawArrow(ctx, arrow, orientation, cell);
    }

    return new Promise((resolve, reject) => {
        canvas.toBlob((blob) => {
            if (blob) resolve(blob);
            else reject(new Error('Could not create PNG'));
        }, 'image/png');
    });
}
