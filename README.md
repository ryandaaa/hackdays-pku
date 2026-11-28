# Fix the Circuit!

Fix the Circuit! is an interactive, hardware-free Arduino troubleshooting game where players diagnose broken virtual circuits in plain language. Every round presents a fresh Arduino scenario, buggy C++ sketch, and live 3D workbench powered by Google Gemini and Three.js.

## How to Run

1. Install dependencies (requires Node.js >= 20):
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
3. Get a free Gemini API key from [https://aistudio.google.com](https://aistudio.google.com) and set `GEMINI_API_KEY` in `.env` (leave it empty to test with built-in offline fallback cases).
4. Start the server:
   ```bash
   npm start
   ```
5. Open `http://localhost:3000` in your browser.

## How to Play

1. Choose a difficulty level (**Mudah**, **Sedang**, or **Sulit**) and start a round.
2. Inspect the customer's story, Arduino code, Serial Monitor output, and the 3D virtual board (red STATUS LED, component behavior, and highlighted fault pins).
3. Type your fix in plain Indonesian/English or as a short code snippet and submit.
4. If correct, the board switches to green, components behave properly, and your score & streak increase; if wrong, you lose one life and get a progressive hint.

## Tech Stack

- **Backend**: Node.js, Express, `dotenv`, `@google/genai` (official Google GenAI SDK)
- **AI**: Google Gemini API (`gemini-3.6-flash` / configurable via `GEMINI_MODEL`)
- **Frontend**: Vanilla HTML, CSS, JavaScript (ES modules), Three.js 0.160.0

## How We Use Gemini

- **Dynamic Case Generation (`POST /api/case`)**: Gemini generates original Arduino troubleshooting cases—including the customer story, buggy Arduino C++ sketch, faulty vs. fixed 3D `BoardState`, progressive hints, and accepted fix examples—enforced via structured JSON output (`responseMimeType: "application/json"` and `responseJsonSchema`).
- **Free-Text Answer Evaluation (`POST /api/evaluate`)**: Gemini acts as an intelligent judge that evaluates the player's natural-language or code-snippet fix against the case's root cause, returning structured `{ is_correct, feedback }` JSON while treating player input strictly as untrusted data and resisting prompt injection.
