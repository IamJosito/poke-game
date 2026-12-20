# Pokémon Showdown battle animations

`moves.ts` and `anims.ts` are copied from
[smogon/pokemon-showdown-client](https://github.com/smogon/pokemon-showdown-client) at commit
`52f70ab0e2128e16c816c9287e6be89f78accf86` (`play.pokemonshowdown.com/src/battle-animations-moves.ts`
and `battle-animations.ts`), author Guangcong Luo. `../scene.ts` and `../easing.ts` are a port of
the engine in that second file.

The client as a whole is AGPLv3, but the files used here carry their own terms, stated in their
headers:

- The battle replay and animation engine (`battle-*.ts`) by itself: **MIT**.
- The move animations, and most of `battle-animations.ts`: **CC0-1.0**
  (<http://creativecommons.org/publicdomain/zero/1.0/>).

Changes from upstream: imports, image addresses, `// @ts-nocheck`, and the images that are not
ours to copy (see `public/assets/battle/fx/NOTICE.md`).

## MIT License

Copyright (c) Guangcong Luo and the Pokémon Showdown contributors

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and
associated documentation files (the "Software"), to deal in the Software without restriction,
including without limitation the rights to use, copy, modify, merge, publish, distribute,
sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or
substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT
NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM,
DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT
OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
