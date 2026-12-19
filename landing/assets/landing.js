(function () {
    const translations = {
        es: {
            'meta.title': 'Chess Tutor — Estudia ajedrez con calma',
            'meta.description':
                'Chess Tutor: juega, analiza, pide pistas y revisa tus partidas con Stockfish y un tutor opcional con IA. Personal, autohospedado e instalable.',
            'meta.ogImageAlt': 'Chess Tutor: tablero de ajedrez y la frase Study chess with calm.',
            'a11y.skip': 'Saltar al contenido',
            'a11y.switchLang': 'Cambiar idioma',
            'a11y.switchTheme': 'Cambiar tema',
            'nav.features': 'Funciones',
            'nav.showcase': 'La app',
            'nav.how': 'Cómo funciona',
            'nav.docs': 'Documentación',
            'hero.eyebrow': 'Estudio de ajedrez · Motor local · IA opcional',
            'hero.titleA': 'Estudia ajedrez',
            'hero.titleB': 'con calma.',
            'hero.titleC': 'Entiende cada jugada.',
            'hero.lead':
                'Un tutor personal para jugar, analizar y revisar tus partidas. Stockfish trabaja en tu propia instancia, las pistas te acompañan paso a paso y la IA es una opción, no una obligación.',
            'hero.ctaFeatures': 'Ver funciones',
            'hero.ctaDocs': 'Ver documentación',
            'hero.point1': 'Stockfish local',
            'hero.point2': 'Interfaz ES / EN',
            'hero.point3': 'Instalable como PWA',
            'hero.point4': 'Temas claro y oscuro',
            'hero.opponentSub': 'Nivel 5 · Motor local',
            'hero.yourTurn': 'Tu turno',
            'hero.you': 'Tú',
            'hero.youSub': 'Estudio · Partida rápida',
            'hero.analysisBadge': 'En análisis',
            'hero.chipEval': 'Evaluación actual',
            'hero.chipHint': 'Pista nivel 2',
            'hero.chipHintSub': 'Desarrolla el caballo',
            'stats.1': 'Análisis del motor en tu propia instancia',
            'stats.2v': '3 niveles',
            'stats.2': 'Pistas de idea, pieza y jugada exacta',
            'stats.3v': '6 temas',
            'stats.3': 'Diseños visuales claros y oscuros',
            'stats.4': 'Interfaz y respuestas bilingües',
            'features.kicker': 'Funciones',
            'features.title': 'Todo lo que necesitas para estudiar mejor',
            'features.lead':
                'Desde una partida rápida contra Stockfish hasta la revisión completa de una partida importada. Cada herramienta aparece cuando la necesitas.',
            'features.f1.title': 'Análisis a demanda',
            'features.f1.desc':
                'Evaluación, barra de ventaja, mejores líneas y flechas en el tablero sin frenar el ritmo de la partida.',
            'features.f2.title': 'Pistas y tutor',
            'features.f2.tag': 'IA opcional',
            'features.f2.desc':
                'Tres niveles de ayuda, explicaciones de jugadas y un chat que entiende la posición actual. Funciona incluso sin IA configurada.',
            'features.f3.title': 'Revisión de partida',
            'features.f3.tag': 'Cacheado',
            'features.f3.desc':
                'Precisión, clasificación de jugadas, momentos clave y reproducción guiada con comentarios que se detienen en los errores importantes.',
            'features.f4.title': 'Variantes y estudio',
            'features.f4.tag': 'Línea principal intacta',
            'features.f4.desc':
                'Prueba ideas sin perder la línea principal, mueves ambos bandos en modo estudio y guardas tus variantes con la partida.',
            'features.f5.title': 'Importación y catálogo',
            'features.f5.tag': 'Multi-fuente',
            'features.f5.desc':
                'Empieza desde FEN, captura, PGN, Lichess, Chess.com o busca partidas clásicas en el catálogo histórico local.',
            'features.f6.title': 'Puzzle diario y extras',
            'features.f6.tag': 'PWA instalable',
            'features.f6.desc':
                'Puzzle de Lichess como partida efímera, exportación a PNG, PGN, FEN o JSON, temas visuales y multiusuario opcional.',
            'showcase.kicker': 'La aplicación',
            'showcase.title': 'Pensada para estudiar, no para distraerse',
            'showcase.lead':
                'Una interfaz tranquila, con la información justa en cada momento y una vista móvil cómoda para jugar y revisar desde el teléfono.',
            'showcase.review.title': 'Revisión guiada',
            'showcase.review.desc':
                'Comentario de la jugada, clasificación, evaluación y tira horizontal de jugadas para recorrer la partida paso a paso.',
            'showcase.review.window': 'Revisión de partida',
            'showcase.review.badge': 'Mejor jugada',
            'showcase.review.comment':
                'Buena elección: mantienes la iniciativa y la evaluación sigue equilibrada.',
            'showcase.mobile.title': 'Vista móvil compacta',
            'showcase.mobile.desc':
                'Tablero protagonista, jugadas en hojas desplegables y revisión con comentario arriba y jugadas deslizables debajo.',
            'showcase.mobile.opponentSub': 'Nivel 5',
            'showcase.mobile.badge': 'Jaque mate',
            'how.kicker': 'Cómo funciona',
            'how.title': 'Tres pasos para entender la partida',
            'how.s1.title': 'Elige una posición o una partida',
            'how.s1.desc':
                'Empieza una partida rápida, carga un FEN, importa de Lichess o Chess.com, sube un PGN o busca un clásico en el catálogo.',
            'how.s2.title': 'Juega y consulta cuando quieras',
            'how.s2.desc':
                'Pide pistas de a poco, analiza la posición o charla con el tutor. Nada se ejecuta solo si no lo pides.',
            'how.s3.title': 'Revisa y mejora',
            'how.s3.desc':
                'Mira precisión, errores y momentos clave, reproduce la revisión y vuelve a las posiciones importantes cuando quieras.',
            'docs.kicker': 'Documentación',
            'docs.title': 'La parte técnica, en su propio espacio',
            'docs.lead':
                'Autohospedaje, API, arquitectura, IA y desarrollo. Separamos la guía de usuario de la referencia técnica para que llegues rápido a lo que buscas.',
            'docs.all': 'Ver toda la documentación',
            'docs.c1.title': 'Guía de funciones',
            'docs.c1.desc': 'Qué hace la app, en detalle.',
            'docs.c2.title': 'Autohospedaje',
            'docs.c2.desc': 'Docker Compose, proxy inverso y autenticación.',
            'docs.c3.title': 'Stockfish e IA',
            'docs.c3.desc': 'Niveles del motor y configuración opcional del LLM.',
            'docs.c4.title': 'Referencia de API',
            'docs.c4.desc': 'Endpoints, autenticación y respuestas.',
            'docs.c5.title': 'Desarrollo local',
            'docs.c5.desc': 'Instalación, tests, build y catálogo.',
            'docs.c6.title': 'Estructura del proyecto',
            'docs.c6.desc': 'Backend, frontend, temas y locales.',
            'selfhost.kicker': 'Autohospedado',
            'selfhost.title': 'Tus partidas, tus datos.',
            'selfhost.text':
                'Chess Tutor está pensado para correr en tu propio servidor o red privada. Puedes usarlo sin LLM y mantener toda la partida y el análisis en tu máquina.',
            'selfhost.cta1': 'Guía de autohospedaje',
            'selfhost.cta2': 'Ver código en GitHub',
            'selfhost.codeTitle': 'Inicio rápido',
            'selfhost.codeComment': '# Clonar y levantar en tu servidor',
            'footer.tagline': 'Tutor de ajedrez personal y autohospedado.',
            'footer.licenses': 'Licencias',
        },
        en: {
            'meta.title': 'Chess Tutor — Study chess with calm',
            'meta.description':
                'Chess Tutor: play, analyze, ask for hints and review your games with Stockfish and an optional AI tutor. Personal, self-hosted and installable.',
            'meta.ogImageAlt': 'Chess Tutor: chessboard and the phrase Study chess with calm.',
            'a11y.skip': 'Skip to content',
            'a11y.switchLang': 'Switch language',
            'a11y.switchTheme': 'Switch theme',
            'nav.features': 'Features',
            'nav.showcase': 'The app',
            'nav.how': 'How it works',
            'nav.docs': 'Documentation',
            'hero.eyebrow': 'Chess study · Local engine · Optional AI',
            'hero.titleA': 'Study chess',
            'hero.titleB': 'with calm.',
            'hero.titleC': 'Understand every move.',
            'hero.lead':
                'A personal tutor to play, analyze and review your games. Stockfish runs on your own instance, hints guide you step by step and AI is an option, not a requirement.',
            'hero.ctaFeatures': 'Explore features',
            'hero.ctaDocs': 'Read the docs',
            'hero.point1': 'Local Stockfish',
            'hero.point2': 'EN / ES interface',
            'hero.point3': 'Installable PWA',
            'hero.point4': 'Light and dark themes',
            'hero.opponentSub': 'Level 5 · Local engine',
            'hero.yourTurn': 'Your turn',
            'hero.you': 'You',
            'hero.youSub': 'Study · Quick game',
            'hero.analysisBadge': 'Analyzing',
            'hero.chipEval': 'Current evaluation',
            'hero.chipHint': 'Level 2 hint',
            'hero.chipHintSub': 'Develop the knight',
            'stats.1': 'Engine analysis on your own instance',
            'stats.2v': '3 levels',
            'stats.2': 'Idea, piece and exact-move hints',
            'stats.3v': '6 themes',
            'stats.3': 'Clear light and dark visual designs',
            'stats.4': 'Bilingual interface and responses',
            'features.kicker': 'Features',
            'features.title': 'Everything you need to study better',
            'features.lead':
                'From a quick game against Stockfish to the full review of an imported game. Each tool appears when you need it.',
            'features.f1.title': 'On-demand analysis',
            'features.f1.desc':
                'Evaluation, advantage bar, best lines and board arrows without slowing down the game.',
            'features.f2.title': 'Hints and tutor',
            'features.f2.tag': 'Optional AI',
            'features.f2.desc':
                'Three hint levels, move explanations and a chat that understands the current position. Works even without AI configured.',
            'features.f3.title': 'Game review',
            'features.f3.tag': 'Cached',
            'features.f3.desc':
                'Accuracy, move classification, key moments and guided playback with comments that pause on important mistakes.',
            'features.f4.title': 'Variations and study',
            'features.f4.tag': 'Main line intact',
            'features.f4.desc':
                'Try ideas without losing the main line, move both sides in study mode and save your variations with the game.',
            'features.f5.title': 'Import and catalog',
            'features.f5.tag': 'Multi-source',
            'features.f5.desc':
                'Start from FEN, screenshot, PGN, Lichess, Chess.com or search classic games in the local historical catalog.',
            'features.f6.title': 'Daily puzzle and extras',
            'features.f6.tag': 'Installable PWA',
            'features.f6.desc':
                'Lichess puzzle as an ephemeral game, PNG/PGN/FEN/JSON export, visual themes and optional multi-user accounts.',
            'showcase.kicker': 'The app',
            'showcase.title': 'Built for study, not distraction',
            'showcase.lead':
                'A calm interface with just the right information at each moment and a comfortable mobile view to play and review on your phone.',
            'showcase.review.title': 'Guided review',
            'showcase.review.desc':
                'Move comment, classification, evaluation and a horizontal move strip to go through the game step by step.',
            'showcase.review.window': 'Game review',
            'showcase.review.badge': 'Best move',
            'showcase.review.comment':
                'Good choice: you keep the initiative and the evaluation stays balanced.',
            'showcase.mobile.title': 'Compact mobile view',
            'showcase.mobile.desc':
                'Board first, moves in bottom sheets and review with the comment above and swipeable moves below.',
            'showcase.mobile.opponentSub': 'Level 5',
            'showcase.mobile.badge': 'Checkmate',
            'how.kicker': 'How it works',
            'how.title': 'Three steps to understand the game',
            'how.s1.title': 'Pick a position or a game',
            'how.s1.desc':
                'Start a quick game, load a FEN, import from Lichess or Chess.com, upload a PGN or search a classic in the catalog.',
            'how.s2.title': 'Play and ask whenever you want',
            'how.s2.desc':
                'Ask for hints step by step, analyze the position or chat with the tutor. Nothing runs unless you ask.',
            'how.s3.title': 'Review and improve',
            'how.s3.desc':
                'Check accuracy, mistakes and key moments, play back the review and return to important positions whenever you want.',
            'docs.kicker': 'Documentation',
            'docs.title': 'The technical side, in its own space',
            'docs.lead':
                'Self-hosting, API, architecture, AI and development. We keep the user guide separate from the technical reference so you get to what you need fast.',
            'docs.all': 'Browse all documentation',
            'docs.c1.title': 'Feature guide',
            'docs.c1.desc': 'What the app does, in detail.',
            'docs.c2.title': 'Self-hosting',
            'docs.c2.desc': 'Docker Compose, reverse proxy and authentication.',
            'docs.c3.title': 'Stockfish and AI',
            'docs.c3.desc': 'Engine levels and optional LLM setup.',
            'docs.c4.title': 'API reference',
            'docs.c4.desc': 'Endpoints, authentication and responses.',
            'docs.c5.title': 'Local development',
            'docs.c5.desc': 'Install, tests, build and catalog.',
            'docs.c6.title': 'Project structure',
            'docs.c6.desc': 'Backend, frontend, themes and locales.',
            'selfhost.kicker': 'Self-hosted',
            'selfhost.title': 'Your games, your data.',
            'selfhost.text':
                'Chess Tutor is meant to run on your own server or private network. You can use it without an LLM and keep games and analysis on your machine.',
            'selfhost.cta1': 'Self-hosting guide',
            'selfhost.cta2': 'View code on GitHub',
            'selfhost.codeTitle': 'Quick start',
            'selfhost.codeComment': '# Clone and run on your server',
            'footer.tagline': 'Personal, self-hosted chess tutor.',
            'footer.licenses': 'Licenses',
        },
    };

    const root = document.documentElement;
    const langButton = document.getElementById('lang-toggle');
    const themeButton = document.getElementById('theme-toggle');

    function stored(key) {
        try {
            return window.localStorage.getItem(key);
        } catch {
            return null;
        }
    }

    function store(key, value) {
        try {
            window.localStorage.setItem(key, value);
        } catch {
            // Private mode or storage disabled: settings just won't persist.
        }
    }

    function initialLanguage() {
        const saved = stored('chess-tutor-landing-lang');
        if (saved === 'es' || saved === 'en') return saved;
        const candidates = Array.isArray(navigator.languages) && navigator.languages.length
            ? navigator.languages
            : [navigator.language || 'en'];
        for (const candidate of candidates) {
            const code = String(candidate || '').toLowerCase();
            if (code.startsWith('es')) return 'es';
            if (code.startsWith('en')) return 'en';
        }
        return 'en';
    }

    let language = initialLanguage();

    function applyLanguage(next) {
        language = next === 'en' ? 'en' : 'es';
        const dict = translations[language];
        root.lang = language;
        document.querySelectorAll('[data-i18n]').forEach((el) => {
            const value = dict[el.dataset.i18n];
            if (value) el.textContent = value;
        });
        document.querySelectorAll('[data-i18n-title]').forEach((el) => {
            const value = dict[el.dataset.i18nTitle];
            if (value) {
                el.setAttribute('title', value);
                el.setAttribute('aria-label', value);
            }
        });
        document.querySelectorAll('[data-i18n-aria]').forEach((el) => {
            const value = dict[el.dataset.i18nAria];
            if (value) el.setAttribute('aria-label', value);
        });
        const metaTitle = dict['meta.title'];
        const metaDescription = dict['meta.description'];
        const ogImageAlt = dict['meta.ogImageAlt'];
        if (metaTitle) {
            document.title = metaTitle;
            document.querySelectorAll('meta[property="og:title"], meta[name="twitter:title"]').forEach((el) => {
                el.setAttribute('content', metaTitle);
            });
        }
        if (metaDescription) {
            document.querySelectorAll('meta[name="description"], meta[property="og:description"], meta[name="twitter:description"]').forEach((el) => {
                el.setAttribute('content', metaDescription);
            });
        }
        if (ogImageAlt) {
            document.querySelectorAll('meta[property="og:image:alt"], meta[name="twitter:image:alt"]').forEach((el) => {
                el.setAttribute('content', ogImageAlt);
            });
        }
        document.querySelectorAll('meta[property="og:locale"]').forEach((el) => {
            el.setAttribute('content', language === 'es' ? 'es_ES' : 'en_US');
        });
        document.querySelectorAll('meta[property="og:locale:alternate"]').forEach((el) => {
            el.setAttribute('content', language === 'es' ? 'en_US' : 'es_ES');
        });
        if (langButton) {
            langButton.textContent = language === 'es' ? 'EN' : 'ES';
            const label = dict['a11y.switchLang'];
            langButton.setAttribute('title', label);
            langButton.setAttribute('aria-label', label);
        }
        store('chess-tutor-landing-lang', language);
    }

    function initialTheme() {
        const saved = stored('chess-tutor-landing-theme');
        if (saved === 'light' || saved === 'dark') return saved;
        return window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches
            ? 'light'
            : 'dark';
    }

    function applyTheme(theme) {
        const next = theme === 'light' ? 'light' : 'dark';
        root.dataset.theme = next;
        const meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.setAttribute('content', next === 'light' ? '#f1f4f4' : '#0c1518');
        store('chess-tutor-landing-theme', next);
    }

    applyLanguage(language);
    applyTheme(initialTheme());

    if (langButton) {
        langButton.addEventListener('click', () => applyLanguage(language === 'es' ? 'en' : 'es'));
    }
    if (themeButton) {
        themeButton.addEventListener('click', () => {
            applyTheme(root.dataset.theme === 'light' ? 'dark' : 'light');
        });
    }

    function initAnalytics() {
        const meta = document.querySelector('meta[name="cf-web-analytics-token"]');
        const token = meta?.getAttribute('content')?.trim();
        if (!token) return;
        const script = document.createElement('script');
        script.defer = true;
        script.src = 'https://static.cloudflareinsights.com/beacon.min.js';
        script.setAttribute('data-cf-beacon', JSON.stringify({ token }));
        document.head.appendChild(script);
    }

    initAnalytics();

    const revealElements = document.querySelectorAll('[data-reveal]');
    if ('IntersectionObserver' in window && revealElements.length) {
        const observer = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => {
                    if (entry.isIntersecting) {
                        entry.target.classList.add('is-visible');
                        observer.unobserve(entry.target);
                    }
                });
            },
            { threshold: 0.08, rootMargin: '0px 0px -40px 0px' },
        );
        revealElements.forEach((el) => observer.observe(el));
    } else {
        revealElements.forEach((el) => el.classList.add('is-visible'));
    }
})();
