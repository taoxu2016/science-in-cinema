"""Script text (with <break time="..s"/> tags) -> narration audio + word timings.
python3 scripts/make_narration.py episodes/pilot/script.txt public/pilot [--tts <model.onnx> <voices.bin> <voice>]

Two modes, same output shape (words.json):
  no --tts : timings ESTIMATED from syllable counts at a documentary pace. Good for planning length.
  --tts    : a SCRATCH voice is synthesised sentence by sentence, so sentence starts/ends are exact
             and words inside a sentence are spread by syllable weight.
The production narrator replaces narration.mp3; words.json then comes from aligning that recording
to this same script (the script is the source of truth for spelling, so cues never depend on how
a recogniser spells "Dijkstra")."""
import json, re, subprocess, sys
import numpy as np

src, out = sys.argv[1], sys.argv[2]
tts = sys.argv[sys.argv.index('--tts') + 1: sys.argv.index('--tts') + 4] if '--tts' in sys.argv else None
SR = 24000
GAP_SENTENCE, GAP_PARAGRAPH, TAIL = 0.38, 0.55, 1.6
RATE = 4.3                                   # syllables per second for the estimate mode

SPECIAL = {'1966': 5, '1970': 5, '1981': 5, 'a.m.': 2, "ibm's": 3, 'sql': 3, 'db2': 3, 'r': 1}
def syllables(w):
    k = w.lower().strip('.,:;?!—-"')
    if k in SPECIAL: return SPECIAL[k]
    if re.fullmatch(r'(19|20)\d\d', k): return 5      # a year, read aloud
    k = re.sub(r"[^a-z]", '', k)
    n = len(re.findall(r'[aeiouy]+', k))
    if k.endswith('e') and not k.endswith(('le', 'ee')) and n > 1: n -= 1
    return max(1, n)
def pause_after(w):                          # in syllable-equivalents, inside a sentence
    return 1.3 if w.endswith((',', ':', ';')) else 0.0

# ---- parse: paragraphs, sentences, breaks
items = []                                   # ('say', sentence) | ('gap', seconds)
for block in re.split(r'\n\s*\n', open(src).read().strip()):
    block = block.strip()
    m = re.fullmatch(r'<break time="([\d.]+)s"\s*/>', block)
    if m:
        if items and items[-1][0] == 'gap': items.pop()
        items.append(('gap', float(m.group(1)))); continue
    block = block.replace('A.M.', 'A.M\u2024')            # abbreviation, not a sentence end
    for i, s in enumerate(re.split(r'(?<=[.?!])\s+', block)):
        if i > 0: items.append(('gap', GAP_SENTENCE))
        items.append(('say', s.replace('A.M\u2024', 'A.M.')))
    items.append(('gap', GAP_PARAGRAPH))
if items[-1][0] == 'gap': items.pop()

kokoro = None
if tts:
    from kokoro_onnx import Kokoro
    kokoro = Kokoro(tts[0], tts[1])
def speak(sentence):
    text = sentence.replace(' — ', ', ').replace('A.M.', 'A M')
    samples, sr = kokoro.create(text, voice=tts[2], speed=0.96, lang='en-us')
    assert sr == SR
    loud = np.where(np.abs(samples) > 0.01)[0]
    return samples[max(0, loud[0] - 480): loud[-1] + 1200].astype(np.float32)

t, audio, words, sentences = 0.35, [np.zeros(int(0.35 * SR), np.float32)], [], []
for kind, v in items:
    if kind == 'gap':
        t += v; audio.append(np.zeros(int(v * SR), np.float32)); continue
    toks = [w for w in v.split() if re.search(r'\w', w)]
    w8 = [syllables(w) + pause_after(w) for w in toks]
    if kokoro:
        clip = speak(v); dur = len(clip) / SR; audio.append(clip)
    else:
        dur = sum(w8) / RATE; audio.append(np.zeros(int(dur * SR), np.float32))
    acc = 0.0
    for w, k in zip(toks, w8):
        a = t + dur * acc / sum(w8); acc += k
        b = t + dur * (acc - pause_after(w)) / sum(w8)
        words.append({'word': w.strip('.,:;?!—"'), 'start': round(a, 3), 'end': round(b, 3)})
    sentences.append({'text': v, 'start': round(t, 3), 'end': round(t + dur, 3)})
    t += dur
total = round(t + TAIL, 3)
json.dump({'mode': 'scratch-tts' if kokoro else 'estimate', 'duration': total, 'sentences': sentences, 'words': words}, open(f'{out}/words.json', 'w'), indent=1)
if kokoro:
    pcm = np.concatenate(audio + [np.zeros(int(TAIL * SR), np.float32)])
    p = subprocess.Popen(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-ar', '48000', '-ac', '2', '-af', 'loudnorm=I=-18:TP=-2', '-c:a', 'libmp3lame', '-b:a', '160k', f'{out}/narration.mp3'], stdin=subprocess.PIPE)
    p.stdin.write(pcm.tobytes()); p.stdin.close(); p.wait()
print(('scratch voice' if kokoro else 'estimate'), 'total', total, 's;', len(words), 'words')
for s in sentences: print(f"  {s['start']:6.2f} - {s['end']:6.2f}  {s['text'][:70]}")
