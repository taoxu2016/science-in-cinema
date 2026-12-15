"""Script text (with <break time="..s" /> tags) -> narration audio + a time for every word.

  python3 scripts/make_narration.py episodes/data/script.txt public/data                # estimate
  python3 scripts/make_narration.py episodes/data/script.txt public/data --elevenlabs   # production voice
  python3 scripts/make_narration.py episodes/data/script.txt public/data --tts <kokoro.onnx> <voices.bin> <voice>   # scratch voice

All three write public/<episode>/words.json in the same shape; the voice modes also write narration.mp3.

estimate      No audio. Timings from syllable counts at a documentary pace. For planning length.
--elevenlabs  The production narrator. Needs the environment variable ELEVENLABS_API_KEY and a file
              voice.json next to the script: {"voice_id": "...", "model_id": "eleven_multilingual_v2"}
              (optional "voice_settings": {...}). One request per paragraph, using the endpoint that
              returns character timings with the audio, so every word time is exact.
              Each paragraph's take is kept in <out>/takes/. Re-running only re-records paragraphs
              whose text, voice or settings changed, so fixing one line costs one paragraph.
              Pauses come from this script (the <break> tags become exact silence), so they do not
              depend on which ElevenLabs model is used.
--tts         A free scratch voice (Kokoro), sentence by sentence; words inside a sentence are estimated.

The script file is the source of truth for spelling: timings attach to its words, never to a
recogniser's transcript. Audio is ignored by git; words.json and the take timings are not."""
import base64, hashlib, json, os, re, subprocess, sys, urllib.error, urllib.request
import numpy as np

src, out = sys.argv[1], sys.argv[2]
tts = sys.argv[sys.argv.index('--tts') + 1: sys.argv.index('--tts') + 4] if '--tts' in sys.argv else None
eleven = '--elevenlabs' in sys.argv
SR = 24000
GAP_SENTENCE, GAP_PARAGRAPH, LEAD, TAIL = 0.38, 0.55, 0.35, 1.6
RATE = 4.3                                   # syllables per second for the estimate mode
STRIP = '.,:;?!—"'

SPECIAL = {'a.m.': 2, "ibm's": 3, 'sql': 3, 'db2': 3, 'r': 1}
def syllables(w):
    k = w.lower().strip(STRIP + '-')
    if k in SPECIAL: return SPECIAL[k]
    if re.fullmatch(r'(19|20)\d\d', k): return 5      # a year, read aloud
    k = re.sub(r"[^a-z]", '', k)
    n = len(re.findall(r'[aeiouy]+', k))
    if k.endswith('e') and not k.endswith(('le', 'ee')) and n > 1: n -= 1
    return max(1, n)
def pause_after(w):                          # in syllable-equivalents, inside a sentence
    return 1.3 if w.endswith((',', ':', ';')) else 0.0
def sentences_of(paragraph):
    p = paragraph.replace('A.M.', 'A.M․')         # abbreviation, not a sentence end
    return [s.replace('A.M․', 'A.M.') for s in re.split(r'(?<=[.?!])\s+', p)]

# ---- parse: paragraphs and breaks
blocks = []                                  # ('para', text) | ('gap', seconds)
for block in re.split(r'\n\s*\n', open(src).read().strip()):
    block = ' '.join(block.split())
    m = re.fullmatch(r'<break time="([\d.]+)s"\s*/>', block)
    if m:
        if blocks and blocks[-1][0] == 'gap': blocks.pop()
        blocks.append(('gap', float(m.group(1))))
    else:
        blocks.append(('para', block)); blocks.append(('gap', GAP_PARAGRAPH))
if blocks[-1][0] == 'gap': blocks.pop()

def decode(mp3_bytes):                       # any audio bytes -> mono float32 at SR
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', 'pipe:0', '-f', 'f32le', '-ar', str(SR), '-ac', '1', 'pipe:1'], input=mp3_bytes, capture_output=True, check=True)
    return np.frombuffer(r.stdout, np.float32)

# ---- ElevenLabs: one paragraph per request, audio + character timings, cached per paragraph
def eleven_take(text, voice):
    key = hashlib.sha1(json.dumps([voice, text], sort_keys=True).encode()).hexdigest()[:16]
    base = f'{out}/takes/{key}'
    if os.path.exists(base + '.json') and os.path.exists(base + '.mp3'):
        return json.load(open(base + '.json')), open(base + '.mp3', 'rb').read(), False
    body = {'text': text, 'model_id': voice.get('model_id', 'eleven_multilingual_v2')}
    if voice.get('voice_settings'): body['voice_settings'] = voice['voice_settings']
    req = urllib.request.Request(
        f"https://api.elevenlabs.io/v1/text-to-speech/{voice['voice_id']}/with-timestamps?output_format=mp3_44100_128",
        data=json.dumps(body).encode(), headers={'xi-api-key': os.environ['ELEVENLABS_API_KEY'], 'Content-Type': 'application/json'})
    try:
        res = json.load(urllib.request.urlopen(req, timeout=300))
    except urllib.error.HTTPError as e:
        sys.exit(f'ElevenLabs refused the request ({e.code}): {e.read().decode()[:500]}')
    mp3, al = base64.b64decode(res['audio_base64']), res['alignment']
    os.makedirs(f'{out}/takes', exist_ok=True)
    take = {'text': text, 'characters': al['characters'], 'starts': al['character_start_times_seconds'], 'ends': al['character_end_times_seconds']}
    json.dump(take, open(base + '.json', 'w')); open(base + '.mp3', 'wb').write(mp3)
    return take, mp3, True

def words_from_characters(take, offset):
    found, cur = [], None
    for ch, a, b in zip(take['characters'], take['starts'], take['ends']):
        if ch.isspace():
            if cur: found.append(cur)
            cur = None
        elif cur is None: cur = [ch, a, b]
        else: cur[0] += ch; cur[2] = b
    if cur: found.append(cur)
    return [{'word': w.strip(STRIP), 'start': round(offset + a, 3), 'end': round(offset + b, 3)} for w, a, b in found if re.search(r'\w', w)]

kokoro = voice = None
if tts:
    from kokoro_onnx import Kokoro
    kokoro = Kokoro(tts[0], tts[1])
if eleven:
    vf = os.path.join(os.path.dirname(src), 'voice.json')
    if not os.path.exists(vf): sys.exit(f'Missing {vf}: {{"voice_id": "...", "model_id": "eleven_multilingual_v2"}}')
    voice = json.load(open(vf))
    if 'ELEVENLABS_API_KEY' not in os.environ: sys.exit('Set the environment variable ELEVENLABS_API_KEY first.')
    os.makedirs(out, exist_ok=True)

def kokoro_say(sentence):
    samples, sr = kokoro.create(sentence.replace(' — ', ', ').replace('A.M.', 'A M'), voice=tts[2], speed=0.96, lang='en-us')
    assert sr == SR
    loud = np.where(np.abs(samples) > 0.01)[0]
    return samples[max(0, loud[0] - 480): loud[-1] + 1200].astype(np.float32)

t, audio, words, parts, fresh = LEAD, [np.zeros(int(LEAD * SR), np.float32)], [], [], 0
for kind, v in blocks:
    if kind == 'gap':
        t += v; audio.append(np.zeros(int(v * SR), np.float32)); continue
    start = t
    if eleven:
        take, mp3, new = eleven_take(v, voice)
        fresh += new
        clip = decode(mp3)
        words += words_from_characters(take, t)
        audio.append(clip); t += len(clip) / SR
    else:
        for i, s in enumerate(sentences_of(v)):
            if i: t += GAP_SENTENCE; audio.append(np.zeros(int(GAP_SENTENCE * SR), np.float32))
            toks = [w for w in s.split() if re.search(r'\w', w)]
            w8 = [syllables(w) + pause_after(w) for w in toks]
            clip = kokoro_say(s) if kokoro else np.zeros(int(sum(w8) / RATE * SR), np.float32)
            dur, acc = len(clip) / SR, 0.0
            for w, k in zip(toks, w8):
                a = t + dur * acc / sum(w8); acc += k
                words.append({'word': w.strip(STRIP), 'start': round(a, 3), 'end': round(t + dur * (acc - pause_after(w)) / sum(w8), 3)})
            audio.append(clip); t += dur
    parts.append({'text': v, 'start': round(start, 3), 'end': round(t, 3)})

# the script's own words, in order, must be exactly what got timed
expected = [w.strip(STRIP) for kind, v in blocks if kind == 'para' for w in v.split() if re.search(r'\w', w)]
if [w['word'] for w in words] != expected:
    got = [w['word'] for w in words]
    k = next((i for i, (a, b) in enumerate(zip(got, expected)) if a != b), min(len(got), len(expected)))
    sys.exit(f'Timing mismatch at word {k}: timed {got[k:k + 4]} but the script has {expected[k:k + 4]} '
             f'({len(got)} timed, {len(expected)} in script). words.json not written; recorded takes are kept.')

total = round(t + TAIL, 3)
mode = 'elevenlabs' if eleven else 'scratch-tts' if kokoro else 'estimate'
os.makedirs(out, exist_ok=True)
json.dump({'mode': mode, 'duration': total, 'paragraphs': parts, 'words': words}, open(f'{out}/words.json', 'w'), indent=1)
if eleven or kokoro:
    pcm = np.concatenate(audio + [np.zeros(int(TAIL * SR), np.float32)])
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', 'pipe:0', '-ar', '48000', '-ac', '2',
                    *([] if eleven else ['-af', 'loudnorm=I=-18:TP=-2']), '-c:a', 'libmp3lame', '-b:a', '192k', f'{out}/narration.mp3'], input=pcm.tobytes(), check=True)
print(f'{mode}: {total} s, {len(words)} words' + (f', {fresh} paragraph(s) recorded, {len(parts) - fresh} reused' if eleven else ''))
for p in parts: print(f"  {int(p['start'] // 60)}:{p['start'] % 60:05.2f}  {p['text'][:72]}")
