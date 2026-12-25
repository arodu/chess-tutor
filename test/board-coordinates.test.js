import test from 'node:test';
import assert from 'node:assert/strict';
import { boardCellAt } from '../resources/js/boardCoordinates.js';

test('board coordinates keep files on the bottom and ranks on the left when flipped', () => {
    assert.deepEqual(boardCellAt(0, 0, 'white'), {
        square: 'a8',
        isLight: true,
        fileLabel: null,
        rankLabel: '8',
    });
    assert.deepEqual(boardCellAt(7, 0, 'white'), {
        square: 'a1',
        isLight: false,
        fileLabel: 'a',
        rankLabel: '1',
    });
    assert.deepEqual(boardCellAt(7, 7, 'white'), {
        square: 'h1',
        isLight: true,
        fileLabel: 'h',
        rankLabel: null,
    });

    assert.deepEqual(boardCellAt(0, 0, 'black'), {
        square: 'h1',
        isLight: true,
        fileLabel: null,
        rankLabel: '1',
    });
    assert.deepEqual(boardCellAt(0, 7, 'black'), {
        square: 'a1',
        isLight: false,
        fileLabel: null,
        rankLabel: null,
    });
    assert.deepEqual(boardCellAt(7, 0, 'black'), {
        square: 'h8',
        isLight: false,
        fileLabel: 'h',
        rankLabel: '8',
    });
    assert.deepEqual(boardCellAt(7, 7, 'black'), {
        square: 'a8',
        isLight: true,
        fileLabel: 'a',
        rankLabel: null,
    });
});
