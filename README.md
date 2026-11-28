# Fix the Circuit!

Fix the Circuit! is an interactive, hardware-free Arduino troubleshooting game where players diagnose and repair broken virtual circuits directly on a 3D workbench. Every round presents a fresh Arduino scenario, C++ sketch, and live 3D board powered by Google Gemini and Three.js.

## How to Run

1. Install dependencies (requires Node.js >= 20):
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
3. Get a free Gemini API key from [https://aistudio.google.com](https://aistudio.google.com) and set `GEMINI_API_KEY` in `.env` (leave it empty to test with built-in offline fallback cases). Set `GAME_MODE=wiring` (default, 3D circuit fixing) or `GAME_MODE=text` (classic free-text debugging).
4. Start the server:
   ```bash
   npm start
   ```
5. Open `http://localhost:3000` in your browser.

## How to Play

1. Choose a difficulty level (**Mudah**, **Sedang**, or **Sulit**) and start a round.
2. Inspect the customer's story, Arduino code (the specification in wiring mode), Serial Monitor output, and the 3D virtual board.
3. Re-plug miswired jumper cables to the right header pins and flip reversed LEDs directly in 3D, then press **Tes Alat** (or type your fix in `GAME_MODE=text`).
4. If correct, the board switches to green, components behave properly, and your score & streak increase; if wrong, you lose one life and get progressive hints and feedback.

## Tech Stack

- **Backend**: Node.js, Express, `dotenv`, `@google/genai` (official Google GenAI SDK)
- **AI**: Google Gemini API (`gemini-3.6-flash` / configurable via `GEMINI_MODEL`)
- **Frontend**: Vanilla HTML, CSS, JavaScript (ES modules), Three.js 0.160.0

## How We Use Gemini

- **Dynamic Case Generation (`POST /api/case`)**: Gemini generates original Arduino troubleshooting cases—including the customer story, Arduino C++ sketch, faulty vs. fixed 3D `BoardState` (including `led_polarity`, `servo`, `fan`, and component `roles`), fault metadata (`WRONG_PIN`, `ANALOG_ON_DIGITAL`, `SWAPPED`, `LED_REVERSED`, `NOT_PWM`), and progressive hints—enforced via structured JSON output (`responseMimeType: "application/json"` and `responseJsonSchema`) and strictly validated server-side.
- **Contextual Feedback, Hints & Answer Evaluation (`POST /api/evaluate`, `POST /api/hint`)**: In wiring mode, the server deterministically verifies the player's pin connections and LED polarity while Gemini generates tailored Indonesian mentoring feedback (without spoiling pin numbers on attempts 1–2) and progressive level-2 learning notes. In classic text mode, Gemini evaluates free-text answers via structured output while resisting prompt injection.
