# Modelroom

A study app for Grades 1 to 12, AP courses and university years 1 to 4+.

- **All 1,001 topics are written in full**: 4,218 chapters and 21,096 questions. `python3 tools/build.py` prints the current counts and any gaps.
- **AP follows College Board's published outlines** for 2026-27. This project is not connected with College Board. Exam formats change, so check them each year.
- **A topic added to the map but not yet written** still opens: Claude writes each chapter on demand, then answers its questions again without the key and drops any where the two disagree. This needs the page to run inside Claude, or on `server.mjs` with a key.

- **Binders** hold one subject for one grade. Open one and it takes you through the whole year in teaching order, one topic after another.
- **My own** turns any file or text into a lesson: PDF, Word, PowerPoint, Excel, e-books, web pages, code, photos and scans, or just a topic. Ideas come one at a time with quick checks, then activities, an explain-it-yourself box, practice and a final test. It needs AI (inside Claude, or `server.mjs` with a key). Sound, video and links cannot be read, and pictures inside documents are skipped.

Every chapter goes **Try it** (when there is a 3D model), **Learn**, **Practice**. A study sheet and a final test (three questions a chapter) close each topic. 90% counts as mastered.

## Run it

Needs Node 22 or later.

    npm install
    cp .env.example .env   # optional: put your Claude API key in .env to turn the AI on
    npm start              # http://localhost:5173
    npm test

Without a key everything works except the AI: the tutor falls back to the lessons' own hints. Any plain file host (`python3 -m http.server`) also works that way.

## Install it on a phone or computer

Open the site in Chrome, Edge, Brave or Samsung Internet and choose Install (on iPhone: Safari, Share, Add to Home Screen). It needs an https address, such as GitHub Pages. Topics you have opened before also work with no connection; AI features need one.

## Put it online with AI

Use a host that runs Node; GitHub Pages cannot keep a key secret. On [Render](https://render.com), choose New, then Blueprint, pick this repository, and paste your key when asked. On any other host, run `npm ci --omit=dev`, start with `node server.mjs`, and set `ANTHROPIC_API_KEY` in the host's own settings. Set `TRUST_PROXY=1` only when the app sits behind the host's proxy.

- **The key pays for every visitor.** The server allows 500 AI requests a day in total and 12 a minute per visitor; change them with `LIMIT_PER_DAY` and `LIMIT_PER_MINUTE`. The daily count restarts when the server does, so also set a spend limit in the Claude Console.
- **My own lessons use the most AI.** Each chapter is a few long requests, and visitors can send up to about 100,000 words at a time. The same limits apply; set `LIMIT_PER_DAY` lower if that worries you. Their text goes to the AI provider and is not stored on the server.
- **Never put the key in a file you commit.** If one leaks, delete it in the Console and make a new one.
- `CLAUDE_MODEL` changes the model (default `claude-opus-5-6`).

## Use an NVIDIA key instead

Put `NVIDIA_API_KEY=` in `.env` and leave `ANTHROPIC_API_KEY` empty. It uses `nvidia/nemotron-3.5-super-vl-120b-a12b`; change that with `NVIDIA_MODEL`. NVIDIA retires hosted models over time, so if the tutor stops answering, check the server's log and pick a current model on [build.nvidia.com](https://build.nvidia.com).

NVIDIA's [trial terms](https://assets.ngc.nvidia.com/products/api-catalog/legal/NVIDIA%20API%20Trial%20Terms%20of%20Service.pdf) allow internal testing only, not production, and no personal data. A public site needs a paid NVIDIA subscription.

## Where things are

- `server.mjs` serves the app and passes AI requests to Claude with your key (`nvidia.mjs` does the same for NVIDIA); `js/tutor/server.js` is the browser's side of it

- `content/map/` every topic by level and subject; `content/*.txt` topics with 3D activities → `topics/*.json`; `content/full/` all others → `topics/pack/*.json`, one file per subject (see `content/README.md`)
- `tools/build.py` compiles the text files; `tools/enrich.py` adds fuller notes to a file in `content/full/`
- `tools/scenes.py` → `scenes/*.json`, reusable model scenes; `js/models/` draws them
- `js/learn/catalog.js` map, search and saved chapters; `js/learn/writer.js` on-demand chapters
- `js/learn/read.js` gets the words out of files; `js/learn/own.js` plans, writes and checks lessons from them; `js/ui/own.js` is the page; `js/learn/library.js` saves them; `vendor/pdf*.js` is Mozilla's PDF.js
- `manifest.json`, `icons/` and `sw.js` make it installable; `sw.js` always prefers the network and uses its saved copy only when offline
- `js/learn/quiz.js` test building and marking; `js/ui/rail.js` the learning path
- `schema/` JSON Schemas for scenes and topics; `docs/ARCHITECTURE.md` how it fits together

Numeric answers are recalculated in `test/answers.test.mjs`. Written content has not been reviewed by a teacher: have one check it, and compare it with your own syllabus, before relying on it in class.
