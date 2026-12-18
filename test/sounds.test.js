import test from 'node:test';
import assert from 'node:assert/strict';
import { playSound, soundForMove } from '../resources/js/sounds.js';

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
