import test from 'node:test';
import assert from 'node:assert/strict';
import { playSound, soundForMove, unlockAudio } from '../resources/js/sounds.js';

const QUIET_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const CHECK_FEN = '4k3/8/8/8/8/8/4R3/4K3 b - - 0 1';
const STALEMATE_FEN = '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1';
const CHECKMATE_FEN = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3';

test('soundForMove classifies quiet, capture, promotion, check, draw and checkmate moves', () => {
    assert.equal(soundForMove('e4', QUIET_FEN), 'move');
    assert.equal(soundForMove('exd5', QUIET_FEN), 'capture');
    assert.equal(soundForMove('e8=Q', QUIET_FEN), 'promotion');
    assert.equal(soundForMove('exd8=Q', QUIET_FEN), 'promotion');
    assert.equal(soundForMove('Re8+', CHECK_FEN), 'checkGiven');
    assert.equal(soundForMove('Re8+', CHECK_FEN, false), 'checkReceived');
    assert.equal(soundForMove('Qf7', STALEMATE_FEN), 'draw');
    assert.equal(soundForMove('Qh4#', CHECKMATE_FEN), 'checkmate');
    assert.equal(soundForMove('e4+', 'not a fen'), 'move');
});

test('playSound is a safe no-op without Web Audio', () => {
    assert.equal(playSound('move'), false);
    assert.equal(playSound('unknown-sound'), false);
});

class FakeAudioParam {
    constructor() {
        this.calls = [];
    }

    setValueAtTime(value, time) {
        this.calls.push(['set', value, time]);
    }

    exponentialRampToValueAtTime(value, time) {
        this.calls.push(['ramp', value, time]);
    }
}

class FakeAudioNode {
    constructor() {
        this.connections = [];
    }

    connect(destination) {
        this.connections.push(destination);
        return destination;
    }
}

class FakeOscillator extends FakeAudioNode {
    constructor() {
        super();
        this.type = '';
        this.frequency = new FakeAudioParam();
        this.startedAt = null;
        this.stoppedAt = null;
    }

    start(time) {
        this.startedAt = time;
    }

    stop(time) {
        this.stoppedAt = time;
    }
}

class FakeGain extends FakeAudioNode {
    constructor() {
        super();
        this.gain = new FakeAudioParam();
        this.value = null;
    }
}

class FakeAudioContext {
    static instances = [];

    constructor() {
        FakeAudioContext.instances.push(this);
        this.currentTime = 10;
        this.state = 'running';
        this.destination = { kind: 'destination' };
        this.oscillators = [];
        this.gains = [];
        this.resumeCalls = 0;
    }

    createGain() {
        const gain = new FakeGain();
        this.gains.push(gain);
        return gain;
    }

    createOscillator() {
        const oscillator = new FakeOscillator();
        this.oscillators.push(oscillator);
        return oscillator;
    }

    resume() {
        this.resumeCalls += 1;
        this.state = 'running';
        return Promise.resolve();
    }
}

test('playSound returns false when AudioContext cannot be created', () => {
    const previousWindow = globalThis.window;
    const previousDocument = globalThis.document;
    class BrokenAudioContext {
        constructor() {
            throw new Error('no audio device');
        }
    }
    globalThis.window = { AudioContext: BrokenAudioContext };
    globalThis.document = { hidden: false };
    try {
        assert.equal(playSound('move'), false);
    } finally {
        globalThis.window = previousWindow;
        globalThis.document = previousDocument;
    }
});

test('playSound synthesizes every cue with Web Audio and resumes suspended contexts', () => {
    const previousWindow = globalThis.window;
    const previousDocument = globalThis.document;
    globalThis.window = { AudioContext: FakeAudioContext };
    globalThis.document = { hidden: false };
    try {
        unlockAudio();
        assert.equal(FakeAudioContext.instances.length, 1);
        const context = FakeAudioContext.instances[0];
        assert.equal(context.gains.length, 1);

        const cues = [
            'move',
            'capture',
            'checkGiven',
            'checkReceived',
            'checkmate',
            'draw',
            'promotion',
            'wrong',
            'undo',
            'newGame',
        ];
        for (const cue of cues) {
            assert.equal(playSound(cue), true, cue);
        }
        assert.ok(context.oscillators.length > 20);
        assert.ok(context.oscillators.every((oscillator) => oscillator.startedAt >= 10));
        assert.ok(context.oscillators.every((oscillator) => oscillator.stoppedAt > oscillator.startedAt));
        assert.ok(
            context.oscillators.some((oscillator) =>
                oscillator.frequency.calls.some(([kind]) => kind === 'ramp'),
            ),
        );
        assert.equal(playSound('missing-cue'), false);

        context.state = 'suspended';
        assert.equal(playSound('move'), true);
        assert.equal(context.resumeCalls, 1);
        assert.equal(context.state, 'running');

        const createOscillator = context.createOscillator.bind(context);
        context.createOscillator = () => {
            throw new Error('oscillator failed');
        };
        assert.equal(playSound('move'), false);
        context.createOscillator = createOscillator;

        globalThis.document = { hidden: true };
        const before = context.oscillators.length;
        assert.equal(playSound('move'), false);
        assert.equal(context.oscillators.length, before);
    } finally {
        globalThis.window = previousWindow;
        globalThis.document = previousDocument;
    }
});
