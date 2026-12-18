import { positionStatus } from './chessUtils.js';

let audioCtx = null;
let masterGain = null;

function getContext() {
    if (typeof window === 'undefined') return null;
    const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextCtor) return null;
    try {
        if (!audioCtx) {
            audioCtx = new AudioContextCtor();
            masterGain = audioCtx.createGain();
            masterGain.gain.value = 0.55;
            masterGain.connect(audioCtx.destination);
        }
        if (audioCtx.state === 'suspended') {
            audioCtx.resume().catch(() => {});
        }
        return audioCtx;
    } catch {
        return null;
    }
}

function tone(
    ctx,
    {
        freq,
        endFreq = null,
        duration = 0.12,
        type = 'sine',
        gain = 0.15,
        when = 0,
    },
) {
    const start = ctx.currentTime + when;
    const attack = Math.min(0.012, duration * 0.25);
    const osc = ctx.createOscillator();
    const env = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(1, freq), start);
    if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(1, endFreq), start + duration);
    }

    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(env);
    env.connect(masterGain);
    osc.start(start);
    osc.stop(start + duration + 0.02);
}

const RECIPES = {
    move(ctx) {
        tone(ctx, { freq: 420, endFreq: 300, duration: 0.06, type: 'triangle', gain: 0.18 });
        tone(ctx, { freq: 180, endFreq: 140, duration: 0.09, type: 'sine', gain: 0.1 });
    },
    capture(ctx) {
        // Two quick taps: the capturing piece lands, then the captured piece leaves.
        tone(ctx, { freq: 380, endFreq: 270, duration: 0.055, type: 'triangle', gain: 0.17 });
        tone(ctx, { freq: 170, endFreq: 135, duration: 0.075, type: 'sine', gain: 0.09 });
        tone(ctx, {
            freq: 280,
            endFreq: 180,
            duration: 0.07,
            type: 'triangle',
            gain: 0.17,
            when: 0.085,
        });
        tone(ctx, {
            freq: 130,
            endFreq: 100,
            duration: 0.09,
            type: 'sine',
            gain: 0.09,
            when: 0.085,
        });
    },
    checkGiven(ctx) {
        tone(ctx, { freq: 880, duration: 0.1, type: 'triangle', gain: 0.15 });
        tone(ctx, { freq: 1175, duration: 0.16, type: 'triangle', gain: 0.15, when: 0.11 });
    },
    checkReceived(ctx) {
        tone(ctx, { freq: 660, duration: 0.11, type: 'triangle', gain: 0.16 });
        tone(ctx, { freq: 494, duration: 0.18, type: 'triangle', gain: 0.18, when: 0.12 });
    },
    undo(ctx) {
        tone(ctx, { freq: 320, endFreq: 200, duration: 0.12, type: 'triangle', gain: 0.14 });
        tone(ctx, {
            freq: 170,
            endFreq: 120,
            duration: 0.14,
            type: 'sine',
            gain: 0.08,
            when: 0.055,
        });
    },
    newGame(ctx) {
        [392, 523.25, 659.25].forEach((freq, index) => {
            tone(ctx, {
                freq,
                duration: index === 2 ? 0.3 : 0.14,
                type: 'triangle',
                gain: 0.13,
                when: index * 0.09,
            });
        });
    },
    checkmate(ctx) {
        [523.25, 659.25, 783.99].forEach((freq, index) => {
            tone(ctx, {
                freq,
                duration: 0.16,
                type: 'triangle',
                gain: 0.14,
                when: index * 0.12,
            });
        });
        tone(ctx, { freq: 1046.5, duration: 0.42, type: 'triangle', gain: 0.17, when: 0.36 });
        tone(ctx, { freq: 1308.1, duration: 0.42, type: 'sine', gain: 0.08, when: 0.36 });
    },
    draw(ctx) {
        tone(ctx, { freq: 523.25, duration: 0.2, type: 'sine', gain: 0.14 });
        tone(ctx, { freq: 392, duration: 0.28, type: 'sine', gain: 0.14, when: 0.2 });
    },
    promotion(ctx) {
        [783.99, 1046.5, 1318.5].forEach((freq, index) => {
            tone(ctx, {
                freq,
                duration: 0.11,
                type: 'sine',
                gain: 0.12,
                when: index * 0.075,
            });
        });
    },
    wrong(ctx) {
        tone(ctx, { freq: 180, endFreq: 120, duration: 0.16, type: 'sawtooth', gain: 0.09 });
        tone(ctx, {
            freq: 150,
            endFreq: 100,
            duration: 0.16,
            type: 'square',
            gain: 0.05,
            when: 0.09,
        });
    },
};

export function unlockAudio() {
    getContext();
}

export function soundForMove(san, fenAfter, isOwnMove = true) {
    const status = positionStatus(fenAfter);
    if (status.checkmate) return 'checkmate';
    if (status.stalemate || status.draw) return 'draw';
    if (status.inCheck) return isOwnMove ? 'checkGiven' : 'checkReceived';

    const notation = String(san || '');
    if (notation.includes('=')) return 'promotion';
    if (notation.includes('x')) return 'capture';
    return 'move';
}

export function playSound(name) {
    const recipe = RECIPES[name];
    if (!recipe) return false;
    if (typeof document !== 'undefined' && document.hidden) return false;
    const ctx = getContext();
    if (!ctx) return false;
    try {
        recipe(ctx);
        return true;
    } catch {
        return false;
    }
}
