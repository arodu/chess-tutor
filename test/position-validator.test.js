import test from 'node:test';
import assert from 'node:assert/strict';
import { START_FEN, evaluatePosition } from '../resources/js/chessUtils.js';

const t = (key) => key;

test('rejects impossible pawn files when the opponent has not lost pieces', () => {
    const fen = 'rnbqkbnr/pppppppp/8/8/PP6/PPP5/PPP5/RNBQKBNR w KQkq - 0 1';
    const result = evaluatePosition(fen, t);
    assert.equal(result.status, 'invalid');
    assert.ok(result.details.includes('position.errorPawnStructure'));
});

test('accepts the starting position and doubled pawns explained by a capture', () => {
    assert.equal(evaluatePosition(START_FEN, t).status, 'ok');
    const doubled = 'r1bqkbnr/pppppppp/8/8/P7/P7/2PPPPPP/RNBQKBNR w KQkq - 0 1';
    assert.equal(evaluatePosition(doubled, t).status, 'ok');
});
