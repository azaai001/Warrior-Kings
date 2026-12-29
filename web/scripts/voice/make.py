"""Records the lines of the story and the arena with Kokoro-82M (Apache 2.0), on this machine. Reads scripts/voice/lines.ts output on stdin.

Setup: pip install kokoro-onnx soundfile, then put kokoro-v1.0.onnx and voices-v1.0.bin (kokoro-onnx release
"model-files-v1.0") in KOKORO_DIR. Only missing lines are recorded; recordings no longer used are deleted.
Usage: VOICE_PYTHON=/path/to/venv/bin/python KOKORO_DIR=... npm run assets:voice
"""
import json, os, re, sys
from pathlib import Path
import numpy as np, soundfile as sf
from kokoro_onnx import Kokoro

OUT = Path(__file__).resolve().parents[2] / 'public/assets/story/voice'
DIR = Path(os.environ.get('KOKORO_DIR', '.'))
# Voice (a blend is allowed) and speed.
CAST = {
    'narrator': ('bm_george', 0.94), 'ogun': ('am_fenrir', 0.95), 'ewuare': ('am_fenrir', 0.9), 'emotan': ('bf_emma', 0.93), 'uwaifiokun': ('am_adam', 0.95),
    'ozolua': ('am_onyx', 0.92), 'ezomo': ('am_michael', 0.97), 'warrior': ('am_eric', 1.03), 'aveiro': ('pm_alex', 0.95), 'idia': ('af_nicole+bf_isabella', 0.9), 'esigie': ('am_puck+am_onyx', 0.95),
    'delegate': ('bm_lewis', 1.0), 'chair': ('bm_daniel', 0.95), 'gallwey': ('bm_daniel', 1.0), 'asoro': ('am_onyx+am_fenrir', 0.92), 'ovonramwen': ('bm_lewis+am_onyx', 0.86), 'ologbosere': ('am_michael+am_onyx', 0.97),
    'caster': ('am_adam+am_michael', 0.95), 'toll': ('am_eric+bm_fable', 1.0), 'headman': ('bm_fable+am_adam', 0.9), 'trader': ('am_liam', 1.0), 'trader-f': ('af_kore', 1.0), 'shopper': ('am_echo', 1.0), 'shopper-f': ('bf_alice', 1.0),
    'herald': ('am_fenrir+bm_lewis', 0.98), 'mate-1': ('am_eric', 1.12), 'mate-2': ('am_michael', 1.12), 'mate-3': ('am_liam', 1.12),
    'carrier': ('am_puck', 1.02), 'elder': ('bm_fable', 0.88), 'drummer': ('am_liam+am_echo', 1.0), 'guard': ('am_michael', 1.0),
}
# Names the English rules get wrong, in IPA. Approximations of the Edo names: correct them here, delete the affected files and run again.
SAY = {
    'Ovonramwen': 'ˌɔvɔnɹˈɑːmwɛn', 'Ologbosere': 'ɔlˌɔɡbɔsˈɛɹɛ', 'Uwaifiokun': 'ˌuːwaɪfiˈoʊkuːn', 'Ewuare': 'ɛwuˈɑːɹɛ', 'Ogun': 'oʊɡˈuːn', 'Emotan': 'ˌɛmɔtˈɑːn', 'Ozolua': 'ˌɔzɔlˈuːɑː', 'Esigie': 'ɛsˈiːɡiɛ', 'Idia': 'iːdˈiːɑː',
    'Asoro': 'ɑːsˈɔɹɔ', 'Ezomo': 'ɛzˈɔmɔ', 'Iyoba': 'iːjˈɔbɑː', 'iyoba': 'iːjˈɔbɑː', 'Oba': 'ˈɔbɑː', 'Obas': 'ˈɔbɑːz', 'Igala': 'iːɡˈɑːlɑː', 'Ughoton': 'uːɡˈoʊtɔn', 'Gelegele': 'ɡˌɛlɛɡˈɛlɛ', 'Ugbine': 'uːɡbˈiːnɛ', 'Oguola': 'oʊɡwˈoʊlɑː', 'Akenzua': 'ˌɑːkɛnzˈuːɑː', 'Eweka': 'ɛwˈɛkɑː',
    'SiteA': 'ˈeɪ', 'Benin': 'bɛnˈiːn', 'ada': 'ˈɑːdɑː', 'eben': 'ˈɛbɛn', 'João': 'ʒwˈaʊn', 'Afonso': 'ɐfˈɔnsuː', 'Aveiro': 'ɐvˈeɪɹuː', 'Calabar': 'kˈæləbˌɑː',
}
NAME = re.compile(r'\b(' + '|'.join(sorted(SAY, key=len, reverse=True)) + r')\b')


def phonemes(k, text):
    text = text.replace('’', "'").replace('1884-1885', '1884 to 1885').replace('Eweka II', 'Eweka the Second').replace('Akenzua II', 'Akenzua the Second').replace('Ewuare II', 'Ewuare the Second')
    text = re.sub(r'\b(at|Defend) A\b', r'\1 SiteA', text)  # the letter, not the word
    text = re.sub(r'\b(1\d|20)(\d\d)\b', r'\1 \2', text)  # years: eighteen ninety-seven
    out = ''
    for i, part in enumerate(NAME.split(text)):
        if i % 2: out += SAY[part]; continue
        body = part.strip()
        if not re.search(r'\w', body): out += part; continue
        if body.startswith("'s"): out += 'z'; body = body[2:].strip(); part = ' ' + body + (' ' if part[-1] == ' ' else '')
        out += (' ' if part[:1] == ' ' else '') + (k.tokenizer.phonemize(body, 'en-gb').strip() if re.search(r'\w', body) else body) + (' ' if part[-1:] == ' ' else '')
    return re.sub(r'\s+', ' ', out).strip()


def main():
    lines = json.load(sys.stdin); OUT.mkdir(parents=True, exist_ok=True)
    want = {l['file'] for l in lines}
    for f in OUT.glob('*.mp3'):
        if f.stem not in want: f.unlink()
    todo = [l for l in lines if not (OUT / f"{l['file']}.mp3").exists()]
    n, of = (int(x) for x in os.environ.get('VOICE_PART', '0/1').split('/')); todo = todo[n::of]
    print(f'{len(lines)} lines, {len(todo)} to record', flush=True)
    if not todo: return
    k = Kokoro(str(DIR / 'kokoro-v1.0.onnx'), str(DIR / 'voices-v1.0.bin'))
    for i, l in enumerate(todo):
        voice, speed = CAST[l['who']]; style = sum(k.get_voice_style(v) for v in voice.split('+')) / len(voice.split('+'))
        a, rate = k.create(phonemes(k, l['text']), style, speed, 'en-gb', is_phonemes=True)
        rms = np.sqrt(np.mean(a[np.abs(a) > 0.01] ** 2)); a = np.clip(a * (0.11 / rms), -0.97, 0.97)  # one loudness for everybody
        tmp = OUT / f".{l['file']}.part"; sf.write(tmp, a, rate, format='MP3', bitrate_mode='VARIABLE', compression_level=0.6); tmp.rename(OUT / f"{l['file']}.mp3")
        if i % 20 == 0: print(i, l['who'], l['text'][:50], flush=True)


main()
