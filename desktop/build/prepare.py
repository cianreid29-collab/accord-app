from pathlib import Path as P
import re,sys,hashlib,base64
doc=(P(sys.argv[1])/'index.html').read_text()
def replace(a,b):
 global doc
 assert a in doc,a
 doc=doc.replace(a,b)
replace('window.accordMac','window.accordInstalled')
replace('CoreMIDI · ','MIDI natif · ')
replace('Le lanceur crée cette entrée virtuelle sans bus IAC.', 'Accord crée cette entrée virtuelle sans bus IAC.')
replace('Choisis Accord ici et dans MIDI From sur Live.', 'Sur Mac, sélectionne Accord ici et dans MIDI From sur Live si le port est disponible. Sur Windows, sélectionne ton bus virtuel aux deux endroits.')
replace('Autorise l’accès aux appareils MIDI si le navigateur te le demande.', 'Recherche des périphériques MIDI de l’ordinateur…')
replace('  bus = null;\n  if (p) {','  if (bus && bus!==p) await bus.close?.();\n  bus = null;\n  if (p) {')
replace('if (document.hidden && bus) quiet();','if (document.hidden && bus && !direct) quiet();')
replace('    browserName() +\n    " · " +','    "Accord · " +')
replace('window.accordInstalled ? "MIDI natif · " : ""','window.accordInstalled ? "MIDI natif · " : ""')
replace('Fichier local','Application')
replace('Dans les paramètres du site, autorise les appareils MIDI puis recharge la page.', 'Vérifie les permissions de ton ordinateur et le pilote de ton clavier.')
replace('  switch (err?.name) {','  if(window.accordInstalled)return "Accord ne peut pas ouvrir le port MIDI. Ferme les autres applications utilisant ce clavier pour le test et vérifie son pilote.";\n  switch (err?.name) {')
replace('Reste sur Accord pour jouer. La sortie se coupe lorsque l’onglet est masqué.', 'Pour jouer avec Live en arrière-plan, utilise Direct.')
replace('Ouvre Accord dans un onglet à part. Si nécessaire, utilise HTTPS ou localhost dans Chrome ou Edge, puis autorise le MIDI.', 'Sur Mac, garde le port virtuel Accord pour la sortie, jamais pour le clavier d’entrée.')
replace('Autorise le micro dans le navigateur et dans les réglages de confidentialité de ton ordinateur.', 'Vérifie dans les réglages de confidentialité du système que le microphone est autorisé pour Accord.')
replace('<script>const samples=', '<script src="renderer.js"></script><script>const samples=')
hashes=['\'sha256-'+base64.b64encode(hashlib.sha256(code.encode()).digest()).decode()+'\'' for code in re.findall(r'<script>(.*?)</script>',doc,re.S)]
assert len(hashes)==2
policy="default-src 'none'; script-src 'self' "+' '.join(hashes)+"; img-src 'self' data:; style-src 'unsafe-inline'; font-src data:; media-src blob:; connect-src 'none'; base-uri 'none'; object-src 'none'"
replace('<meta charset="utf-8">','<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+policy+'">')
P('app/index.html').write_text(doc)
