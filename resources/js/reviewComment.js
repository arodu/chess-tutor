import { localizedSan } from './chessUtils.js';

export function reviewMoveComment(move, t, locale) {
    if (!move) return '';
    const classification = move.classification;

    if (classification === 'best') return t('gameAnalysis.commentBest');
    if (classification === 'excellent') return t('gameAnalysis.commentExcellent');
    if (classification === 'good') return t('gameAnalysis.commentGood');

    const keyByClassification = {
        blunder: 'gameAnalysis.commentBlunder',
        mistake: 'gameAnalysis.commentMistake',
        inaccuracy: 'gameAnalysis.commentInaccuracy',
    };
    const key = keyByClassification[classification];
    if (!key) return '';

    const side = move.color === 'b' ? t('common.blackLower') : t('common.whiteLower');
    const lost = Number(move.loss_pawns || 0);
    let text = t(key, {
        side,
        loss: lost.toFixed(2).replace(/\.?0+$/, ''),
    });
    if (move.best_move?.san) {
        text += ` ${t('gameAnalysis.betterWas', {
            move: localizedSan(move.best_move.san, locale),
        })}`;
    }
    return text;
}
