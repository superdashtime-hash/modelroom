# Writing topics

`map/` lists every topic: `# g5` or `# y1` starts a level, `## Math` a subject, then `Title: chapter; chapter; chapter | scene`. `=id` places a topic written in full in the files beside this one.

The scene `page` means no 3D model; its chapters are just `## Title`.
 After editing, run `python3 tools/build.py` from the project root, then `npm test`.

| Line starts with | Meaning |
| --- | --- |
| `@ id \| subject \| level \| scene \| title \| summary` | Starts a topic. `scene` is a file in `scenes/`. |
| `@std` | Standards or syllabus it follows, separated by commas |
| `## Title \| camera \| {state}` | Starts a chapter. `=heart/watch` in place of the last two reuses an activity from `tools/activities.json`. |
| `^` | Goal, as "I can …" |
| `.` | What to do on the model |
| `%pick prompt \| part \| hint ; hint \| success \| part=feedback` | Click-the-part challenge |
| `%reach prompt \| m:measure >= 2 & p:slider == 3 \| measure to show \| hints \| success` | Slider challenge |
| `-` | Key idea |
| `> question => answer` | Worked example |
| `~ word = meaning` | Vocabulary |
| `? question \| right \| wrong \| wrong \| wrong :: why` | Practice. The right answer always comes first; the app shuffles. |
| `!` | Same, but kept for the final test |
| `?n` or `!n question \| number \| unit \| tolerance :: why` | Typed number. The `why` must contain the sum (`6 × 7 = 42`), or add a line to `test/answers.test.mjs`. |

Text can use `**bold**`, `*italic*`, `x_1`, `x_{max}` and `x^{2}`. Scenes are written in `tools/scenes.py`.

## The short format in `full/`

Most topics live here, in files named by level and subject. The chapter titles come from the map, so a chapter starts with a bare `#`, in map order.

```
@g5 Math > Decimals | One-sentence summary       (level, subject, exact title on the map)
#
^ I can … 
. activity | {"params":{…},"layers":{…}}         (only if the map gives the topic a scene)
- key idea                                        (at least 3; about 50 words in all)
> question => worked answer                       (one line, text on both sides)
~ word = meaning                                  (at least 1)
? question | right | wrong | wrong | wrong :: why (at least 2 to practice)
! question | right | wrong | wrong | wrong :: why (at least 3 for the test)
```

`?n` and `!n` work as above. Text can also use `` `code` ``. AP topics start with `@ap`, and each AP course is a subject on the map in `map/ap.txt`.

## Binders

`map/order.txt` puts every topic of a level into a binder (`## Math`) in teaching order. `### Name` starts a named part; without one, the build splits longer binders evenly into quarters (school) or semesters (university). `| choose` marks a binder whose parts are alternatives, such as languages. AP courses are binders in unit order and are not listed. The build stops if a topic is missing or listed twice.

## Courses

`map/courses.txt` sorts every topic into one course: `# Field`, `## Course`, then a level and its topic titles separated by `; `. `Subject/*` takes a whole subject. The build stops if a topic is missing, listed twice or misspelled.
