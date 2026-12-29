#!/usr/bin/env python3
"""Makes Atlas's reminder sound: three robot syllables, rising, then the ring of a blade being drawn.
Run: python3 android/sound.py  (needs ffmpeg). Android keeps a channel's first sound for good, so a new sound needs a new CHANNEL in Reminders.kt."""
import math, struct, subprocess
from pathlib import Path

RATE, LONG = 44100, 1.25
out = [0.0] * int(RATE * LONG)


def syllable(start, length, note, to, formants, loud):
    """A buzzing voice: a pulse wave, chopped by a slow buzz, crushed to a few levels, then shaped like a mouth opening."""
    phase, held, state = 0.0, 0.0, [[0.0, 0.0] for _ in formants]
    for i in range(int(RATE * length)):
        t = i / RATE
        part = t / length
        phase += (note + (to - note) * part ** 2) / RATE
        if i % 5 == 0:  # an old chip's sample rate
            raw = (1.0 if phase % 1 < 0.28 else -0.45) * (0.62 + 0.38 * math.copysign(1, math.sin(2 * math.pi * 74 * t)))
            held = round(raw * 7) / 7
        voice = 0.18 * held
        for (low, high, width, gain), s in zip(formants, state):
            r = math.exp(-math.pi * width / RATE)
            y = (1 - r) * held + 2 * r * math.cos(2 * math.pi * (low + (high - low) * part) / RATE) * s[0] - r * r * s[1]
            s[1], s[0] = s[0], y
            voice += gain * y
        edge = min(1, t / 0.004, (length - t) / 0.012)
        out[int(start * RATE) + i] += loud * edge * voice


MOUTH = lambda a, b: [(a, a * 1.5, 110, 1.0), (b, b * 0.8, 160, 0.7)]
syllable(0.00, 0.085, 233, 233, MOUTH(520, 1900), 0.9)
syllable(0.115, 0.085, 330, 330, MOUTH(480, 2300), 0.9)
syllable(0.23, 0.17, 440, 466, MOUTH(700, 2600), 1.0)

for i in range(int(RATE * (LONG - 0.36))):  # the blade: partials that don't agree, so it rings like metal and not like a bell
    t = i / RATE
    ring = sum(g * math.sin(2 * math.pi * f * t * (1 + 0.004 * math.exp(-t * 9))) * math.exp(-t * d) for f, g, d in [(2489, 0.5, 5), (3733, 0.42, 6.5), (4967, 0.26, 8), (6644, 0.16, 11), (2502, 0.3, 5)])
    out[int(0.36 * RATE) + i] += 0.34 * min(1, t / 0.03) * ring * (0.8 + 0.2 * math.sin(2 * math.pi * 11 * t)) * min(1, (LONG - 0.36 - t) / 0.05)

peak = max(map(abs, out))
into = Path(__file__).parent / "app/src/main/res/raw"
into.mkdir(exist_ok=True)
samples = b"".join(struct.pack("<h", int(v / peak * 0.84 * 32767)) for v in out)
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "s16le", "-ar", str(RATE), "-ac", "1", "-i", "-", "-map_metadata", "-1", "-c:a", "libvorbis", "-q:a", "5", into / "atlas.ogg"], input=samples, check=True)
