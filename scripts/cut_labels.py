"""Cut words that were spoken by mistake (section labels such as "Proof.") out of a recording, as separate parts.

    python3 scripts/cut_labels.py ep1.mp3 out/ep1_part 201.4:203.1 256.7:258.2 ...
    python3 scripts/time_recording.py episodes/spark01/script.txt public/spark01 out/ep1_part1.wav out/ep1_part2.wav ...

Each window a:b (seconds) must hold, in order: a silence, the unwanted word, a silence, the next wanted word. The cut runs
from 10 ms before the unwanted word's first sound to 20 ms before the next word's first sound, so the pause before the
label is kept and nothing spoken is touched. Find the windows by listing what the recogniser heard.

Why parts and not one joined file: time_recording.py joins parts at the scripted pause anyway, and in Episode 1's
recording a single joined file shifted where the recogniser splits its listening, so it missed a sentence it heard
perfectly in parts (16 December 2026). Written for Episode 1, whose recording read four [Section] names aloud."""
import subprocess, sys, numpy as np

SR, HOP = 44100, 220                      # 5 ms steps
src, prefix, wins = sys.argv[1], sys.argv[2], sys.argv[3:]
pcm = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', src, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'],
                                   capture_output=True, check=True).stdout, np.float32).copy()


def runs(mask):
    m = np.concatenate([[False], mask, [False]])
    return np.flatnonzero(m[1:] != m[:-1]).reshape(-1, 2)


bounds = [0]
for w in sorted(wins, key=lambda w: float(w.split(':')[0])):
    a, b = map(float, w.split(':'))
    i0 = int(a * SR) // HOP * HOP
    x = pcm[i0:int(b * SR) // HOP * HOP].reshape(-1, HOP)
    db = 20 * np.log10(np.sqrt((x ** 2).mean(1)) + 1e-9)
    quiet = [(s, e) for s, e in runs(db < -45) if e - s >= 30]          # silences of 150 ms or more
    if len(quiet) < 2: sys.exit(f'window {w}: expected a silence before and after the word, found {len(quiet)}')
    start, end = i0 + quiet[0][1] * HOP - 2 * HOP, i0 + quiet[1][1] * HOP - 4 * HOP
    bounds += [start, end]
    print(f'{w}: cut {start / SR:.3f} to {end / SR:.3f} s ({(end - start) / SR:.2f} s)')
bounds.append(len(pcm))

F = int(0.005 * SR)
ramp = np.linspace(0, 1, F, dtype=np.float32)
for k in range(len(bounds) // 2):
    part = pcm[bounds[2 * k]:bounds[2 * k + 1]].copy()
    if k: part[:F] *= ramp                                              # 5 ms fades at every cut
    if 2 * k + 2 < len(bounds): part[-F:] *= ramp[::-1]
    path = f'{prefix}{k + 1}.wav'
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', path],
                   input=part.tobytes(), check=True)
    print(f'{path}: {len(part) / SR:.2f} s')
