export function normalizeLanguage(value = 'en') {
    const raw = Array.isArray(value) ? value[0] : value;
    const normalized = String(raw ?? '').trim().toLowerCase();
    return normalized.startsWith('es') ? 'es' : 'en';
}

const messages = {
    en: {
        'validation.integer': 'Must be an integer.',
        'validation.range': 'Must be between {min} and {max}.',
        'validation.required': 'This field is required.',
        'validation.string': 'Must be text.',
        'validation.max': 'Must not exceed {max} characters.',
        'validation.invalid_source': 'Invalid source.',
        'validation.invalid_mode': 'Invalid mode.',
        'validation.invalid_orientation': 'Invalid orientation.',
        'validation.invalid_initial_fen': 'The initial position (FEN) is invalid.',
        'validation.invalid_fen': 'The position (FEN) is invalid.',
        'validation.invalid_moves': 'Moves must be a list.',
        'validation.invalid_variations': 'Variations must be a list.',
        'validation.invalid_pgn': 'PGN must be text or null.',
        'validation.invalid_move_history': 'Move history must be a list of moves.',
        'validation.invalid_uci': 'Move must be in UCI format.',
        'validation.invalid_color': 'Invalid bottom color.',
        'validation.invalid_turn': 'Invalid side to move.',
        'validation.invalid_image': 'Image is required.',
        'validation.invalid_image_type': 'File must be a jpeg, jpg, png or webp image.',
        'validation.image_too_large': 'Image is too large (maximum 10 MB).',
        'validation.image_processing': 'Could not process the image.',
        'validation.invalid_json': 'Request body is not valid JSON.',
        'validation.invalid_metadata': 'Metadata must be a JSON object.',
        'validation.metadata_too_large': 'Metadata is too large.',
        'validation.invalid_platform': 'Platform must be lichess or chesscom.',
        'validation.invalid_import_mode': 'Import mode must be user or game.',
        'validation.unsupported_chesscom_game_import':
            'Chess.com games must be imported by username and month.',
        'validation.invalid_username': 'Username contains invalid characters.',
        'validation.invalid_game_url': 'Enter a valid Lichess game URL or 8-character game ID.',
        'validation.invalid_result': 'Invalid result filter.',
        'error.remote_unavailable': 'Could not contact the remote chess service.',
        'error.remote_failed': 'The remote chess service returned HTTP {status}.',
        'error.remote_not_found': 'Games not found on the remote service.',
        'error.remote_invalid_response': 'The remote service returned an invalid response.',
        'error.remote_no_games': 'No finished games with PGN were found.',
        'error.puzzle_unavailable': 'Could not contact the Lichess puzzle service.',
        'error.puzzle_failed': 'Lichess puzzle service returned HTTP {status}.',
        'error.puzzle_invalid': 'Lichess returned an invalid daily puzzle.',
        'error.catalog_not_found': 'Catalog game not found.',
        'puzzle.game_title': 'Daily puzzle',
        'error.not_found': 'Resource not found.',
        'error.game_not_found': 'Game not found.',
        'error.internal': 'Internal error.',
        'error.chat_empty': 'Write a question for the tutor.',
        'error.screenshot_not_configured':
            'AI screenshot recognition is not configured. Configure LLM_BASE_URL and LLM_API_KEY (with a vision model), or create the game by pasting a FEN manually.',
        'error.screenshot_failed': 'Could not recognize the position: {message}',
        'game.default_title': 'Game',
        'stockfish.missing':
            'Stockfish is not installed. Configure STOCKFISH_PATH or run bin/install-stockfish.sh.',
        'stockfish.start_failed': 'Could not start Stockfish.',
        'stockfish.timeout': 'The chess engine took too long to respond.',
        'stockfish.comm_failed': 'Could not communicate with Stockfish.',
        'stockfish.exited': 'Stockfish exited unexpectedly.',
        'game.already_over': 'The game is already over; no moves available.',
        'engine.no_legal_move': 'The engine could not find a legal move.',
        'engine.apply_failed': 'Could not apply the engine move.',
        'move.illegal': 'The move is not legal in the given position.',
        'llm.not_configured':
            'The AI tutor is not configured (missing LLM_BASE_URL and/or LLM_API_KEY).',
        'llm.contact_failed': 'Could not contact the AI provider: {message}',
        'llm.http_error': 'The AI provider returned HTTP {status}: {body}',
        'llm.invalid_response': 'The AI provider returned an invalid response.',
        'llm.empty_response': 'The AI provider returned an empty response.',
        'llm.empty_response_hint':
            ' The model exhausted max_tokens before replying; increase LLM_VISION_MAX_TOKENS or use a non-reasoning model.',
        'screenshot.vision_not_configured':
            'Vision recognition is not configured (missing LLM_BASE_URL and/or LLM_API_KEY).',
        'screenshot.bottom_hint': 'The user indicates that {side} is at the bottom edge of the board.\n',
        'screenshot.side_hint': 'The user indicates that {side} is to move.\n',
        'screenshot.no_position': 'The AI did not return a recognizable position.',
        'screenshot.invalid_fen': 'The returned FEN is invalid; review or fix it manually.',
        'labels.best': 'Best move',
        'labels.excellent': 'Excellent',
        'labels.good': 'Good',
        'labels.inaccuracy': 'Inaccuracy',
        'labels.mistake': 'Mistake',
        'labels.blunder': 'Blunder',
        'color.white_lower': 'white',
        'color.black_lower': 'black',
        'color.white_cap': 'White',
        'color.black_cap': 'Black',
        'tutor.system_prompt':
            'You are a chess tutor for a player who wants to learn. Always answer in clear, friendly, concise English.\nUse algebraic notation (SAN) for moves (for example: Nf3, Qxf7+, O-O).\nBase your answer on the provided chess engine analysis: do not invent moves or evaluations. If you are unsure, say so.\nYour goal is to help the player understand the idea behind moves, not just copy the solution.',
        'tutor.hint_instruction_1':
            'Level 1 (soft hint): DO NOT reveal the exact move or destination square. Give a conceptual clue or a question that helps the player find the idea (what kind of move to look for: capture, check, castling, piece improvement, etc.). Maximum 2 sentences.',
        'tutor.hint_instruction_2':
            'Level 2 (medium hint): indicate which piece to move and its square, but DO NOT mention the destination square or the exact move name. Maximum 2 sentences.',
        'tutor.hint_instruction_3':
            'Level 3 (solution): state the exact move in SAN and explain the main idea in one sentence. Maximum 2 sentences.',
        'tutor.task': 'Task: {instructions}',
        'tutor.explain_player_move': "Player's move ({color}): {san} (UCI {uci})\n",
        'tutor.result_fen': 'Resulting position (FEN): {fen}\n',
        'tutor.eval_before': 'Evaluation before ({color} perspective): {eval}\n',
        'tutor.eval_after': 'Evaluation after ({color} perspective): {eval}\n',
        'tutor.loss': 'Estimated loss: {loss} pawns\n',
        'tutor.classification': 'Classification: {label}\n',
        'tutor.engine_best': 'Engine best move: {best}\n',
        'tutor.explain_task':
            "Task: explain in 2 or 3 sentences why the player's move is {label}. If it was not the best, say which move was best and what idea or threat it had. Use beginner-friendly language, no long variations. Do not use lists or markdown.",
        'tutor.question': "Player's question: {message}\n\n",
        'tutor.chat_task':
            'Task: answer the question using the engine analysis. Keep it brief (maximum 4 sentences or a short list). If the user asks what to move, you may state the best move and explain why.',
        'tutor.line': 'Line {n} (eval {eval}): {san}\n',
        'context.header': 'Current position data:\n',
        'context.fen': 'FEN: {fen}\n',
        'context.side': 'Side to move: {side}\n',
        'context.move_number': 'Move number: {number}\n',
        'context.in_check': 'In check: {value}\n',
        'context.state': 'State: {value}\n',
        'context.last_moves': 'Last moves (SAN): {history}\n',
        'context.eval': "Engine evaluation (from White's perspective): {eval}\n",
        'context.best_move': 'Engine best move: {best}\n',
        'context.lines': 'Principal lines:\n{lines}',
        'context.legal': 'Legal moves (SAN): {moves}',
        'context.none': 'none',
        'context.yes': 'yes',
        'context.no': 'no',
        'context.playing': 'in progress',
        'context.checkmate': 'checkmate',
        'context.stalemate': 'stalemate',
        'context.draw': 'draw',
        'hint.finished': 'The position is already over; there are no moves to suggest.',
        'hint.clue.king': 'your king may be safer if you castle.',
        'hint.clue.capture': 'there may be a good capture; check which piece you can take with advantage.',
        'hint.clue.promotion': 'a pawn is about to promote; look at that option.',
        'hint.clue.check': 'look for a check that gains time or improves your position.',
        'hint.clue.default': 'look for the move that improves your pieces and controls key squares.',
        'hint.level1': 'Hint: {clue} Evaluation ({eval}) {situation}.',
        'hint.level2':
            'The best idea is to move your {piece} (currently on {from}). Check which square is best.',
        'hint.level3': 'Play {san} ({from}→{to}). Evaluation: {eval}.',
        'piece.king': 'king',
        'piece.queen': 'queen',
        'piece.rook': 'rook',
        'piece.bishop': 'bishop',
        'piece.knight': 'knight',
        'piece.pawn': 'pawn',
        'piece.castle': 'castle',
        'explain.best':
            'You played {san}: it is the best move according to the engine. Your evaluation is now {after}.',
        'explain.excellent':
            'You played {san}: {label}. Your evaluation went from {before} to {after}.',
        'explain.other':
            'You played {san}: {label}. Your evaluation went from {before} to {after} (you lost {loss} evaluation points; 1.00 equals one pawn).',
        'explain.best_was': ' The best move was {best}',
        'explain.with_line': ', with the line {line}',
        'chat.unconfigured':
            'The conversational AI tutor is not configured, so I am answering with the engine: the best move is {best}. The evaluation is {eval} (from White\'s perspective). For richer explanations, configure LLM_BASE_URL and LLM_API_KEY.',
        'chat.finished':
            'The position is already over ({eval}). There are no more moves to analyze.',
        'situation.mate_for_black': 'indicates checkmate for Black',
        'situation.mate_for_white': 'indicates checkmate for White',
        'situation.clearly_white': 'clearly favors White',
        'situation.clearly_black': 'clearly favors Black',
        'situation.balanced': 'is balanced',
        'situation.favors_white': 'favors White',
        'situation.favors_black': 'favors Black',
        'eval.mate0_white_mated': 'M0 (White is checkmated)',
        'eval.mate0_black_mated': 'M0 (Black is checkmated)',
        'eval.mate_white': 'M{value} (mate for White)',
        'eval.mate_black': 'M{value} (mate for Black)',
        'screenshot.prompt': `You are an expert at recognizing chess positions from screenshots (Lichess, Chess.com, printed boards, etc.).

Analyze the image and return the position in FEN format. {hints}
FEN rules:
- First field: piece placement, 8 rows separated by "/" from rank 8 to rank 1. White pieces in uppercase (K Q R B N P), Black pieces in lowercase (k q r b n p), empty squares with numbers 1 to 8. Starting position example: rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR.
- Second field: "w" if White to move or "b" if Black to move. If it is not obvious from the clock, last highlighted move or turn indicator, use "w".
- Third field: castling rights. If the king and rooks are on their starting squares, assume the standard rights that make sense (KQkq, or only the ones still possible); if the position is clearly not the start or rooks are missing, use "-".
- Fourth field: en passant square, or "-" if unsure.
- Fifth field: halfmove clock, use "0" if not visible. Sixth field: fullmove number, use "1" if not visible.

Respond ONLY with a valid JSON object, without markdown, with this exact shape:
{"fen":"<complete FEN>","confidence":0.0,"notes":"<brief observation or empty string>","bottom_color":"white|black|unknown"}`,
        'screenshot.side_white': 'White',
        'screenshot.side_black': 'Black',
    },
    es: {
        'validation.integer': 'Debe ser un número entero.',
        'validation.range': 'Debe estar entre {min} y {max}.',
        'validation.required': 'El campo es obligatorio.',
        'validation.string': 'Debe ser texto.',
        'validation.max': 'No puede superar los {max} caracteres.',
        'validation.invalid_source': 'El origen no es válido.',
        'validation.invalid_mode': 'El modo no es válido.',
        'validation.invalid_orientation': 'La orientación no es válida.',
        'validation.invalid_initial_fen': 'La posición inicial (FEN) no es válida.',
        'validation.invalid_fen': 'La posición (FEN) no es válida.',
        'validation.invalid_moves': 'Las jugadas deben ser una lista.',
        'validation.invalid_variations': 'Las variantes deben ser una lista.',
        'validation.invalid_pgn': 'El PGN debe ser texto o nulo.',
        'validation.invalid_move_history': 'El historial debe ser una lista de jugadas.',
        'validation.invalid_uci': 'La jugada debe estar en formato UCI.',
        'validation.invalid_color': 'El color inferior no es válido.',
        'validation.invalid_turn': 'El turno no es válido.',
        'validation.invalid_image': 'La imagen es obligatoria.',
        'validation.invalid_image_type': 'El archivo debe ser una imagen jpeg, jpg, png o webp.',
        'validation.image_too_large': 'La imagen es demasiado grande (máximo 10 MB).',
        'validation.image_processing': 'No se pudo procesar la imagen.',
        'validation.invalid_json': 'El cuerpo de la solicitud no es JSON válido.',
        'validation.invalid_metadata': 'Los metadatos deben ser un objeto JSON.',
        'validation.metadata_too_large': 'Los metadatos son demasiado grandes.',
        'validation.invalid_platform': 'La plataforma debe ser lichess o chesscom.',
        'validation.invalid_import_mode': 'El modo de importación debe ser usuario o partida.',
        'validation.unsupported_chesscom_game_import':
            'Las partidas de Chess.com se importan por usuario y mes.',
        'validation.invalid_username': 'El usuario tiene caracteres inválidos.',
        'validation.invalid_game_url': 'Ingresa una URL de partida de Lichess o un ID de 8 caracteres válido.',
        'validation.invalid_result': 'Filtro de resultado inválido.',
        'error.remote_unavailable': 'No se pudo contactar al servicio remoto de ajedrez.',
        'error.remote_failed': 'El servicio remoto de ajedrez respondió HTTP {status}.',
        'error.remote_not_found': 'No se encontraron partidas en el servicio remoto.',
        'error.remote_invalid_response': 'El servicio remoto devolvió una respuesta inválida.',
        'error.remote_no_games': 'No se encontraron partidas terminadas con PGN.',
        'error.puzzle_unavailable': 'No se pudo contactar al servicio de puzzles de Lichess.',
        'error.puzzle_failed': 'El servicio de puzzles de Lichess respondió HTTP {status}.',
        'error.puzzle_invalid': 'Lichess devolvió un puzzle diario inválido.',
        'error.catalog_not_found': 'Partida del catálogo no encontrada.',
        'puzzle.game_title': 'Puzzle del día',
        'error.not_found': 'Recurso no encontrado.',
        'error.game_not_found': 'Partida no encontrada.',
        'error.internal': 'Error interno.',
        'error.chat_empty': 'Escribe una pregunta para el tutor.',
        'error.screenshot_not_configured':
            'El reconocimiento de capturas con IA no está configurado. Configura LLM_BASE_URL y LLM_API_KEY (con un modelo de visión), o crea la partida pegando un FEN manualmente.',
        'error.screenshot_failed': 'No se pudo reconocer la posición: {message}',
        'game.default_title': 'Partida',
        'stockfish.missing':
            'Stockfish no está instalado. Configura STOCKFISH_PATH o ejecuta bin/install-stockfish.sh.',
        'stockfish.start_failed': 'No se pudo iniciar Stockfish.',
        'stockfish.timeout': 'El motor de ajedrez tardó demasiado en responder.',
        'stockfish.comm_failed': 'No se pudo comunicar con Stockfish.',
        'stockfish.exited': 'Stockfish terminó inesperadamente.',
        'game.already_over': 'La partida ya terminó; no hay jugadas disponibles.',
        'engine.no_legal_move': 'El motor no encontró una jugada legal.',
        'engine.apply_failed': 'No se pudo aplicar la jugada del motor.',
        'move.illegal': 'La jugada no es legal en la posición indicada.',
        'llm.not_configured':
            'El tutor IA no está configurado (faltan LLM_BASE_URL y/o LLM_API_KEY).',
        'llm.contact_failed': 'No se pudo contactar al proveedor de IA: {message}',
        'llm.http_error': 'El proveedor de IA respondió HTTP {status}: {body}',
        'llm.invalid_response': 'El proveedor de IA devolvió una respuesta inválida.',
        'llm.empty_response': 'El proveedor de IA devolvió una respuesta vacía.',
        'llm.empty_response_hint':
            ' El modelo agotó max_tokens antes de responder; sube LLM_VISION_MAX_TOKENS o usa un modelo sin razonamiento.',
        'screenshot.vision_not_configured':
            'El reconocimiento por visión no está configurado (faltan LLM_BASE_URL y/o LLM_API_KEY).',
        'screenshot.bottom_hint': 'El usuario indica que en el borde inferior del tablero están {side}.\n',
        'screenshot.side_hint': 'El usuario indica que mueven {side}.\n',
        'screenshot.no_position': 'La IA no devolvió una posición reconocible.',
        'screenshot.invalid_fen': 'El FEN devuelto no es válido; revísalo o corrígelo manualmente.',
        'labels.best': 'Mejor jugada',
        'labels.excellent': 'Excelente',
        'labels.good': 'Buena',
        'labels.inaccuracy': 'Imprecisión',
        'labels.mistake': 'Error',
        'labels.blunder': 'Error grave',
        'color.white_lower': 'blancas',
        'color.black_lower': 'negras',
        'color.white_cap': 'blancas',
        'color.black_cap': 'negras',
        'tutor.system_prompt':
            'Eres un tutor de ajedrez para un jugador que quiere aprender. Respondes siempre en español neutro de Latinoamérica, con un tono cercano y breve.\nUsa notación algebraica (SAN) para las jugadas (por ejemplo: Cf3, Dxf7+, O-O).\nBásate en el análisis del motor de ajedrez que se te proporciona: no inventes jugadas ni evaluaciones. Si no estás seguro de algo, dilo.\nTu objetivo es que el jugador entienda la idea detrás de las jugadas, no solo que copie la solución.',
        'tutor.hint_instruction_1':
            'Nivel 1 (pista suave): NO reveles la jugada exacta ni la casilla de destino. Dale una pista conceptual o una pregunta que lo ayude a encontrar la idea (qué tipo de jugada buscar: captura, jaque, enroque, mejora de pieza, etc.). Máximo 2 oraciones.',
        'tutor.hint_instruction_2':
            'Nivel 2 (pista media): indica qué pieza conviene mover y desde qué casilla está, pero NO digas la casilla de destino ni el nombre exacto de la jugada. Máximo 2 oraciones.',
        'tutor.hint_instruction_3':
            'Nivel 3 (solución): di la jugada exacta en SAN y explica en una oración la idea principal. Máximo 2 oraciones.',
        'tutor.task': 'Tarea: {instructions}',
        'tutor.explain_player_move': 'Jugada del jugador ({color}): {san} (UCI {uci})\n',
        'tutor.result_fen': 'Posición resultante (FEN): {fen}\n',
        'tutor.eval_before': 'Evaluación antes (perspectiva {color}): {eval}\n',
        'tutor.eval_after': 'Evaluación después (perspectiva {color}): {eval}\n',
        'tutor.loss': 'Pérdida estimada: {loss} peones\n',
        'tutor.classification': 'Clasificación: {label}\n',
        'tutor.engine_best': 'Mejor jugada del motor: {best}\n',
        'tutor.explain_task':
            'Tarea: explica en 2 o 3 oraciones por qué la jugada del jugador es {label}. Si no fue la mejor, di cuál era la mejor y qué idea o amenaza tenía. Usa lenguaje para principiante, sin variantes largas. No uses listas ni markdown.',
        'tutor.question': 'Pregunta del jugador: {message}\n\n',
        'tutor.chat_task':
            'Tarea: responde la pregunta usando el análisis del motor. Sé breve (máximo 4 oraciones o una lista corta). Si pregunta qué mover, puedes indicar la mejor jugada y explicar por qué.',
        'tutor.line': 'Línea {n} (eval {eval}): {san}\n',
        'context.header': 'Datos de la posición actual:\n',
        'context.fen': 'FEN: {fen}\n',
        'context.side': 'Lado a mover: {side}\n',
        'context.move_number': 'Número de jugada: {number}\n',
        'context.in_check': 'En jaque: {value}\n',
        'context.state': 'Estado: {value}\n',
        'context.last_moves': 'Últimas jugadas (SAN): {history}\n',
        'context.eval': 'Evaluación del motor (perspectiva de las blancas): {eval}\n',
        'context.best_move': 'Mejor jugada del motor: {best}\n',
        'context.lines': 'Líneas principales:\n{lines}',
        'context.legal': 'Jugadas legales (SAN): {moves}',
        'context.none': 'ninguna',
        'context.yes': 'sí',
        'context.no': 'no',
        'context.playing': 'en juego',
        'context.checkmate': 'jaque mate',
        'context.stalemate': 'tablas por ahogado',
        'context.draw': 'tablas',
        'hint.finished': 'La posición ya está terminada; no hay jugadas para sugerir.',
        'hint.clue.king': 'tu rey puede estar más seguro si enrocas.',
        'hint.clue.capture': 'hay una captura que parece convenir; revisa qué pieza puedes tomar con ventaja.',
        'hint.clue.promotion': 'un peón está a punto de coronar; mira esa opción.',
        'hint.clue.check': 'busca un jaque que gane tiempo o mejore tu posición.',
        'hint.clue.default': 'fíjate qué jugada mejora la ubicación de tus piezas y controla las casillas clave.',
        'hint.level1': 'Pista: {clue} La evaluación ({eval}) {situation}.',
        'hint.level2':
            'La mejor idea pasa por mover tu {piece} (está en {from}). Fíjate a qué casilla conviene llevarla.',
        'hint.level3': 'Juega {san} ({from}→{to}). Evaluación: {eval}.',
        'piece.king': 'rey',
        'piece.queen': 'dama',
        'piece.rook': 'torre',
        'piece.bishop': 'alfil',
        'piece.knight': 'caballo',
        'piece.pawn': 'peón',
        'piece.castle': 'enroque',
        'explain.best':
            'Jugaste {san}: es la mejor jugada según el motor. La evaluación para ti quedó en {after}.',
        'explain.excellent':
            'Jugaste {san}: {label}. La evaluación para ti pasó de {before} a {after}.',
        'explain.other':
            'Jugaste {san}: {label}. La evaluación para ti pasó de {before} a {after} (perdiste {loss} puntos de evaluación; 1.00 equivale a un peón).',
        'explain.best_was': ' La mejor era {best}',
        'explain.with_line': ', con la línea {line}',
        'chat.unconfigured':
            'El tutor conversacional con IA no está configurado, así que respondo con el motor: la mejor jugada es {best}. La evaluación es {eval} (perspectiva de las blancas). Para recibir explicaciones más completas, configura LLM_BASE_URL y LLM_API_KEY.',
        'chat.finished':
            'La posición ya está terminada ({eval}). No hay más jugadas para analizar.',
        'situation.mate_for_black': 'indica mate para las negras',
        'situation.mate_for_white': 'indica mate para las blancas',
        'situation.clearly_white': 'favorece claramente a las blancas',
        'situation.clearly_black': 'favorece claramente a las negras',
        'situation.balanced': 'está equilibrada',
        'situation.favors_white': 'favorece a las blancas',
        'situation.favors_black': 'favorece a las negras',
        'eval.mate0_white_mated': 'M0 (blancas en jaque mate)',
        'eval.mate0_black_mated': 'M0 (negras en jaque mate)',
        'eval.mate_white': 'M{value} (mate de las blancas)',
        'eval.mate_black': 'M{value} (mate de las negras)',
        'screenshot.prompt': `Eres un experto en reconocimiento de posiciones de ajedrez a partir de capturas de pantalla (Lichess, Chess.com, tableros impresos, etc.).

Analiza la imagen y devuelve la posición en formato FEN. {hints}
Reglas para el FEN:
- Primer campo: colocación de piezas, 8 filas separadas por "/" desde la fila 8 hasta la fila 1. Piezas blancas en mayúsculas (K Q R B N P), negras en minúsculas (k q r b n p), casillas vacías con números del 1 al 8. Ejemplo de posición inicial: rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR.
- Segundo campo: "w" si mueven las blancas o "b" si mueven las negras. Si no es evidente por el reloj, el último movimiento resaltado o el indicador de turno, usa "w".
- Tercer campo: derechos de enroque. Si el rey y las torres están en sus casillas iniciales, asume los derechos estándar que correspondan (KQkq, o solo los que sigan teniendo sentido); si la posición no es claramente inicial o faltan torres, usa "-".
- Cuarto campo: casilla de captura al paso, o "-" si no estás seguro.
- Quinto campo: contador de medios movimientos, usa "0" si no es visible. Sexto campo: número de jugada completa, usa "1" si no es visible.

Responde ÚNICAMENTE con un objeto JSON válido, sin markdown, con esta forma exacta:
{"fen":"<FEN completo>","confidence":0.0,"notes":"<observación breve en español, o cadena vacía>","bottom_color":"white|black|unknown"}`,
        'screenshot.side_white': 'las blancas',
        'screenshot.side_black': 'las negras',
    },
};

export function t(lang, key, vars = {}) {
    const locale = normalizeLanguage(lang);
    const template = messages[locale]?.[key] ?? messages.en[key] ?? key;
    return String(template).replace(/\{(\w+)\}/g, (match, name) =>
        Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : match,
    );
}
