# tools

- `python3 tools/make_sfx.py` — generates `public/assets/sfx/{correct,wrong,click,newcase,gameover}.wav` (standard library only).
- `node tools/check_models.mjs` — checks every 3D model in `public/assets/models/` has the child names from PRD 7.1, does not share geometry/materials between calls, and stays under 30,000 triangles. Exit code 1 on failure.
