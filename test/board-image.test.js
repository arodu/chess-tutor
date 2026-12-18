import test from 'node:test';
import assert from 'node:assert/strict';
import { boardImageLayout, renderBoardImage } from '../resources/js/boardImage.js';
import { START_FEN } from '../resources/js/chessUtils.js';

test('boardImageLayout grows around title, player bands and footer metadata', () => {
    const plain = boardImageLayout({ size: 1024 });
    assert.equal(plain.width, plain.boardWidth + plain.pad * 2);
    assert.equal(plain.height, plain.pad * 2 + plain.boardHeight);
    assert.equal(plain.boardX, plain.pad);
    assert.equal(plain.boardY, plain.pad);
    assert.equal(plain.titleHeight, 0);
    assert.equal(plain.bandHeight, 0);
    assert.equal(plain.topBandY, null);
    assert.equal(plain.bottomBandY, null);
    assert.equal(plain.footerY, null);
    assert.deepEqual(plain.footerLines, []);

    const full = boardImageLayout({
        size: 1024,
        title: 'My game',
        topPlayer: { color: 'black' },
        bottomPlayer: { color: 'white' },
        footerLines: ['   ', 'Event · 2024-01-01', 'Result: 1-0'],
    });
    assert.ok(full.titleHeight > 0);
    assert.ok(full.bandHeight > 0);
    assert.equal(full.topBandY, full.pad + full.titleHeight);
    assert.equal(full.boardY, full.topBandY + full.bandHeight + full.gap);
    assert.equal(full.bottomBandY, full.boardY + full.boardHeight + full.gap);
    assert.equal(full.footerY, full.bottomBandY + full.bandHeight + full.footerGap);
    assert.deepEqual(full.footerLines, ['Event · 2024-01-01', 'Result: 1-0']);
    assert.equal(
        full.height,
        full.footerY + full.footerLines.length * full.footerLineHeight + full.pad,
    );

    const bottomOnly = boardImageLayout({
        size: 512,
        bottomPlayer: { color: 'white' },
    });
    assert.equal(bottomOnly.titleHeight, 0);
    assert.equal(bottomOnly.topBandY, null);
    assert.equal(bottomOnly.boardY, bottomOnly.pad);
    assert.ok(bottomOnly.bandHeight > 0);
    assert.equal(bottomOnly.bottomBandY, bottomOnly.boardY + bottomOnly.boardHeight + bottomOnly.gap);
});

test('renderBoardImage requires a browser canvas', async () => {
    await assert.rejects(
        () =>
            renderBoardImage({
                fen: START_FEN,
                boardTheme: { light: '#fff', dark: '#000' },
            }),
        /Canvas is not available/,
    );
});
