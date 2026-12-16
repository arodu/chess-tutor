import test from 'node:test';
import assert from 'node:assert/strict';
import { setPendingGame, takePendingGame } from '../resources/js/gamePrefetch.js';

test('pending game prefetch matches numeric and string IDs once', () => {
    assert.equal(takePendingGame(1), null);

    const game = { id: 41, title: 'Prefetched' };
    setPendingGame(game);
    assert.equal(takePendingGame(41), game);
    assert.equal(takePendingGame(41), null);

    setPendingGame(game);
    assert.equal(takePendingGame('41'), game);

    const other = { id: 7, title: 'Cleared on mismatch' };
    setPendingGame(other);
    assert.equal(takePendingGame(8), null);
    assert.equal(takePendingGame(7), null);

    setPendingGame(other);
    setPendingGame(null);
    assert.equal(takePendingGame(7), null);
});
