import test from 'node:test';
import assert from 'node:assert/strict';
import { AppError } from '../server/errors.js';
import { extractLichessGameId, importRemoteGames } from '../server/remoteImport.js';

const VALID_PGN = `[Event "Rated blitz"]
[Site "https://lichess.org/abcd1234"]
[Date "2026.12.16"]
[White "HeaderWhite"]
[Black "HeaderBlack"]
[Result "1-0"]

1. e4 e5 1-0`;

function response(body, { status = 200, contentType = 'application/json' } = {}) {
    const payload = typeof body === 'string' ? body : JSON.stringify(body);
    return new Response(payload, {
        status,
        headers: { 'content-type': contentType },
    });
}

function assertAppError(status, field = null) {
    return (error) => {
        assert.ok(error instanceof AppError);
        assert.equal(error.status, status);
        if (field) assert.equal(error.field, field);
        assert.equal(typeof error.message, 'string');
        return true;
    };
}

test('extractLichessGameId accepts supported identifiers and rejects reserved or foreign URLs', () => {
    assert.equal(extractLichessGameId('abcd1234'), 'abcd1234');
    assert.equal(extractLichessGameId('https://lichess.org/abcd1234/black#12'), 'abcd1234');
    assert.equal(extractLichessGameId('https://lichess.org/game/export/ABCD1234?clocks=false'), 'ABCD1234');
    assert.equal(extractLichessGameId('https://www.lichess.org/abcd1234'), 'abcd1234');

    assert.equal(extractLichessGameId(''), null);
    assert.equal(extractLichessGameId(null), null);
    assert.equal(extractLichessGameId('short'), null);
    assert.equal(extractLichessGameId('training'), null);
    assert.equal(extractLichessGameId('https://lichess.org/training/abcd1234'), null);
    assert.equal(extractLichessGameId('https://lichess.org/study/abcd1234'), null);
    assert.equal(extractLichessGameId('https://example.com/abcd1234'), null);
    assert.equal(extractLichessGameId('not a url'), null);
});

test('importRemoteGames rejects unsupported platforms and modes', async () => {
    await assert.rejects(
        () => importRemoteGames({ platform: 'other', mode: 'user', username: 'alice' }),
        assertAppError(422, 'platform'),
    );
    await assert.rejects(
        () => importRemoteGames({ platform: 'lichess', mode: 'game', input: 'invalid' }),
        assertAppError(422, 'input'),
    );
});

test('Lichess user import handles network, HTTP, empty and malformed responses', async () => {
    await assert.rejects(
        () =>
            importRemoteGames({
                platform: 'lichess',
                mode: 'user',
                username: 'alice',
                fetchImpl: async () => {
                    throw new Error('offline');
                },
            }),
        assertAppError(502),
    );
    await assert.rejects(
        () =>
            importRemoteGames({
                platform: 'lichess',
                mode: 'user',
                username: 'alice',
                fetchImpl: async () => response('missing', { status: 404, contentType: 'text/plain' }),
            }),
        assertAppError(404),
    );
    await assert.rejects(
        () =>
            importRemoteGames({
                platform: 'lichess',
                mode: 'user',
                username: 'alice',
                fetchImpl: async () => response('error', { status: 500, contentType: 'text/plain' }),
            }),
        assertAppError(502),
    );
    await assert.rejects(
        () =>
            importRemoteGames({
                platform: 'lichess',
                mode: 'user',
                username: 'alice',
                fetchImpl: async () => response('\n  \n', { contentType: 'application/x-ndjson' }),
            }),
        assertAppError(404),
    );
    await assert.rejects(
        () =>
            importRemoteGames({
                platform: 'lichess',
                mode: 'user',
                username: 'alice',
                fetchImpl: async () =>
                    response('{bad json\n{"pgn":""}\n', { contentType: 'application/x-ndjson' }),
            }),
        assertAppError(404),
    );
    await assert.rejects(
        () =>
            importRemoteGames({
                platform: 'lichess',
                mode: 'user',
                username: 'alice',
                fetchImpl: async () =>
                    response(`${JSON.stringify({ id: 'bad12345', pgn: '[FEN "bad"]\n\n1. e4 *' })}\n`, {
                        contentType: 'application/x-ndjson',
                    }),
            }),
        assertAppError(404),
    );
});

test('Lichess user import parses valid NDJSON, metadata and respects count/order', async () => {
    const calls = [];
    const games = [
        {
            id: 'game0001',
            rated: true,
            speed: 'blitz',
            perf: 'blitz',
            variant: 'standard',
            status: 'resign',
            createdAt: Date.UTC(2026, 11, 15, 10),
            lastMoveAt: Date.UTC(2026, 11, 15, 11),
            opening: { eco: 'C20', name: "King's Pawn" },
            clock: { initial: 300, increment: 2 },
            players: {
                white: { aiLevel: 4 },
                black: { user: { name: 'Bob' }, rating: 1700 },
            },
            pgn: VALID_PGN,
        },
        { id: 'game0002', pgn: '' },
        {
            id: 'game0003',
            rated: false,
            speed: 'rapid',
            players: { white: { name: 'Carol' }, black: { user: { name: 'Dan' } } },
            pgn: '[Event "Second"]\n\n1. d4 d5 1-0',
        },
    ];
    const fetchImpl = async (url, options) => {
        calls.push({ url: String(url), options });
        return response(`${JSON.stringify(games[0])}\nnot-json\n${JSON.stringify(games[1])}\n${JSON.stringify(games[2])}\n`, {
            contentType: 'application/x-ndjson',
        });
    };

    const result = await importRemoteGames({
        platform: 'lichess',
        mode: 'user',
        username: 'alice',
        count: 1,
        fetchImpl,
    });

    assert.equal(result.length, 1);
    assert.match(calls[0].url, /lichess\.org\/api\/games\/user\/alice\?/);
    assert.match(calls[0].url, /max=1/);
    assert.match(calls[0].url, /pgnInJson=true/);
    assert.equal(calls[0].options.headers.Accept, 'application/x-ndjson');
    assert.match(calls[0].options.headers['User-Agent'], /chess-tutor/);
    const metadata = result[0].metadata;
    assert.equal(metadata.platform, 'lichess');
    assert.equal(metadata.gameId, 'game0001');
    assert.equal(metadata.url, 'https://lichess.org/game0001');
    assert.equal(metadata.white, 'Stockfish level 4');
    assert.equal(metadata.black, 'Bob');
    assert.equal(metadata.blackElo, 1700);
    assert.equal(metadata.date, '2026-12-15');
    assert.equal(metadata.timeClass, 'blitz');
    assert.equal(metadata.timeControl, '300+2');
    assert.equal(metadata.opening, "King's Pawn");
    assert.equal(metadata.eco, 'C20');
    assert.equal(metadata.termination, 'resign');
    assert.equal(metadata.rated, true);
});

test('Lichess game import validates PGN responses and merges JSON metadata', async () => {
    const jsonGame = {
        id: 'abcd1234',
        rated: true,
        speed: 'rapid',
        variant: 'standard',
        status: 'normal',
        lastMoveAt: Date.UTC(2026, 11, 16, 9),
        opening: { eco: 'C20', name: 'JSON Opening' },
        clock: { initial: 600, increment: 0 },
        players: {
            white: { user: { name: 'Alice' }, rating: 1800 },
            black: { user: { name: 'Bob' }, rating: 1750 },
        },
    };

    const calls = [];
    const success = await importRemoteGames({
        platform: 'lichess',
        mode: 'game',
        input: 'https://lichess.org/abcd1234/black',
        fetchImpl: async (url, options) => {
            calls.push({ url: String(url), accept: options.headers.Accept });
            if (options.headers.Accept === 'application/x-chess-pgn') {
                return response(VALID_PGN, { contentType: 'application/x-chess-pgn' });
            }
            return response(jsonGame);
        },
    });
    assert.equal(success.length, 1);
    assert.equal(calls.length, 2);
    assert.match(calls[0].url, /lichess\.org\/game\/export\/abcd1234/);
    assert.equal(success[0].metadata.white, 'Alice');
    assert.equal(success[0].metadata.black, 'Bob');
    assert.equal(success[0].metadata.whiteElo, 1800);
    assert.equal(success[0].metadata.opening, 'JSON Opening');
    assert.equal(success[0].metadata.date, '2026-12-16');
    assert.equal(success[0].metadata.timeControl, '600+0');

    await assert.rejects(
        () =>
            importRemoteGames({
                platform: 'lichess',
                mode: 'game',
                input: 'abcd1234',
                fetchImpl: async (_url, options) =>
                    options.headers.Accept === 'application/x-chess-pgn'
                        ? response('', { contentType: 'application/x-chess-pgn' })
                        : response(jsonGame),
            }),
        assertAppError(502),
    );
    await assert.rejects(
        () =>
            importRemoteGames({
                platform: 'lichess',
                mode: 'game',
                input: 'abcd1234',
                fetchImpl: async (_url, options) =>
                    options.headers.Accept === 'application/x-chess-pgn'
                        ? response('[FEN "bad"]\n\n1. e4 *', {
                              contentType: 'application/x-chess-pgn',
                          })
                        : response(jsonGame),
            }),
        assertAppError(502),
    );
});

test('Chess.com import handles empty results, invalid games and selects latest games reversed', async () => {
    await assert.rejects(
        () =>
            importRemoteGames({
                platform: 'chesscom',
                mode: 'user',
                username: 'erik',
                year: 2026,
                month: 12,
                fetchImpl: async () => response({ games: [] }),
            }),
        assertAppError(404),
    );
    await assert.rejects(
        () =>
            importRemoteGames({
                platform: 'chesscom',
                mode: 'user',
                username: 'erik',
                year: 2026,
                month: 12,
                fetchImpl: async () =>
                    response({
                        games: [
                            { pgn: '' },
                            { pgn: 'not valid pgn' },
                            { pgn: '[FEN "bad"]\n\n1. e4 *' },
                        ],
                    }),
            }),
        assertAppError(404),
    );
    await assert.rejects(
        () =>
            importRemoteGames({
                platform: 'chesscom',
                mode: 'user',
                username: 'erik',
                year: 2026,
                month: 12,
                fetchImpl: async () => response('boom', { status: 500, contentType: 'text/plain' }),
            }),
        assertAppError(502),
    );

    const calls = [];
    const rawGames = [
        {
            pgn: '[Event "Old"]\n\n1. e4 *',
            url: 'https://www.chess.com/game/daily/1',
            end_time: 1000,
        },
        {
            pgn: '[Event "Middle"]\n\n1. d4 *',
            url: 'https://www.chess.com/game/daily/2',
            end_time: 1254438881,
            time_control: '600+5',
            time_class: 'rapid',
            rules: 'chess',
            rated: true,
            white: { username: 'erik', rating: 1800 },
            black: { username: 'rival', rating: 1700 },
            accuracies: { white: 88.5, black: 81.2 },
            tournament: 'Tournament 1',
            match: 'Match 1',
        },
        {
            pgn: '[Event "Latest"]\n\n1. c4 *',
            url: 'https://www.chess.com/game/daily/3',
            end_time: 1254525281,
        },
    ];
    const result = await importRemoteGames({
        platform: 'chesscom',
        mode: 'user',
        username: 'erik',
        year: 2009,
        month: 10,
        count: 2,
        fetchImpl: async (url) => {
            calls.push(String(url));
            return response({ games: rawGames });
        },
    });

    assert.match(calls[0], /api\.chess\.com\/pub\/player\/erik\/games\/2009\/10/);
    assert.equal(result.length, 2);
    assert.match(result[0].pgn, /1\. c4/);
    assert.match(result[1].pgn, /1\. d4/);
    assert.equal(result[1].metadata.white, 'erik');
    assert.equal(result[1].metadata.black, 'rival');
    assert.equal(result[1].metadata.whiteElo, 1800);
    assert.equal(result[1].metadata.blackElo, 1700);
    assert.equal(result[1].metadata.whiteAccuracy, 88.5);
    assert.equal(result[1].metadata.blackAccuracy, 81.2);
    assert.equal(result[1].metadata.timeControl, '600+5');
    assert.equal(result[1].metadata.timeClass, 'rapid');
    assert.equal(result[1].metadata.variant, 'chess');
    assert.equal(result[1].metadata.tournament, 'Tournament 1');
    assert.equal(result[1].metadata.match, 'Match 1');
    assert.equal(result[1].metadata.gameId, '2');
    assert.equal(result[1].metadata.date, '2009-10-01');
});
