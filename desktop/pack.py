from pathlib import Path as P
import shutil as s,subprocess as sp,plistlib as pl,sys
def run(*a):sp.run(a,check=True)
def midi(a):return P('../node_modules/@julusian/midi/prebuilds/midi-'+a+'/node-napi-v7.node')
def fat(out,a,b):
 run('./rcodesign','macho-universal-create','-o',out,a,b)
 out.chmod(0o755)
def resources(r):
 for f in ['app.asar','Link-source.zip','MIDI.txt','../Accord/LICENCES.txt']:s.copy(f,r)
 (r/'default_app.asar').unlink(missing_ok=True)
if sys.argv[1]=='mac':
 a=P('darwin-arm64/Electron.app');b=P('darwin-x64/Electron.app');d=P('Accord.app')
 s.copytree(a,d,symlinks=True)
 for f in b.rglob('*'):
  if f.is_symlink() or not f.is_file():continue
  k=f.relative_to(b)
  if not (a/k).exists():s.copy(f,d/k)
  elif f.open('rb').read(4)==bytes.fromhex('cffaedfe'):fat(d/k,a/k,f)
 r=d/'Contents/Resources';resources(r)
 for f in ['LICENSE','LICENSES.chromium.html']:s.copy(a.parent/f,r)
 fat(r/'midi.node',midi('darwin-arm64'),midi('darwin-x64'))
 fat(r/'clock','links/clock-aarch64','links/intel')
 for bundle in [d,*d.glob('Contents/Frameworks/*Helper*.app')]:
  f=bundle/'Contents/Info.plist';p=pl.loads(f.read_bytes());old=p['CFBundleName'];new=old.replace('Electron','Accord')
  exe=f.parent/'MacOS'/old;exe.rename(exe.with_name(new))
  p.update(CFBundleName=new,CFBundleExecutable=new,CFBundleDisplayName=new,CFBundleIdentifier='fr.accord.piano'+('' if bundle==d else '.helper'+''.join(new.split()[2:]).strip('()')))
  if bundle==d:
   p.pop('ElectronAsarIntegrity',None)
   p.update(CFBundleVersion='0.4.0',CFBundleShortVersionString='0.4.0',LSApplicationCategoryType='public.app-category.music',NSMicrophoneUsageDescription='Enregistrer une prise dans Accord.',NSLocalNetworkUsageDescription='Synchroniser le looper avec Link.')
  f.write_bytes(pl.dumps(p))
  if bundle!=d:bundle.rename(bundle.with_name(new+'.app'))
 run(sys.executable,'icon.py')
 s.copy('Accord.icns',r/'electron.icns')
 run('./rcodesign','sign',d)
 run('zip','-1qry','../../output/APPLICATIONS/macOS/Accord-macOS-universel.zip',d)
else:
 d=P('win');s.copytree('win32-x64',d)
 (d/'electron.exe').rename(d/'Accord.exe')
 r=d/'resources';resources(r);s.copy(midi('win32-x64'),r/'midi.node');s.copy('links/clock.exe',r)
 with open('remove.nsh','w') as f:
  for p in sorted(d.rglob('*'),reverse=True):print(('RMDir' if p.is_dir() else 'Delete')+' "$INSTDIR\\'+str(p.relative_to(d)).replace('/','\\')+'"',file=f)
