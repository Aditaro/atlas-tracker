#!/bin/bash
# Compiler front for build.sh, called through links named target-cc, target-cxx, host-cc, host-cxx.
# It picks the size flags for each file and waits before starting when the machine is short of memory.
name="$(basename "$0")"
case "$name" in
  target-cc) real="$ATLAS_NDK/bin/aarch64-linux-android34-clang" ;;
  target-cxx) real="$ATLAS_NDK/bin/aarch64-linux-android34-clang++" ;;
  host-cc) real="$ATLAS_HOST/bin/x86_64-conda-linux-gnu-gcc" ;;
  host-cxx) real="$ATLAS_HOST/bin/x86_64-conda-linux-gnu-g++" ;;
esac
all=" $* "
[[ $all == *" -c "* ]] || exec "$real" "$@"

level=-O1 more=() # programs that only run on this machine: quick to compile is what matters
if [[ $name == target-* ]]; then
  case "$all" in
    # What a request spends its time in stays fast. V8 asks for -O2 itself.
    *" -o "*/obj.target/zlib/*|*" -o "*/obj.target/zlib_*|*" -o "*/obj.target/llhttp/*|*" -o "*/obj.target/brotli/*) level=-O2 ;;
    *) level=-Oz ;;
  esac
  more=(-ffunction-sections -fdata-sections -fvisibility=hidden -faddrsig -fno-unwind-tables -fno-asynchronous-unwind-tables)
  [[ $name == target-cc ]] || more+=(-fvisibility-inlines-hidden)
fi
args=()
for a in "$@"; do [[ $a == -O3 || ( $name == host-* && $a == -O2 ) ]] && a=$level; args+=("$a"); done

for _ in {1..200}; do
  read -r _ free _ < <(grep MemAvailable /proc/meminfo)
  (( free > 2300000 )) && break
  sleep $((RANDOM % 3 + 1))
done
exec "$real" "${args[@]}" "${more[@]}"
