#!/bin/bash
# Runs a libnode.so on this laptop: ./run-emu.sh <libnode.so> [node arguments]
#   ./run-emu.sh ~/atlas-android/node-build/out/libnode.so test.mjs /tmp
# qemu plays the arm64 processor; Android's own linker, C library and time zones come from Google's servers.
# Slow, but it is the real file. What it can't show: speed, memory, SELinux, app storage, the phone's DNS and its time zone setting.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; emu="${ATLAS_ANDROID:-$HOME/atlas-android}/node-build/emu"
lib="$(readlink -f "$1")"; shift
llvm="${ATLAS_ANDROID:-$HOME/atlas-android}/sdk/ndk/29.0.14206865/toolchains/llvm/prebuilt/linux-x86_64"

if [[ ! -e $emu/ready ]]; then
  mkdir -p "$emu"/{deb,apex} "$emu"/root/system/{bin,lib64,usr/share/zoneinfo}; cd "$emu"
  fetch() { curl -fsSL "https://android.googlesource.com/platform/$1?format=TEXT" | base64 -d > "$2"; echo "$3  $2" | sha256sum -c --quiet; }
  fetch prebuilts/runtime/+/refs/heads/main/mainline/runtime/apex/com.android.runtime-arm64.apex runtime.apex 83bf0dce249728dae48149b80d28b48115c54adad95a352120d58a6ac669d1fc
  fetch system/timezone/+/refs/heads/main/output_data/iana/tzdata root/system/usr/share/zoneinfo/tzdata 479e83ca4d289b2ae3d08eb222a5167a3c8bff185f2ccac932458e96bd6489ee
  unzip -qo runtime.apex apex_payload.img -d apex
  for f in libc.so libdl.so libm.so libdl_android.so; do debugfs -R "dump /lib64/bionic/$f root/system/lib64/$f" apex/apex_payload.img 2>/dev/null; done
  debugfs -R "dump /bin/linker64 root/system/bin/linker64" apex/apex_payload.img 2>/dev/null
  chmod +x root/system/bin/linker64
  (cd deb && apt-get download qemu-user-static && dpkg-deb --fsys-tarfile qemu-user-static_*.deb | tar x ./usr/bin/qemu-aarch64-static) # unpacked here, not installed
  "$llvm/bin/aarch64-linux-android34-clang" -shared -fPIC -Wl,-soname,liblog.so -o root/system/lib64/liblog.so "$here/emu-src/log.c"
  touch ready; cd "$OLDPWD"
fi

place="$emu/run-$(sha256sum "$lib" | cut -c1-12)"
if [[ ! -x $place/run ]]; then
  mkdir -p "$place"; cp "$lib" "$place/libnode.so"
  cp "$llvm/sysroot/usr/lib/aarch64-linux-android/libc++_shared.so" "$place/" # the ready-made libnode.so wants it; ours does not
  "$llvm/bin/aarch64-linux-android34-clang++" -nostdlib++ -o "$place/run" "$here/emu-src/run.cpp" -L"$place" -lnode -Wl,-rpath-link,"$place"
fi
exec "$emu/deb/usr/bin/qemu-aarch64-static" -L "$emu/root" -E LD_LIBRARY_PATH="$place" "$place/run" "$@"
