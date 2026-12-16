import test from 'node:test';
import assert from 'node:assert/strict';
import { animatePieceMove } from '../resources/js/pieceAnimation.js';

function installBrowserGlobals({ reduceMotion = false } = {}) {
    const previousElement = Object.getOwnPropertyDescriptor(globalThis, 'Element');
    const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
    Object.defineProperty(globalThis, 'Element', {
        configurable: true,
        value: { prototype: { animate() {} } },
    });
    Object.defineProperty(globalThis, 'window', {
        configurable: true,
        writable: true,
        value: {
            matchMedia: () => ({ matches: reduceMotion }),
        },
    });
    return () => {
        if (previousElement) Object.defineProperty(globalThis, 'Element', previousElement);
        else delete globalThis.Element;
        if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
        else delete globalThis.window;
    };
}

function makeImage() {
    const cancelled = [];
    let animation = null;
    return {
        style: {},
        cancelled,
        get animation() {
            return animation;
        },
        getAnimations() {
            return cancelled;
        },
        animate(keyframes, options) {
            const listeners = {};
            animation = {
                keyframes,
                options,
                listeners,
                addEventListener(type, listener) {
                    listeners[type] = listener;
                },
            };
            return animation;
        },
    };
}

test('animatePieceMove slides pieces using board orientation and cleans up on finish', (t) => {
    const restore = installBrowserGlobals();
    t.after(restore);

    const root = { clientWidth: 800 };
    const img = makeImage();
    const previous = { cancelCalled: false, cancel() { this.cancelCalled = true; } };
    img.cancelled.push(previous);

    animatePieceMove(root, img, 'e2', 'e4', 'white');

    assert.equal(previous.cancelCalled, true);
    assert.equal(img.style.zIndex, '30');
    assert.deepEqual(img.animation.keyframes, [
        { transform: 'translate(0px, 200px)' },
        { transform: 'translate(0, 0)' },
    ]);
    assert.deepEqual(img.animation.options, {
        duration: 180,
        easing: 'cubic-bezier(0.2, 0, 0, 1)',
    });

    img.animation.listeners.finish();
    assert.equal(img.style.zIndex, '');

    const blackMove = makeImage();
    animatePieceMove({ clientWidth: 400 }, blackMove, 'a2', 'a4', 'black', 220);
    assert.deepEqual(blackMove.animation.keyframes, [
        { transform: 'translate(0px, -100px)' },
        { transform: 'translate(0, 0)' },
    ]);
    assert.equal(blackMove.animation.options.duration, 220);
    blackMove.animation.listeners.cancel();
    assert.equal(blackMove.style.zIndex, '');
});

test('animatePieceMove skips animation when reduced motion is requested', (t) => {
    const restore = installBrowserGlobals({ reduceMotion: true });
    t.after(restore);

    const img = makeImage();
    animatePieceMove({ clientWidth: 800 }, img, 'e2', 'e4', 'white');
    assert.equal(img.animation, null);
    assert.equal(img.style.zIndex, undefined);
});

test('animatePieceMove ignores incomplete calls and zero-distance moves', (t) => {
    const restore = installBrowserGlobals();
    t.after(restore);

    const img = makeImage();
    animatePieceMove(null, img, 'e2', 'e4', 'white');
    animatePieceMove({ clientWidth: 800 }, null, 'e2', 'e4', 'white');
    animatePieceMove({ clientWidth: 800 }, img, null, 'e4', 'white');
    animatePieceMove({ clientWidth: 800 }, img, 'e2', null, 'white');
    animatePieceMove({ clientWidth: 0 }, img, 'e2', 'e4', 'white');
    animatePieceMove({ clientWidth: 800 }, img, 'e2', 'e2', 'white');

    assert.equal(img.animation, null);
    assert.equal(img.style.zIndex, undefined);
});
