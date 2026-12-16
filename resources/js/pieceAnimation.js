const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

function squareCenter(square, orientation) {
    const fileIdx = FILES.indexOf(square[0]);
    const rank = parseInt(square[1], 10);
    if (orientation === 'black') {
        return { x: 7 - fileIdx + 0.5, y: rank - 1 + 0.5 };
    }
    return { x: fileIdx + 0.5, y: 8 - rank + 0.5 };
}

export function animatePieceMove(root, img, from, to, orientation, duration = 180) {
    if (!root || !img || !from || !to) return;
    if (typeof Element === 'undefined' || typeof Element.prototype.animate !== 'function') return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        return;
    }
    const cell = root.clientWidth / 8;
    if (!cell) return;
    const start = squareCenter(from, orientation);
    const end = squareCenter(to, orientation);
    const dx = (start.x - end.x) * cell;
    const dy = (start.y - end.y) * cell;
    if (!dx && !dy) return;

    img.getAnimations?.().forEach((animation) => animation.cancel());
    img.style.zIndex = '30';
    const animation = img.animate(
        [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0, 0)' }],
        { duration, easing: 'cubic-bezier(0.2, 0, 0, 1)' },
    );
    const cleanup = () => {
        img.style.zIndex = '';
    };
    animation.addEventListener('finish', cleanup, { once: true });
    animation.addEventListener('cancel', cleanup, { once: true });
}
