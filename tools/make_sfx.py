"""Generate the game's short sound effects into public/assets/sfx/ (standard library only).

Run: python3 tools/make_sfx.py
"""
import math
import random
import struct
import wave
from pathlib import Path

RATE = 22050
OUT = Path(__file__).resolve().parent.parent / "public" / "assets" / "sfx"


def envelope(samples, fade_s=0.005):
    n = len(samples)
    fade = max(1, int(RATE * fade_s))
    for i in range(min(fade, n)):
        k = i / fade
        samples[i] *= k
        samples[n - 1 - i] *= k
    return samples


def tone(freq, dur, vol=0.5, shape="sine", decay=0.0, freq_end=None):
    n = int(RATE * dur)
    out = []
    phase = 0.0
    for i in range(n):
        t = i / n
        f = freq if freq_end is None else freq + (freq_end - freq) * t
        phase += 2 * math.pi * f / RATE
        if shape == "square":
            s = 1.0 if math.sin(phase) >= 0 else -1.0
            s *= 0.5
        elif shape == "tri":
            s = 2 / math.pi * math.asin(math.sin(phase))
        else:
            s = math.sin(phase)
        amp = vol * (math.exp(-decay * t * dur) if decay else 1.0)
        out.append(s * amp)
    return envelope(out)


def silence(dur):
    return [0.0] * int(RATE * dur)


def noise(dur, vol=0.5, decay=30.0, seed=7):
    rnd = random.Random(seed)
    n = int(RATE * dur)
    out = []
    last = 0.0
    for i in range(n):
        t = i / RATE
        # One-pole low-pass keeps the burst from sounding like hiss.
        last = last * 0.6 + rnd.uniform(-1, 1) * 0.4
        out.append(last * vol * math.exp(-decay * t))
    return envelope(out)


def mix(*tracks):
    n = max(len(t) for t in tracks)
    return [sum(t[i] if i < len(t) else 0.0 for t in tracks) for i in range(n)]


def write(name, samples, peak=0.8):
    top = max(1e-9, max(abs(s) for s in samples))
    scale = peak / top
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / f"{name}.wav"
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(b"".join(struct.pack("<h", int(max(-1, min(1, s * scale)) * 32767)) for s in samples))
    print(f"{path.relative_to(OUT.parent.parent.parent)}  {path.stat().st_size // 1024} KB")


def main():
    # Device powering up normally: two short rising notes.
    write("correct", tone(660, 0.09, decay=8) + silence(0.03) + tone(990, 0.16, decay=10), peak=0.8)

    # A fuse blowing: a low thump with a short crackle.
    write("wrong", mix(tone(140, 0.16, decay=25, freq_end=70), noise(0.12, vol=0.7, decay=45)), peak=0.7)

    # Toggle switch click.
    write("click", mix(noise(0.03, vol=1.0, decay=220, seed=3), tone(2200, 0.02, vol=0.3, decay=200)), peak=0.55)

    # Small shop door bell: two bright bell tones.
    bell = lambda f, d: mix(tone(f, d, decay=6), tone(f * 2.76, d, vol=0.2, decay=12))
    write("newcase", bell(1318, 0.22) + bell(1046, 0.38), peak=0.6)

    # Mains hum dying out with a falling pitch.
    write("gameover", mix(tone(120, 0.9, shape="square", decay=3, freq_end=40), tone(60, 0.9, vol=0.4, decay=3, freq_end=25)), peak=0.6)


if __name__ == "__main__":
    main()
