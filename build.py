"""Reconstruit l’application autonome avec les ressources locales."""
from pathlib import Path as P
from html import escape
import json, base64
s=P("src/page.html").read_text()
licenses=P("LICENCES.txt").read_text()
js=P("assets/libraries.js").read_text()
icons=json.loads(P("assets/icons.json").read_text())

def b(f):
    return base64.b64encode(f.read_bytes()).decode()

data={f.stem:b(f) for f in P('samples').glob('*.mp3')}
s=s.replace('PIANO_HERE',b(P('piano.webp'))).replace('TREBLE_HERE',b(P('treble.webp')))
css=P('src/ui.css').read_text().replace('FONT_HERE',b(P('assets/manrope.woff2')))
css+='\n'+P('src/lab.css').read_text()
app=P('src/main.js').read_text().replace('/* LAB */',P('src/lab.js').read_text())
P('index.html').write_text(s.replace('CSS_HERE',css).replace('LICENSES_HERE',escape(licenses)).replace('LIBRARIES_HERE',js).replace('SAMPLES_HERE',json.dumps(data)).replace('ICONS_HERE',json.dumps(icons)).replace('APP_HERE',app))
