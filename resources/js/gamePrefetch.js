let pendingGame = null;

export function setPendingGame(game) {
    pendingGame = game || null;
}

export function takePendingGame(id) {
    if (!pendingGame) return null;
    const matches = String(pendingGame.id) === String(id);
    const game = matches ? pendingGame : null;
    pendingGame = null;
    return game;
}
