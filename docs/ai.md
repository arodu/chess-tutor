# AI & Stockfish

## Stockfish levels and approximate Elo

The 20 levels (`Skill Level` 0–20) are kept and the UI shows an approximate Elo
equivalent. Stockfish does not define official Elo for `Skill Level`; this is a
reference to help pick difficulty. Level 20 is full strength.

| Level | Label      | Approx. Elo |
| ----: | :--------- | ----------: |
|     0 | Beginner   |         600 |
|     1 | Beginner   |         750 |
|     2 | Beginner   |         900 |
|     3 | Beginner   |        1050 |
|     4 | Easy       |        1200 |
|     5 | Easy       |        1350 |
|     6 | Easy       |        1500 |
|     7 | Easy       |        1650 |
|     8 | Medium     |        1800 |
|     9 | Medium     |        1950 |
|    10 | Medium     |        2100 |
|    11 | Medium     |        2250 |
|    12 | Hard       |        2400 |
|    13 | Hard       |        2500 |
|    14 | Hard       |        2600 |
|    15 | Hard       |        2700 |
|    16 | Expert     |        2780 |
|    17 | Expert     |        2850 |
|    18 | Expert     |        2920 |
|    19 | Expert     |        3000 |
|    20 | Expert     |       3200+ |

## How the AI works

The tutor combines two layers:

1. **Stockfish (always):** objective calculation of evaluation, best move and
   principal lines. If no LLM is configured, every feature still works with
   deterministic explanations generated from the engine, including chat.
2. **LLM (optional):** writes pedagogical explanations and recognizes
   screenshots. Configure an OpenAI-compatible provider with environment
   variables:

``` env
LLM_BASE_URL=http://llm-gateway:4010/v1   # internal gateway in the homelab
# or direct: https://opencode.ai/inference/openai/v1
LLM_API_KEY=...
LLM_MODEL=fast
LLM_ANALYSIS_MODEL=fast        # optional faster model for game review summaries
LLM_VISION_MODEL=vision
```

`LLM_ANALYSIS_MODEL` is used only for the full-game review summary and falls
back to `LLM_MODEL` when empty. With OpenCode Console, the faster DeepSeek
variants are `deepseek-v4.1-flash-fast` and
`deepseek-v4.1-flash-ultra-fast`; the latter is recommended for game analysis so
the review loads faster.

The LLM key is configured server-side only; there is no per-user API key field
in the UI.

With OpenCode Console, the recommended vision model is `gemini-3.8-flash`
(fast and accurate at reading boards); `deepseek-v4.1-flash` works for text but,
as a reasoning model, may exhaust `LLM_VISION_MAX_TOKENS` with complex
screenshots (for example vertical phone screenshots). If the LLM fails or is
not configured, the backend falls back to the engine without breaking the
experience.

Screenshots are resized in the browser to a maximum of 1800 px (JPEG) before
upload. The FEN returned by the model is normalized and validated on the
server; if invalid, the UI shows it for manual correction.

The UI and tutor replies support English and Spanish; backend prompts instruct
Spanish responses in neutral Latin American Spanish.
