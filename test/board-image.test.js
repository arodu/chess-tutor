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

const CHECK_FEN = '4k3/8/8/8/8/8/4R3/4K3 b - - 0 1';

class FakeImage {
    set src(value) {
        this._src = value;
        if (this.onload) this.onload();
    }
}

function createFakeBoardCanvas() {
    const calls = {
        fillText: [],
        fillRect: [],
        strokeRect: [],
        drawImage: [],
        radialGradients: [],
    };
    const context = {
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        shadowColor: '',
        shadowBlur: 0,
        shadowOffsetY: 0,
        textAlign: 'left',
        textBaseline: 'middle',
        font: '',
        save() {},
        restore() {},
        translate() {},
        clip() {},
        beginPath() {},
        closePath() {},
        moveTo() {},
        lineTo() {},
        arcTo() {},
        arc() {},
        fill() {},
        stroke() {},
        fillRect(...args) {
            calls.fillRect.push(args);
        },
        strokeRect(...args) {
            calls.strokeRect.push(args);
        },
        fillText(...args) {
            calls.fillText.push(args);
        },
        drawImage(...args) {
            calls.drawImage.push(args);
        },
        measureText(text) {
            return { width: String(text).length * 8 };
        },
        createRadialGradient(...args) {
            const gradient = {
                args,
                stops: [],
                addColorStop(offset, color) {
                    this.stops.push([offset, color]);
                },
            };
            calls.radialGradients.push(gradient);
            return gradient;
        },
    };
    const canvas = {
        width: 0,
        height: 0,
        getContext(kind) {
            assert.equal(kind, '2d');
            return context;
        },
        toBlob(callback) {
            callback(new Blob(['fake-png'], { type: 'image/png' }));
        },
    };
    return { canvas, calls, context };
}

test('renderBoardImage draws title, player bands, metadata, pieces and overlays', async () => {
    const previousDocument = globalThis.document;
    const previousImage = globalThis.Image;
    const fake = createFakeBoardCanvas();
    globalThis.document = {
        createElement(tag) {
            assert.equal(tag, 'canvas');
            return fake.canvas;
        },
    };
    globalThis.Image = FakeImage;

    const longName = 'A very long historical player name that should be truncated';
    const options = {
        fen: START_FEN,
        orientation: 'white',
        boardTheme: { light: '#f0d9b5', dark: '#b58863' },
        pieceSet: 'cburnett',
        baseUrl: '/',
        lastMove: { from: 'e2', to: 'e4' },
        highlights: ['d4'],
        arrows: [{ from: 'e4', to: 'd5', color: '#22c55e', label: '1' }],
        size: 512,
        title: 'A very long game title that should also be truncated on the export',
        topPlayer: {
            color: 'black',
            colorLabel: 'Negras',
            name: longName,
            subtitle: 'Elo 1800',
            badge: { tone: 'check', text: 'Jaque' },
        },
        bottomPlayer: {
            color: 'white',
            colorLabel: 'Blancas',
            name: 'Alice',
            subtitle: 'Tú',
        },
        footerLines: ['   ', 'Torneo · 2024-01-01', 'Resultado: 1-0', 'Apertura · 10+0'],
    };
    try {
        const blob = await renderBoardImage(options);
        assert.ok(blob instanceof Blob);
        const layout = boardImageLayout(options);
        assert.equal(fake.canvas.width, layout.width);
        assert.equal(fake.canvas.height, layout.height);
        assert.equal(layout.footerLines.length, 3);

        const texts = fake.calls.fillText.map(([text]) => String(text));
        assert.ok(texts.includes('Alice'));
        assert.ok(texts.includes('Elo 1800'));
        assert.ok(texts.includes('Tú'));
        assert.ok(texts.includes('BLANCAS'));
        assert.ok(texts.includes('NEGRAS'));
        assert.ok(texts.includes('JAQUE'));
        assert.ok(texts.some((text) => text.startsWith('A very long game title')));
        assert.ok(texts.some((text) => text.startsWith('A very long historical') && text.endsWith('…')));
        assert.ok(texts.includes('Torneo · 2024-01-01'));
        assert.ok(texts.includes('Resultado: 1-0'));
        assert.ok(texts.includes('Apertura · 10+0'));

        assert.ok(fake.calls.drawImage.length > 0);
        assert.ok(fake.calls.fillRect.length > 0);
        assert.ok(fake.calls.strokeRect.length > 0);
        assert.ok(fake.calls.fillText.some(([text]) => text === '1'));
    } finally {
        globalThis.document = previousDocument;
        globalThis.Image = previousImage;
    }
});

test('renderBoardImage handles flipped boards, checks, missing bands and PNG errors', async () => {
    const previousDocument = globalThis.document;
    const previousImage = globalThis.Image;
    const fake = createFakeBoardCanvas();
    let blobResult = new Blob(['fake-png'], { type: 'image/png' });
    fake.canvas.toBlob = (callback) => callback(blobResult);
    globalThis.document = {
        createElement() {
            return fake.canvas;
        },
    };
    globalThis.Image = FakeImage;
    try {
        const blob = await renderBoardImage({
            fen: CHECK_FEN,
            orientation: 'black',
            boardTheme: { light: '#fff', dark: '#000' },
            baseUrl: '/assets/',
            arrows: [{ from: 'e8', to: 'e7', label: '1' }],
            topPlayer: {
                color: 'white',
                colorLabel: 'White',
                name: 'Winner',
                subtitle: '',
                badge: { tone: 'checkmate', text: 'Mate' },
            },
            bottomPlayer: {
                color: 'black',
                colorLabel: 'Black',
                name: 'Thinker',
                subtitle: 'Thinking…',
                badge: { tone: 'thinking', text: 'Thinking' },
            },
            size: 256,
        });
        assert.ok(blob instanceof Blob);
        const layout = boardImageLayout({
            size: 256,
            topPlayer: {},
            bottomPlayer: {},
        });
        assert.equal(fake.canvas.width, layout.width);
        assert.equal(fake.canvas.height, layout.height);
        assert.equal(fake.calls.radialGradients.length, 1);
        assert.ok(fake.calls.radialGradients[0].stops.some(([, color]) => color.includes('239, 68, 68')));
        const texts = fake.calls.fillText.map(([text]) => String(text));
        assert.ok(texts.includes('Winner'));
        assert.ok(texts.includes('Thinker'));
        assert.ok(texts.includes('MATE'));
        assert.ok(texts.includes('THINKING'));

        blobResult = null;
        await assert.rejects(
            () =>
                renderBoardImage({
                    fen: START_FEN,
                    boardTheme: { light: '#fff', dark: '#000' },
                    size: 128,
                }),
            /Could not create PNG/,
        );

        const originalGetContext = fake.canvas.getContext;
        fake.canvas.getContext = () => null;
        const contextless = renderBoardImage({
            fen: START_FEN,
            boardTheme: { light: '#fff', dark: '#000' },
            size: 128,
        });
        await assert.rejects(contextless, /Could not create canvas context/);
        fake.canvas.getContext = originalGetContext;
    } finally {
        globalThis.document = previousDocument;
        globalThis.Image = previousImage;
    }
});
