# Third-party notices

Atlas's own code is under the MIT licence, in `LICENSE`. This file records third-party material that Atlas
incorporates, and the terms it comes under. The full list, with every licence text, is in `public/licenses.txt`.

The MIT licence covers Atlas's code only. The short quotes in `src/lib/lines.ts` belong to their authors and are
credited where they appear. Atlas is not affiliated with or endorsed by AniList, Hevy, Strong, FitNotes, HealthifyMe,
ExerciseDB or any bank. Their names belong to their owners and are used only to say what Atlas can read.

## Fonts

Atlas comes with two typefaces, in `src/app/fonts`, both under the SIL Open Font License 1.1:

- **Chakra Petch.** Copyright 2018 The Chakra Petch Project Authors (https://github.com/m4rc1e/Chakra-Petch.git)
- **Figtree.** Copyright 2022 The Figtree Project Authors (https://github.com/erikdkennedy/figtree)

```
This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
http://scripts.sil.org/OFL


-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded, 
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.
```

## Colours

Atlas's colours follow Sanzo Wada's *A Dictionary of Color Combinations* (1933). Their values come from
[**mattdesl/dictionary-of-colour-combinations**](https://github.com/mattdesl/dictionary-of-colour-combinations), after
[**dblodorn/sanzo-wada**](https://github.com/dblodorn/sanzo-wada), under the MIT licence. Copyright (c) 2020 Matt
DesLauriers.

## Titles and pictures of links you add

When you add a link to a list, Atlas copies that page's title and preview picture to your own device. They belong to the
site or its authors and are for your own use. Atlas ships none of them and has no link with those sites.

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

## The body figure

The muscle map's drawing (`src/lib/fitness/body-paths.ts`) is adapted from
[react-body-highlighter](https://github.com/giavinh79/react-body-highlighter), with facets added and changed.

```
MIT License

Copyright (c) 2020 GV79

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
