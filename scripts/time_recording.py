"""Time a finished voice recording against the script.

    python3 scripts/time_recording.py episodes/data/script.txt public/data part1.mp3 part2.mp3 ...

For narration recorded outside this repo (the ElevenLabs website, a microphone). It joins the parts
in the order given, finds when each script word is spoken, and writes the same two files as
make_narration.py: <out>/narration.mp3 and <out>/words.json.

Pauses: a recording made on a website usually ignores the script's <break> lines. Where the script
asks for a pause longer than the one recorded, silence is added inside the existing pause to bring
it up to the scripted length (--keep-pauses leaves the recording's own pauses alone). Nothing is
ever cut and no speech is stretched.

--pause-from-silence (used from Spark Episode 4 on): a recorded pause is measured as the longest
silence found in it, when that is longer than the gap between the two words' timings. The
recogniser sometimes times a last word into the silence after it; without this flag that pause is
measured as nothing and the whole scripted length is added to it (Spark Episode 3: 2.1 s for a
scripted 1.6). With the flag, a pause whose last word was timed past the start of the silence after it
(a short word, "join it." in Spark Episode 5) is found as that silence, where it used to be left as
recorded; Episode 4 had no such pause, so it rebuilds as it was made. Off by default, so that earlier
episodes rebuild exactly as they were made.

A number the recogniser writes in digits is spelled out without "and" ("201" as "two hundred one"),
so an "and" the script has inside it ("two hundred and one") is timed with the number.

Needs: ffmpeg, numpy, `pip install sherpa-onnx`, and the recogniser model (about 480 MB), unpacked
anywhere and pointed to with --model or the ASR_MODEL environment variable:
  https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8.tar.bz2
The recogniser only supplies timing. The words written to words.json are the script's own words;
a word the recogniser heard differently is timed from its neighbours and listed in the report."""
import difflib, json, os, re, subprocess, sys
import numpy as np

args = [a for a in sys.argv[1:] if not a.startswith('--')]
flags = sys.argv[1:]
if '--model' in flags: args.remove(flags[flags.index('--model') + 1])
src, out, parts = args[0], args[1], args[2:]
MODEL = flags[flags.index('--model') + 1] if '--model' in flags else os.environ.get('ASR_MODEL', 'sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8')
KEEP = '--keep-pauses' in flags
FROM_SILENCE = '--pause-from-silence' in flags
SR, ASR = 44100, 16000
GAP_PARAGRAPH, LEAD, TAIL = 0.55, 0.35, 1.6
STRIP = '.,:;?!—"'

# ---- the script: paragraphs, and the pause asked for after each one (None = no <break> line)
paras, breaks = [], []
for block in re.split(r'\n\s*\n', open(src).read().strip()):
    block = ' '.join(block.split())
    m = re.fullmatch(r'<break time="([\d.]+)s"\s*/>', block)
    if m and paras: breaks[-1] = float(m.group(1))
    elif not m: paras.append(block); breaks.append(None)
script = [(w.strip(STRIP), p) for p, text in enumerate(paras) for w in text.split() if re.search(r'\w', w)]

def decode(path, rate):
    return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(rate), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32)

def quiet_spans(pcm, rate, floor_db=-45.0, least=0.18):
    """[start, end] of every stretch quieter than floor_db (relative to full scale), in seconds."""
    hop = rate // 100
    n = len(pcm) // hop
    rms = np.sqrt((pcm[:n * hop].reshape(n, hop) ** 2).mean(1) + 1e-12)
    q = np.concatenate([[False], 20 * np.log10(rms) < floor_db, [False]])
    edges = np.flatnonzero(q[1:] != q[:-1]).reshape(-1, 2) / 100
    return [(a, b) for a, b in edges if b - a >= least]

import sherpa_onnx
rec = sherpa_onnx.OfflineRecognizer.from_transducer(
    encoder=f'{MODEL}/encoder.int8.onnx', decoder=f'{MODEL}/decoder.int8.onnx', joiner=f'{MODEL}/joiner.int8.onnx',
    tokens=f'{MODEL}/tokens.txt', num_threads=2, model_type='nemo_transducer')

def hear(pcm16, quiet):
    """Recognise one part in pieces cut at pauses. Returns [word, start, time of its last token]."""
    cuts, last = [0.0], 0.0
    for a, b in quiet:
        mid = (a + b) / 2
        if mid - last > 18: cuts.append(mid); last = mid
    cuts.append(len(pcm16) / ASR)
    heard = []
    for a, b in zip(cuts, cuts[1:]):
        s = rec.create_stream(); s.accept_waveform(ASR, pcm16[int(a * ASR):int(b * ASR)]); rec.decode_stream(s)
        for tok, t in zip(s.result.tokens, s.result.timestamps):
            if tok.startswith(' ') or not heard or heard[-1][3] != a: heard.append([tok.strip(), a + t, a + t, a])
            else: heard[-1][0] += tok; heard[-1][2] = a + t
    return [h[:3] for h in heard if re.search(r'\w', h[0])]

ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split()
TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split()
def cardinal(n):
    if n < 20: return [ONES[n]]
    if n < 100: return [TENS[n // 10 - 2]] + ([ONES[n % 10]] if n % 10 else [])
    if n < 1000: return [ONES[n // 100], 'hundred'] + (cardinal(n % 100) if n % 100 else [])
    return cardinal(n // 1000) + ['thousand'] + (cardinal(n % 1000) if n % 1000 else [])
def year(n):
    hi, lo = divmod(n, 100)
    if lo == 0: return cardinal(n) if hi % 10 == 0 else cardinal(hi) + ['hundred']
    return cardinal(n) if hi == 20 and lo < 10 else cardinal(hi) + cardinal(lo)
def sounds(w):
    """A written word as the sounds to listen for: "1973" and "nineteen seventy-three" come out the same."""
    w = w.lower().replace('’', "'").strip('.,:;?!—"\'()')
    if m := re.fullmatch(r'\$(\d+)', w.replace(',', '')): return cardinal(int(m.group(1))) + ['dollars']
    if m := re.fullmatch(r'(\d{4})s', w):
        y = year(int(m.group(1))); return y[:-1] + [re.sub(r'y$', 'ies', y[-1])]
    if re.fullmatch(r'\d{4}', w) and 1100 <= int(w) <= 2099: return year(int(w))
    if re.fullmatch(r'\d+', w): return cardinal(int(w))
    return [x for x in (re.sub(r'[^a-z0-9]', '', part) for part in w.split('-')) if x]

# ---- hear every part
audio, heard, part_of, lengths, quiets = [], [], [], [], []
for k, path in enumerate(parts):
    pcm = decode(path, SR); audio.append(pcm); lengths.append(len(pcm) / SR)
    quiets.append(quiet_spans(pcm, SR))
    h = hear(decode(path, ASR), quiets[-1])
    heard += h; part_of += [k] * len(h)
    print(f'part {k + 1}: {lengths[-1]:.1f} s, {len(h)} words heard, {len(quiets[-1])} pauses')

# ---- match what was heard to the script, sound for sound
st = [(x, i) for i, (w, _) in enumerate(script) for x in sounds(w)]
ht = [(x, j) for j, h in enumerate(heard) for x in sounds(h[0])]
slot = [None] * len(script)                     # (part, start, time of last token)
exact, differ, rough, absent, unscripted = set(), [], [], [], []
def said(i1, i2): return ' '.join(script[i][0] for i in dict.fromkeys(i for _, i in st[i1:i2]))
def got(j1, j2): return ' '.join(heard[j][0] for j in dict.fromkeys(j for _, j in ht[j1:j2]))
for tag, i1, i2, j1, j2 in difflib.SequenceMatcher(None, [x for x, _ in st], [x for x, _ in ht], autojunk=False).get_opcodes():
    if tag == 'delete':
        # "and" inside a number the recogniser wrote in digits ("two hundred and one" heard as "201"): the digits are
        # spelled out without "and" above, so the word is there in the sound but not in the spelling. Time it with the number.
        jj = [ht[j1 - 1][1], ht[j1][1]] if 0 < j1 < len(ht) else []
        if [x for x, _ in st[i1:i2]] == ['and'] and jj and jj[0] == jj[1] and re.fullmatch(r'[\d,]+', heard[jj[0]][0].strip(STRIP)):
            i, j = st[i1][1], jj[0]
            if slot[i] is None: slot[i] = (part_of[j], heard[j][1], heard[j][2])
            differ.append(('and', f'(inside "{heard[j][0].strip(STRIP)}")')); continue
        absent.append(said(i1, i2)); continue
    if tag == 'insert': unscripted.append(got(j1, j2)); continue
    if tag == 'replace': differ.append((said(i1, i2), got(j1, j2)))
    if i2 - i1 == j2 - j1:
        for d in range(i2 - i1):
            i, j = st[i1 + d][1], ht[j1 + d][1]
            if slot[i] is None:
                slot[i] = (part_of[j], heard[j][1], heard[j][2])
                if tag == 'equal': exact.add(i)
    else:                                       # different number of sounds: share the span by length, and say so
        js = [j for _, j in ht[j1:j2]]
        if len({part_of[j] for j in js}) > 1: sys.exit(f'Cannot time "{differ[-1][0]}": it was heard as "{differ[-1][1]}" across two parts.')
        idx = [i for i in dict.fromkeys(i for _, i in st[i1:i2]) if slot[i] is None]
        t0, t1 = heard[js[0]][1], heard[js[-1]][2] + 0.08
        run = [len(script[i][0]) for i in idx]
        for d, i in enumerate(idx):
            x = t0 + (t1 - t0) * sum(run[:d]) / sum(run)
            slot[i] = (part_of[js[0]], x, x)
        if len(idx) > 1: rough.append(differ[-1][0])
if absent or unscripted:
    print('The recording and the script do not say the same thing, so nothing was written.')
    for x in absent: print(f'  in the script, not in the recording: "{x}"')
    for x in unscripted: print(f'  in the recording, not in the script: "{x}"')
    for s_, h_ in differ:
        if len(s_.split()) > 2 or len(h_.split()) > 3: print(f'  script "{s_}"  /  heard "{h_}"')
    sys.exit('Re-record those lines, or time against the text that was actually read.')
words = [{'word': w, 'para': p, 'part': slot[i][0], 'start': slot[i][1], 'last': slot[i][2]} for i, (w, p) in enumerate(script)]

for i, w in enumerate(words):                   # tidy starts and ends against the real pauses
    k = w['part']
    nxt = words[i + 1]['start'] if i + 1 < len(words) and words[i + 1]['part'] == k else lengths[k]
    prev = words[i - 1]['last'] if i and words[i - 1]['part'] == k else 0.0
    for qa, qb in quiets[k]:
        if prev - 0.05 <= qa and abs(qb - w['start']) < 0.3 and qb < nxt: w['start'] = qb     # speech begins where the pause ends
    w['end'] = nxt
for i, w in enumerate(words):
    k = w['part']
    nxt = words[i + 1]['start'] if i + 1 < len(words) and words[i + 1]['part'] == k else lengths[k]
    w['end'] = nxt
    for qa, qb in quiets[k]:
        if w['start'] + 0.05 < qa <= nxt + 0.01: w['end'] = qa; break                        # ...and ends where the next pause begins

# ---- lay the parts end to end, lengthening pauses the script asked to be longer
pieces, t, added, skipped = [np.zeros(int(LEAD * SR), np.float32)], LEAD, [], []
offset = []                                     # per part: list of (local time, seconds added from there on)
for k, pcm in enumerate(audio):
    first = next(i for i, w in enumerate(words) if w['part'] == k)
    last = max(i for i, w in enumerate(words) if w['part'] == k)
    head = words[first]['start']                # silence before the first word of this part
    if k:                                       # the join: scripted pause, or a paragraph's breath
        prev = words[first - 1]
        want = (breaks[prev['para']] if prev['para'] != words[first]['para'] else None) or GAP_PARAGRAPH
        have = (lengths[k - 1] - prev['end']) + head
        pad = max(0.0, want - have)
        pieces.append(np.zeros(int(pad * SR), np.float32)); t += pad
        if pad: added.append((prev['word'], words[first]['word'], have, want))
    ins, cur = [], 0
    for i in range(first, last):
        w, n = words[i], words[i + 1]
        if w['para'] == n['para'] or breaks[w['para']] is None or KEEP: continue
        have, want = n['start'] - w['end'], breaks[w['para']]
        if want - have <= 0.02: continue
        gaps = [(qb - qa, (qa + qb) / 2) for qa, qb in quiets[k] if w['start'] < qa and qb <= n['start'] + 0.3]
        if not gaps and FROM_SILENCE:           # a short last word timed into the silence after it ("join it."): that silence
            before = words[i - 1]['last'] if i > first else 0.0    # is the pause, if it began after the word before
            gaps = [(qb - qa, (qa + qb) / 2) for qa, qb in quiets[k] if before < qa < w['start'] < qb <= n['start'] + 0.3]
        if not gaps: skipped.append((w['word'], n['word'])); continue      # never cut where someone is speaking
        if FROM_SILENCE:                                                  # the silence heard, if the word timings missed it
            have = max(have, max(gaps)[0])
            if want - have <= 0.02: continue
        ins.append((max(gaps)[1], want - have)); added.append((w['word'], n['word'], have, want))
    offs, acc = [(0.0, t)], t
    for at, pad in ins:
        cut = int(at * SR)
        pieces += [pcm[cur:cut], np.zeros(int(pad * SR), np.float32)]; cur = cut
        acc += pad; offs.append((at, acc))
    pieces.append(pcm[cur:]); offset.append(offs)
    t = acc + lengths[k]
def place(k, x): return x + [o for at, o in offset[k] if at <= x + 1e-9][-1]

final = [{'word': w['word'], 'start': round(place(w['part'], w['start']), 3), 'end': round(place(w['part'], w['end'] - 1e-6), 3)} for w in words]
for x, y in zip(final, final[1:]):
    if y['start'] < x['start']: sys.exit(f'Word order broke at "{x["word"]}" / "{y["word"]}"; words.json not written.')
    x['end'] = max(x['start'], min(x['end'], y['start']))
paragraphs = []
for p, text in enumerate(paras):
    idx = [i for i, w in enumerate(words) if w['para'] == p]
    paragraphs.append({'text': text, 'start': final[idx[0]]['start'], 'end': final[idx[-1]]['end']})

total = round(t + TAIL, 3)
os.makedirs(out, exist_ok=True)
pcm = np.concatenate(pieces + [np.zeros(int(TAIL * SR), np.float32)])
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '192k', f'{out}/narration.mp3'], input=pcm.tobytes(), check=True)
json.dump({'mode': 'recording', 'duration': total, 'paragraphs': paragraphs, 'words': final}, open(f'{out}/words.json', 'w'), indent=1)

print(f'{len(script)} script words: {len(exact)} heard exactly, {len(script) - len(exact)} heard with another spelling and timed from the same sound')
if differ: print('  script / heard:', ', '.join(f'{x} / {y}' for x, y in differ))
if rough: print('  TIMED ONLY ROUGHLY (check these by ear):', ', '.join(rough))
for x, y in skipped: print(f'  no clear pause between "{x}" and "{y}", left as recorded')
print(f'{len(added)} pauses lengthened, {sum(w - h for *_, h, w in added):.1f} s added in all' if added else 'no pauses changed')
for x, y, have, want in added: print(f'  after "{x}" / before "{y}": {have:.2f} s -> {want:.2f} s')
print(f'{out}/narration.mp3 and words.json: {total:.1f} s (recording {sum(lengths):.1f} s)')
