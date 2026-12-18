import { Chess } from 'chess.js';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const FONT_FAMILY = 'ui-sans-serif, system-ui, sans-serif';
const EXPORT_BACKGROUND = '#0f172a';
const BAND_BACKGROUND = '#1e293b';
const BAND_BORDER = '#334155';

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

function roundRectPath(ctx, x, y, width, height, radius) {
    const r = Math.max(0, Math.min(radius, width / 2, height / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + width, y, x + width, y + height, r);
    ctx.arcTo(x + width, y + height, x, y + height, r);
    ctx.arcTo(x, y + height, x, y, r);
    ctx.arcTo(x, y, x + width, y, r);
    ctx.closePath();
}

function fitText(ctx, text, maxWidth) {
    const value = String(text ?? '');
    if (ctx.measureText(value).width <= maxWidth) return value;
    let trimmed = value;
    while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
        trimmed = trimmed.slice(0, -1);
    }
    return `${trimmed}…`;
}

function sidePalette(color) {
    return color === 'black'
        ? {
              accent: '#a78bfa',
              background: 'rgba(167, 139, 250, 0.16)',
              border: 'rgba(167, 139, 250, 0.4)',
          }
        : {
              accent: '#38bdf8',
              background: 'rgba(56, 189, 248, 0.16)',
              border: 'rgba(56, 189, 248, 0.4)',
          };
}

function badgePalette(tone) {
    if (tone === 'checkmate' || tone === 'turn') {
        return {
            accent: '#4ade80',
            background: 'rgba(34, 197, 94, 0.16)',
            border: 'rgba(34, 197, 94, 0.4)',
        };
    }
    if (tone === 'check') {
        return {
            accent: '#f87171',
            background: 'rgba(239, 68, 68, 0.16)',
            border: 'rgba(239, 68, 68, 0.4)',
        };
    }
    if (tone === 'thinking') {
        return {
            accent: '#c4b5fd',
            background: 'rgba(139, 92, 246, 0.16)',
            border: 'rgba(139, 92, 246, 0.4)',
        };
    }
    return {
        accent: '#cbd5e1',
        background: 'rgba(148, 163, 184, 0.14)',
        border: 'rgba(148, 163, 184, 0.35)',
    };
}

function drawPill(ctx, { x, y, width, height, text, font, palette }) {
    roundRectPath(ctx, x, y, width, height, height / 2);
    ctx.fillStyle = palette.background;
    ctx.fill();
    ctx.lineWidth = Math.max(1, height * 0.09);
    ctx.strokeStyle = palette.border;
    ctx.stroke();
    ctx.font = `700 ${font}px ${FONT_FAMILY}`;
    ctx.fillStyle = palette.accent;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + width / 2, y + height / 2 + height * 0.02);
}

function drawPlayerBand(ctx, layout, y, player, iconImage) {
    const x = layout.pad;
    const width = layout.boardWidth;
    const height = layout.bandHeight;
    const palette = sidePalette(player.color);
    const radius = Math.round(height * 0.16);

    roundRectPath(ctx, x, y, width, height, radius);
    ctx.fillStyle = BAND_BACKGROUND;
    ctx.fill();
    ctx.lineWidth = Math.max(1, height * 0.012);
    ctx.strokeStyle = BAND_BORDER;
    ctx.stroke();

    const padX = height * 0.18;
    const iconSize = height - padX * 2;
    const iconX = x + padX;
    const iconY = y + padX;
    roundRectPath(ctx, iconX, iconY, iconSize, iconSize, iconSize * 0.24);
    ctx.fillStyle = palette.background;
    ctx.fill();
    ctx.lineWidth = Math.max(1, height * 0.014);
    ctx.strokeStyle = palette.border;
    ctx.stroke();
    if (iconImage) {
        const imagePad = iconSize * 0.14;
        ctx.drawImage(
            iconImage,
            iconX + imagePad,
            iconY + imagePad,
            iconSize - imagePad * 2,
            iconSize - imagePad * 2,
        );
    }

    const pillFont = Math.max(11, Math.round(height * 0.18));
    const pillHeight = Math.round(pillFont * 1.75);
    const pillPadX = pillFont * 0.8;
    const pillGap = pillFont * 0.45;
    const pillY = y + (height - pillHeight) / 2;
    const rightPad = height * 0.22;
    let rightEdge = x + width - rightPad;

    ctx.font = `700 ${pillFont}px ${FONT_FAMILY}`;
    const sideText = String(
        player.colorLabel || (player.color === 'black' ? 'Black' : 'White'),
    ).toUpperCase();
    const sideWidth = ctx.measureText(sideText).width + pillPadX * 2;
    const sideX = rightEdge - sideWidth;
    drawPill(ctx, {
        x: sideX,
        y: pillY,
        width: sideWidth,
        height: pillHeight,
        text: sideText,
        font: pillFont,
        palette,
    });
    rightEdge = sideX - pillGap;

    const badgeText = player.badge?.text ? String(player.badge.text).toUpperCase() : '';
    if (badgeText) {
        ctx.font = `700 ${pillFont}px ${FONT_FAMILY}`;
        const badgeWidth = ctx.measureText(badgeText).width + pillPadX * 2;
        const badgeX = rightEdge - badgeWidth;
        if (badgeX > iconX + iconSize + pillGap * 2) {
            drawPill(ctx, {
                x: badgeX,
                y: pillY,
                width: badgeWidth,
                height: pillHeight,
                text: badgeText,
                font: pillFont,
                palette: badgePalette(player.badge?.tone),
            });
            rightEdge = badgeX - pillGap;
        }
    }

    const textX = iconX + iconSize + height * 0.2;
    const maxTextWidth = Math.max(48, rightEdge - textX);
    const nameFont = Math.max(15, Math.round(height * 0.32));
    const subtitleFont = Math.max(11, Math.round(height * 0.18));
    const subtitle = player.subtitle ? String(player.subtitle) : '';
    const centerY = y + height / 2;
    const lineGap = subtitle ? subtitleFont * 0.28 : 0;

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    if (subtitle) {
        const nameY = centerY - (subtitleFont + lineGap) / 2;
        const subtitleY = nameY + lineGap + subtitleFont;
        ctx.font = `700 ${nameFont}px ${FONT_FAMILY}`;
        ctx.fillStyle = '#f8fafc';
        ctx.fillText(fitText(ctx, player.name || '', maxTextWidth), textX, nameY);
        ctx.font = `500 ${subtitleFont}px ${FONT_FAMILY}`;
        ctx.fillStyle = '#94a3b8';
        ctx.fillText(fitText(ctx, subtitle, maxTextWidth), textX, subtitleY);
    } else {
        ctx.font = `700 ${nameFont}px ${FONT_FAMILY}`;
        ctx.fillStyle = '#f8fafc';
        ctx.fillText(fitText(ctx, player.name || '', maxTextWidth), textX, centerY);
    }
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
        ctx.font = `700 ${0.27 * cell}px ${FONT_FAMILY}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(arrow.label), labelX, labelY + 0.01 * cell);
    }
    ctx.restore();
}

export function boardImageLayout({
    size = 1024,
    title = '',
    topPlayer = null,
    bottomPlayer = null,
    footerLines = [],
} = {}) {
    const pad = Math.round(size * 0.035);
    const gap = Math.round(size * 0.018);
    const hasTitle = Boolean(typeof title === 'string' && title.trim());
    const hasTopPlayer = Boolean(topPlayer);
    const hasBottomPlayer = Boolean(bottomPlayer);
    const titleHeight = hasTitle ? Math.round(size * 0.06) : 0;
    const bandHeight = hasTopPlayer || hasBottomPlayer ? Math.round(size * 0.105) : 0;
    const lines = (Array.isArray(footerLines) ? footerLines : [])
        .filter((line) => typeof line === 'string' && line.trim())
        .map((line) => line.trim());
    const footerFont = Math.max(12, Math.round(size * 0.024));
    const footerLineHeight = Math.round(footerFont * 1.55);
    const footerGap = lines.length ? Math.round(size * 0.022) : 0;

    let cursor = pad;
    const titleY = pad;
    cursor += titleHeight;
    const topBandY = hasTopPlayer ? cursor : null;
    if (hasTopPlayer) cursor += bandHeight + gap;
    const boardY = cursor;
    cursor += size;
    const bottomBandY = hasBottomPlayer ? cursor + gap : null;
    if (hasBottomPlayer) cursor += gap + bandHeight;
    const footerY = lines.length ? cursor + footerGap : null;
    if (lines.length) cursor += footerGap + lines.length * footerLineHeight;

    return {
        width: size + pad * 2,
        height: cursor + pad,
        pad,
        gap,
        titleHeight,
        bandHeight,
        footerGap,
        footerFont,
        footerLineHeight,
        titleY,
        topBandY,
        boardX: pad,
        boardY,
        boardWidth: size,
        boardHeight: size,
        bottomBandY,
        footerY,
        footerLines: lines,
    };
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
    title = '',
    topPlayer = null,
    bottomPlayer = null,
    footerLines = [],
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

    const layout = boardImageLayout({ size, title, topPlayer, bottomPlayer, footerLines });
    const light = boardTheme?.light || '#f0d9b5';
    const dark = boardTheme?.dark || '#b58863';
    const cell = size / 8;
    const canvas = document.createElement('canvas');
    canvas.width = layout.width;
    canvas.height = layout.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not create canvas context');

    const pieceSrc = (piece) =>
        `${baseUrl}pieces/${pieceSet}/${piece.color}${piece.type.toUpperCase()}.svg`;
    const playerIconSrc = (player) =>
        `${baseUrl}pieces/${pieceSet}/${player.color === 'black' ? 'bN' : 'wN'}.svg`;
    const players = [topPlayer, bottomPlayer].filter(Boolean);
    const uniqueSources = [
        ...new Set([...pieces.map(pieceSrc), ...players.map(playerIconSrc)]),
    ];
    const loaded = await Promise.all(uniqueSources.map(loadImage));
    const images = new Map(uniqueSources.map((src, index) => [src, loaded[index]]));

    ctx.fillStyle = EXPORT_BACKGROUND;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (layout.titleHeight > 0) {
        const titleFont = Math.max(18, Math.round(size * 0.034));
        ctx.font = `700 ${titleFont}px ${FONT_FAMILY}`;
        ctx.fillStyle = '#f8fafc';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(
            fitText(ctx, title.trim(), layout.boardWidth),
            layout.pad,
            layout.titleY + layout.titleHeight / 2,
        );
    }

    if (topPlayer) {
        drawPlayerBand(
            ctx,
            layout,
            layout.topBandY,
            topPlayer,
            images.get(playerIconSrc(topPlayer)),
        );
    }

    const boardRadius = Math.round(size * 0.02);
    ctx.save();
    roundRectPath(ctx, layout.boardX, layout.boardY, size, size, boardRadius);
    ctx.clip();
    ctx.translate(layout.boardX, layout.boardY);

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
            ctx.shadowColor =
                piece.color === 'w' ? 'rgba(0, 0, 0, 0.45)' : 'rgba(255, 255, 255, 0.16)';
            ctx.shadowBlur = cell * 0.03;
            ctx.shadowOffsetY = cell * 0.015;
            ctx.drawImage(image, x, y, pieceSize, pieceSize);
            ctx.restore();
        }
    }

    ctx.save();
    ctx.font = `600 ${Math.max(10, cell * 0.14)}px ${FONT_FAMILY}`;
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
    ctx.restore();

    ctx.save();
    roundRectPath(ctx, layout.boardX, layout.boardY, size, size, boardRadius);
    ctx.lineWidth = Math.max(1, size * 0.003);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.4)';
    ctx.stroke();
    ctx.restore();

    if (bottomPlayer) {
        drawPlayerBand(
            ctx,
            layout,
            layout.bottomBandY,
            bottomPlayer,
            images.get(playerIconSrc(bottomPlayer)),
        );
    }

    if (layout.footerLines.length) {
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        layout.footerLines.forEach((line, index) => {
            ctx.font = `${index === 0 ? 600 : 400} ${layout.footerFont}px ${FONT_FAMILY}`;
            ctx.fillStyle = index === 0 ? '#cbd5e1' : '#94a3b8';
            ctx.fillText(
                fitText(ctx, line, layout.boardWidth),
                layout.pad,
                layout.footerY + layout.footerLineHeight * (index + 0.5),
            );
        });
    }

    return new Promise((resolve, reject) => {
        canvas.toBlob((blob) => {
            if (blob) resolve(blob);
            else reject(new Error('Could not create PNG'));
        }, 'image/png');
    });
}
