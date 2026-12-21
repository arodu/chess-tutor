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

    let text = t(key);
    if (move.best_move?.san) {
        text += ` ${t('gameAnalysis.betterWas', {
            move: localizedSan(move.best_move.san, locale),
        })}`;
    }
    return text;
}
