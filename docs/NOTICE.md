# Third-party notices

Atlas's own code is under the MIT licence, in `LICENSE`. This file records third-party material that Atlas
incorporates, and the terms it comes under. The full list, with every licence text, is in `public/licenses.txt`.

The MIT licence covers Atlas's code only. The short quotes in `src/lib/lines.ts` belong to their authors and are
credited where they appear. Atlas is not affiliated with or endorsed by AniList, Hevy, Strong, FitNotes, HealthifyMe,
ExerciseDB or any bank. Their names belong to their owners and are used only to say what Atlas can read.

## Exercise catalogue metadata

Atlas comes with a list of exercises (`drizzle/0038_exercise_list.sql`): names, body parts, equipment and muscles, without
the instruction text. `scripts/import-exercises.ts` can add the instructions on a computer. Both come from
[**hasaneyldrm/exercises-dataset**](https://github.com/hasaneyldrm/exercises-dataset),
which redistributes [**ExerciseDB v1**](https://exercisedb.dev/) by AscendAPI.

Atlas imports **metadata only** — exercise names, body parts, equipment, target
and secondary muscles, and the English instruction text. That material is
distributed under the MIT licence reproduced below.

### What Atlas deliberately does NOT take

The same dataset ships exercise **images and animated GIFs**. Those are
**© Gym visual** (<https://gymvisual.com/>), governed by Gym visual's own terms
rather than the MIT licence above. Reusing them, commercially or not, requires a
licence from the rights holder.

`import-exercises.ts` therefore drops the `image`, `gif_url` and `media_id`
fields on the floor, and Atlas ships no exercise media of any kind. Do not add
it without clearing the licence first.

```
MIT License

Copyright (c) 2026 Hasan Emir Yıldırım

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation and data files (the "Software"),
to deal in the Software without restriction, including without limitation the
rights to use, copy, modify, merge, publish, distribute, sublicense, and/or
sell copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Muscle map geometry

The body outlines the muscle map is drawn from
(`src/lib/fitness/body-paths.ts`) are derived from
[**MuscleMap**](https://github.com/melihcolpan/MuscleMap) by Melih Colpan, used
under the MIT License reproduced below.

MuscleMap ships its path data as Swift source rather than `.svg` files;
`scripts/build-body-paths.ts` extracts the `d` strings into a TypeScript
module. Its sub-group shapes are dropped because they overlap their parents,
and nothing else about the artwork is changed.

```
MIT License

Copyright (c) 2026 Melih Colpan

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## On openGym

Atlas's Fitness module was designed after studying
[**openGym**](https://gitlab.com/DuarteSantos8/opengym) (© 2026 Duarte Santos,
**AGPL-3.0**). See `docs/opengym-notes.md`.

**No openGym source code is present in this repository, in whole or in part.**
What was taken is the training *model* — which progression rules exist, how a
logged session should be read, why warm-ups must be excluded from a 1RM
estimate — none of which is copyrightable subject matter. Everything in
`src/lib/fitness/` is an independent TypeScript implementation written against
Atlas's relational schema, which shares no structure with openGym's client-side
state blob.

If openGym code is ever copied in, this stops being true and Atlas inherits
AGPL-3.0 obligations, including its network-use clause. Don't.
