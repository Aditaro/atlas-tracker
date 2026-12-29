#!/usr/bin/env bash
# Builds $ATLAS_ANDROID/node-build/out/libnode.so for Atlas from the nodejs-mobile source. See README.md for why each choice was made.
#   ./build.sh          everything, from nothing (hours; needs about 12 GB of disk)
#   ./build.sh make     carry on after being stopped
#   ./build.sh link     only link, strip and check again, after changing a link option
# JOBS=2 for a machine with little memory. ATLAS_ANDROID is where the Android SDK lives (default ~/atlas-android), and where this works.
set -euo pipefail
recipe="$(dirname "$(readlink -f "$0")")"
tools="${ATLAS_ANDROID:-$HOME/atlas-android}"
here="$tools/node-build" # far too big to sit in the project
mkdir -p "$here" && cp "$recipe"/{cc.sh,atlas.patch,exports.map,host-gcc.lock} "$here/" && cd "$here"
tag=v24.5.0-capawesome.1 commit=2df1e2c32e0b88c7795155577fae13945d4da1ac
ndk="$tools/sdk/ndk/29.0.14206865"
export ATLAS_NDK="$ndk/toolchains/llvm/prebuilt/linux-x86_64" ATLAS_HOST="$here/host-gcc"
grep -q 29.0.14206865 "$ndk/source.properties"
free_gb() { df --output=avail -BG "$here" | tail -1 | tr -dc 0-9; }

if [[ -z ${1:-} ]]; then
  [[ $(free_gb) -ge 12 ]] || { echo "needs 12 GB free"; exit 1; }

  # Source: the tag may move, the commit can't.
  if [[ ! -d src ]]; then
    git clone --depth 1 --single-branch -b "$tag" https://github.com/capawesome-team/nodejs-mobile src
    [[ $(git -C src rev-parse HEAD) == "$commit" ]] || { echo "the tag no longer points at $commit"; exit 1; }
    git -C src apply "$here/atlas.patch"
  fi
  [[ $(git -C src rev-parse HEAD) == "$commit" ]]

  # V8 needs GCC 12 or newer for the tools that run here; this puts GCC 13 in this folder only. Every package has a checksum in the lock.
  if [[ ! -x host-gcc/bin/x86_64-conda-linux-gnu-g++ ]]; then
    mkdir -p tools-dl
    curl -fsSL https://micro.mamba.pm/api/micromamba/linux-64/2.3.2 -o tools-dl/mm.tar.bz2
    echo "5512233cdd8564a671626081026dc861537a963baa06706baab08fac6f3bb9d2  tools-dl/mm.tar.bz2" | sha256sum -c --quiet
    tar xjf tools-dl/mm.tar.bz2 -C tools-dl bin/micromamba
    MAMBA_ROOT_PREFIX="$here/tools-dl/mamba" tools-dl/bin/micromamba create -y -q --no-rc -p "$here/host-gcc" -f host-gcc.lock
  fi

  mkdir -p bin
  for name in target-cc target-cxx host-cc host-cxx; do ln -sf ../cc.sh "bin/$name"; done
  cd src
  CC="$here/bin/target-cc" CXX="$here/bin/target-cxx" CC_host="$here/bin/host-cc" CXX_host="$here/bin/host-cxx" AR="$ATLAS_NDK/bin/llvm-ar" \
  GYP_DEFINES="target_arch=arm64 v8_target_arch=arm64 android_target_arch=arm64 host_os=linux OS=android android_ndk_path=$ndk android_ndk_sysroot=$ATLAS_NDK/sysroot" \
    python3 configure.py --dest-cpu=arm64 --dest-os=android --cross-compiling --shared --openssl-no-asm \
      --with-intl=small-icu --with-icu-locales=root,en,en_001,en_CA,en_GB,en_IN,en_US,en_US_POSIX \
      --without-inspector --without-npm --without-corepack --without-amaro --without-sqlite \
      --disable-single-executable-application --v8-disable-object-print
  cd "$here"
fi

flags=(-static-libstdc++ -Wl,--gc-sections "-Wl,--icf=${ICF:-safe}" "-Wl,--version-script=$here/exports.map" -Wl,--pack-dyn-relocs=relr
  -Wl,--no-undefined -Wl,-O2 -Wl,--build-id=none "-Wl,-Map=$here/libnode.map")
[[ ${1:-} != link ]] || rm -f src/out/Release/lib.target/libnode.so src/out/Release/libnode.so
nice -n 19 ionice -c3 make -C src/out BUILDTYPE=Release libnode -j"${JOBS:-4}" LDFLAGS.target="${flags[*]}" LDFLAGS.host="-static-libstdc++ -static-libgcc"

mkdir -p out
built="$(ls -t src/out/Release/lib.target/libnode.so src/out/Release/obj.target/libnode.so src/out/Release/libnode.so 2>/dev/null | head -1)"
"$ATLAS_NDK/bin/llvm-strip" --strip-all --remove-section=.comment -o out/libnode.so "$built"

# What a phone needs of it.
readelf="$ATLAS_NDK/bin/llvm-readelf"
"$readelf" -h out/libnode.so | grep -q AArch64
[[ $("$readelf" -lW out/libnode.so | awk '$1 == "LOAD" {print $NF}' | sort -u) == 0x4000 ]] || { echo "not aligned to 16 KB"; exit 1; }
[[ $("$ATLAS_NDK/bin/llvm-nm" -D --defined-only out/libnode.so | awk '{print $3}') == _ZN4node5StartEiPPc ]] || { echo "exports more than node::Start"; exit 1; }
"$readelf" -dW out/libnode.so | grep NEEDED
(cd out && sha256sum libnode.so | tee libnode.so.sha256)
ls -l out/libnode.so
