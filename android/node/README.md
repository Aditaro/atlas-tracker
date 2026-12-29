# A smaller Node for Atlas

Node is the largest part of the Android app. The ready-made `libnode.so` carries things Atlas never uses, so this folder builds the same Node, from the same source and version, without them.

```sh
./build.sh          # everything, from nothing: hours, about 12 GB of disk
./build.sh make     # carry on after being stopped
./build.sh link     # only link, strip and check again
./run-emu.sh ~/atlas-android/node-build/out/libnode.so test.mjs /tmp   # check the result on this computer
```

It works in `~/atlas-android/node-build` (set `ATLAS_ANDROID` to move it). `JOBS=2` is for a computer with little memory.

| File | What it is |
|---|---|
| `build.sh` | Fetches the source at one exact commit, sets the options, builds, strips and checks |
| `cc.sh` | Stands in front of the compiler: picks size or speed for each file, and waits when memory is short |
| `atlas.patch` | Changes to Node's source, listed below |
| `exports.map` | The one function Atlas calls, `node::Start`. Everything else can be dropped if unused |
| `host-gcc.lock` | The compiler for the programs that run on this computer, with checksums |
| `test.mjs` | What Atlas needs from Node, checked one by one |
| `run-emu.sh`, `emu-src/` | Runs the Android file on a laptop |

## What is left out, and why that is safe

- **Inspector, npm, corepack, amaro, SQLite, single executables.** Atlas uses none of them. Next loads `inspector` only to ask whether a debugger is open, so the patch makes it answer "no" instead of failing.
- **Most languages.** Only English and its regions stay, because Atlas formats every date and number in English. Text in any language is still stored and shown. The patch keeps the older text encodings (Japanese, Chinese, Cyrillic and so on), because pages added to a List may use them.
- **Speed where it doesn't matter.** Files are built for size, except V8, zlib, brotli and the HTTP parser, which is where a request spends its time.

The engine keeps its just-in-time compiler and WebAssembly: the database is a WebAssembly program.

## After changing anything

Run the emulator check, then build Atlas Test and try it on a phone. The emulator can't show speed, memory, or anything about Android's own rules.
