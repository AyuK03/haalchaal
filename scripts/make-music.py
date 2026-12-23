"""Renders the calm background loop (assets/sounds/calm-loop.m4a) in code: a tanpura
drone (the Pa-Sa-Sa-low Sa cycle heard under bhajans and classical music) over a soft
pad. Nothing recorded, so nothing to license. Every pluck's tail wraps round the end,
so the loop repeats with no seam.

    python3 scripts/make-music.py      # needs numpy; afconvert (macOS) makes the m4a
"""
import os
import subprocess
import sys
import wave

import numpy as np

RATE = 44100
LOOP = 40.0  # seconds
N = int(RATE * LOOP)
SA = 138.59  # C#3, a common tanpura tonic
CYCLE = [SA * 3 / 4, SA, SA, SA / 2]  # Pa (below Sa), Sa, Sa, low Sa
STEP = 1.25  # seconds between plucks
rng = np.random.default_rng(7)  # fixed, so the file is the same every time

out = np.zeros(N)


def pluck(start: float, f: float, gain: float) -> None:
    """One string: harmonics with the jawari buzz (bright middle harmonics that bloom, then fade)."""
    length = int(RATE * 7.0)
    t = np.arange(length) / RATE
    tone = np.zeros(length)
    for n in range(1, 28):
        if n * f > 6000:
            break
        amp = n ** -1.1
        tau = 3.2 / (1 + 0.06 * n)
        env = np.exp(-t / tau)
        if 5 <= n <= 16:  # the jawari: these swell for a moment before they fade
            amp *= 1.8
            env *= 1 - np.exp(-t / (0.15 + 0.02 * n))
        else:
            env *= 1 - np.exp(-t / 0.004)  # a soft attack, no click
        tone += amp * env * np.sin(2 * np.pi * n * f * (1 + 0.0004 * n) * t + rng.uniform(0, 2 * np.pi))
    idx = (int(start * RATE) + np.arange(length)) % N  # wrap the tail round to the start
    np.add.at(out, idx, gain * tone)


t0 = 0.0
k = 0
while t0 < LOOP - 1e-6:
    f = CYCLE[k % 4]
    pluck(t0 + rng.uniform(-0.02, 0.02), f, 0.9 if k % 4 == 0 else 0.75)
    t0 += STEP * (1.4 if k % 4 == 3 else 1.0)  # a slightly longer breath after low Sa, as players do
    k += 1

# The pad: Sa, Pa and the upper Sa, breathing slowly. LFO rates fit the loop exactly.
t = np.arange(N) / RATE
pad = np.zeros(N)
for f, a, cycles in [(SA, 0.5, 2), (SA * 1.5, 0.3, 3), (SA * 2, 0.22, 5)]:
    breath = 0.55 + 0.45 * np.sin(2 * np.pi * cycles * t / LOOP)
    pad += a * breath * (np.sin(2 * np.pi * f * t) + 0.5 * np.sin(2 * np.pi * f * 1.003 * t))
out = out / np.max(np.abs(out)) + 0.18 * pad / np.max(np.abs(pad))

# Softer highs: a gentle one-pole low-pass (about 2.5 kHz), run twice round the loop so it wraps cleanly.
a = np.exp(-2 * np.pi * 2500 / RATE)
y = 0.0
for _ in range(2):
    res = np.empty(N)
    for i in range(N):
        y = (1 - a) * out[i] + a * y
        res[i] = y
out = res
out = 0.7 * out / np.max(np.abs(out))  # about -3 dB
# The AAC encoder pads the ends, so the seam may not meet exactly: 30 ms fades hide any click.
edge = int(RATE * 0.03)
ramp = 0.5 - 0.5 * np.cos(np.linspace(0, np.pi, edge))
out[:edge] *= ramp
out[-edge:] *= ramp[::-1]

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
wav = os.path.join(root, "calm-loop.wav")
m4a = os.path.join(root, "assets", "sounds", "calm-loop.m4a")
with wave.open(wav, "wb") as w:
    w.setnchannels(1)
    w.setsampwidth(2)
    w.setframerate(RATE)
    w.writeframes((out * 32767).astype("<i2").tobytes())
subprocess.run(["afconvert", "-f", "m4af", "-d", "aac", "-b", "64000", wav, m4a], check=True)
os.remove(wav)
print("wrote", m4a, os.path.getsize(m4a), "bytes", file=sys.stderr)
