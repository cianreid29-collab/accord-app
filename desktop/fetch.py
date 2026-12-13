from pathlib import Path
import hashlib,subprocess,concurrent.futures
version='45.7.0'
url=f'https://github.com/electron/electron/releases/download/v{version}/'
def get(url,file):
 subprocess.run(['curl','-fsSL','--retry','2',url,'-o',file],check=True)
get(url+'SHASUMS256.txt','shasums')
def fetch(arch):
 f=f'electron-v{version}-{arch}.zip'
 sha=next(row.split()[0] for row in Path('shasums').read_text().splitlines() if row.endswith(' '+f) or row.endswith('*'+f))
 if not Path(f).exists():get(url+f,f)
 print(arch,Path(f).stat().st_size,flush=True)
 assert hashlib.sha256(Path(f).read_bytes()).hexdigest()==sha
 subprocess.run(['unzip','-qo',f,'-d',arch],check=True)
with concurrent.futures.ThreadPoolExecutor(4) as pool:list(pool.map(fetch,['darwin-arm64','darwin-x64','win32-x64','linux-x64']))
