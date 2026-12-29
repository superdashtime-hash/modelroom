> **Version 2.** Lessons are now split into *scenes* (`scenes/`, one reusable model setup) and *topics* (`topics/`, one grade's full unit that names a scene). A topic has chapters, each with an activity, notes, an example, words, practice and test questions. Most topics come from `content/full/` and are served in packs, `topics/pack/<level>-<subject>.json`, one per subject or AP course, loaded when a topic opens. Where this page says `lessons/` or "step", read topic and chapter. Schemas: `schema/scene.schema.json`, `schema/topic.schema.json`. Address: `#grade-7` or `#year-2` lists a level, `#fractions` opens a topic.

# Architecture

## 1. Information architecture

```
Library ─ Subject ─ Lesson ─ Phase (Explore, Discover, Prove) ─ Step ─ Challenge
                      │
                      └─ Scene = Model + State (params, layers, explode, section, time) + Camera
```

Two screens. The **topics page** shows one card per subject, with progress. Opening a card leads to the **lesson screen**, with one way back. The address picks the screen (`#heart`), so the browser's Back button works.

The lesson screen does the work. The model fills it, and everything else is a view of the same scene state.

| Surface | Reads | Writes |
|---|---|---|
| Stage | live state | selection, camera, notes |
| Lesson rail | lesson file, measures | state, camera, highlight, progress |
| Controls | params, layers, measures | state |
| Tutor | snapshot of state, selection, step | highlight, params (guarded) |
| Later: Teacher view | progress events | assignments, chosen steps |

The rule that holds it together: **`target` is what someone asked for, `live` eases toward it, and both the picture and the readouts come from `live`.** A slider, a lesson step and the tutor all call the same `store.set(patch)`.

### Learning design, and where it lives in the code

- **Explore** has no formula and asks an open question. **Discover** has a challenge answered *on the model*. **Prove** shows the notation, after the learner has produced the result. Younger grades see the formula only once they have solved the step; high school and up see it at once.
- Wrong answers get feedback about that specific choice (`wrong`, `feedback`), then hints one at a time.
- Success messages name the idea used; they do not praise the learner.
- Part names are not shown on hover while a “click the…” challenge is open.
- Text comes in two depths (`simple`, `formal`), chosen by grade.
- Simplifications are stated beside every model (`model.note`).

## 2. Tech stack

| Layer | Starter (this folder) | Production | Why |
|---|---|---|---|
| 3D | Three.js, plain modules | Same engine, bundled with Vite + TypeScript | Models stay framework-free, testable and reusable |
| App shell | Small DOM modules | Next.js or Vite + React; mount `Stage` in one `useEffect` | Library, accounts and teacher pages benefit from React |
| State | `store.js` | Zustand, same shape | Survives outside React's render loop |
| Assets | Procedural | glTF + Draco/KTX2 on a CDN | Use for scanned anatomy; keep mesh names equal to part ids |
| Content | JSON files | JSON in Postgres, versioned; authoring tool on the same schema | One validator for authors, CI and runtime |
| Accounts | None | Auth with Google Classroom, Clever, LTI 1.3 | How schools sign in |
| Tutor | Claude in claude.ai, or `server.mjs` with your key | User accounts and limits per student | Never put a key in a browser |
| Events | `localStorage` | Append-only events (xAPI-shaped) to Postgres | Mastery and teacher reports |

**Plain Three.js or React Three Fiber?** Plain, for the stage. The frame loop updates hundreds of values, and keeping that out of React avoids re-render bugs. R3F is a good fit if the team is React-first: wrap each model as `<primitive object={model.group} />` and call `model.update` in `useFrame`. The lesson format does not change.

**Physics:** closed-form where one exists (the orbit solves Kepler's equation), so time can be scrubbed both ways with no drift. Use Rapier only for contact and collisions.

## 3. Tutor

Each turn sends `snapshot(app)`: grade, selected part and its notes, every slider, live readouts, visible layers, current step, attempts and hints used. The prompt asks for at most 60 words, an analogy that maps onto something visible, and one question answerable on the model.

Two rules are enforced in code as well as in the prompt: the tutor's tools refuse to move sliders while a slider challenge is open, and refuse to point at the answer to an open pick challenge.

On your own site, `server.mjs` holds the key, builds the system prompt and streams the reply. Tools still run in the browser, which sends Claude's blocks back with the results. Before using it with students:

- Rebuild the system prompt on the server from the lesson id. Do not trust the one the browser sends.
- Rate-limit per student, log for teacher review, and filter input and output.
- Under-13s: verifiable parental or school consent (COPPA), a student-data agreement (FERPA, state law), and no names in prompts.

## 4. Accessibility

Built: hotspots are real buttons with position descriptions; each model has a text description; steps, feedback and layer changes are announced; every slider speaks its value with units; the canvas turns with arrow keys; reduced motion stops autoplay, entrances, idle drift and page animations and camera glides, and can be set by hand; pick challenges can be answered from the hotspot buttons with a keyboard.

To do: test with students who use NVDA, JAWS and VoiceOver; tactile or sonified alternatives; translated lesson files; colour-blind review of each palette.

## 5. Performance

Budget: 60 fps on a school Chromebook, under 200k triangles, under 150 draw calls. Models load on demand. Readouts update at 16 Hz, and hotspot occlusion tests one hotspot per frame. Not yet measured on a Chromebook. First things to add: lower pixel ratio when frames run long, and move the heart's mesh generation into a worker or ship it as glTF.

## 6. Next, in order

1. Teacher view: assign a lesson, choose steps, see where a class got stuck.
2. Visual lesson editor: pose the scene, press “save as step”.
3. Accounts and sync, so progress follows the student.
4. More models. Each new one costs one file; each new lesson on it costs none.

## Motion

- Page motion is CSS at the end of `css/app.css`; `js/ui/motion.js` holds the few parts CSS cannot do (counting up a score, confetti). `Rail.liven` animates only what changed since the last redraw.
- `Stage` moves every model the same way: `arrive()` on opening, `cheer()` when a challenge is solved, `idle()` drift when left alone (never on the globe, whose lessons read the camera).
- Models animate only while `s.move` is set, and jump to the finished picture without it. Measured values never depend on an animation.
- `body.still` turns all of it off, from the Help setting or the system setting.

## Themes and screen sizes

- `paint()` in `js/app.js` sets the theme. It follows the device until the student picks one, and the choice is saved as `theme` in the browser. A small script in `index.html` sets the first color before anything is drawn.
- Dark mode keeps each lesson's hue and changes its brightness. Lessons marked `"tone": "dark"` (space, globes) look the same in both themes. `Stage.tint()` lightens dark lines and labels drawn in 3D.
- Themes: lesson colors and fonts are in `js/ui/themes.js`, home page drawings in `js/ui/art.js`, and lettering, shapes and scenery in `css/app.css` under `[data-look]`. `test/themes.test.mjs` checks that lesson text stays readable.
- Themes style the page only. 3D models and topic pictures look the same in every theme.
- Layouts: wide screens put the lesson, model and controls side by side; 980px and under stacks them; a phone on its side puts the model left and the words right (`SPLIT` in `js/app.js` must match the query in `css/app.css`).
- `Stage.pace()` lowers the drawing resolution, then drops shadows, on devices that cannot keep up.

## Lessons from a student's own file

- `js/learn/read.js` turns files into text in the browser. Photos and scanned pages become JPEGs that the AI writes out.
- `js/learn/own.js` holds four jobs: `plan`, `chapter`, `look` and `judge`. The page runs them directly inside Claude; `server.mjs` runs the same code behind `POST /api/own`, and `accept()` limits what it takes.
- The text is cut into numbered passages. The plan says which passages each chapter teaches, and code gives any passage nobody claimed to the chapter before it, so nothing is silently dropped. Text over the limit is kept, and the student can make a second lesson from it.
- Every question, quick check and activity is solved a second time without the key; those that disagree are removed. The same reply lists ideas the chapter missed, which are added. A quote is shown only if its words are really in the file.
- The student's text is always marked as material, never as instructions, and everything the AI returns is shown as text, never as markup.
- Lessons and their source text live in IndexedDB (`js/learn/library.js`).
