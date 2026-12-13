"""Accord • pont CoreMIDI local pour macOS, sans module Python tiers."""
import ctypes as C
import http.server, json, os, pathlib, platform, queue, secrets, struct, subprocess, sys, threading
from urllib.parse import urlsplit

U,P,L=C.c_uint32,C.c_void_p,C.c_size_t
Read=C.CFUNCTYPE(None,P,P,P)
UTF8=0x08000100
ARM=platform.machine().lower().startswith(('arm','aarch'))
def bind(lib,name,result,*args):
    f=getattr(lib,name)
    f.argtypes=args
    f.restype=result
    return f

def check(status):
    if status:raise RuntimeError('CoreMIDI, code '+str(status))

def decode(data):
    """CoreMIDI produit des messages complets sans running status, sauf les SysEx ignorés."""
    i=0
    while i<len(data):
        code=data[i]
        if code==240:break
        if code<128 or code>=240:
            i+=1
            continue
        category=code>>4
        size=2 if category in (12,13) else 3
        if i+size>len(data):break
        if category in (8,9) or (category==11 and data[i+1] in (64,120,123)):
            yield list(data[i:i+size])
        i+=size

def packets(address,arm=ARM):
    count=U.from_address(address).value
    packet=address+4
    for _ in range(count):
        length=C.c_uint16.from_address(packet+8).value
        yield from decode(C.string_at(packet+10,length))
        packet+=10+length
        if arm:packet=(packet+3)&~3

class Core:
    def __init__(self):
        self.events=queue.Queue(2048)
        self.selected=0
        self.channels=set()
        self.lock=threading.RLock()
        cf=C.CDLL('/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation')
        m=C.CDLL('/System/Library/Frameworks/CoreMIDI.framework/CoreMIDI')
        self.clock=bind(C.CDLL('/usr/lib/libSystem.B.dylib'),'mach_absolute_time',C.c_uint64)
        self.release=bind(cf,'CFRelease',None,P)
        self.readstring=bind(cf,'CFStringGetCString',C.c_bool,P,P,C.c_long,U)
        self.getprop=bind(m,'MIDIObjectGetStringProperty',C.c_int,U,P,P)
        self.display=P.in_dll(m,'kMIDIPropertyDisplayName')
        self.count=bind(m,'MIDIGetNumberOfSources',L)
        self.source=bind(m,'MIDIGetSource',U,L)
        self.attach=bind(m,'MIDIPortConnectSource',C.c_int,U,U,P)
        self.detach=bind(m,'MIDIPortDisconnectSource',C.c_int,U,U)
        self.deliver=bind(m,'MIDIReceived',C.c_int,U,P)
        self.dispose=bind(m,'MIDIClientDispose',C.c_int,U)
        self.callback=Read(self.on_receive)
        self.client,self.port,self.output=U(),U(),U()
        label=bind(cf,'CFStringCreateWithCString',P,P,C.c_char_p,U)(None,b'Accord',UTF8)
        try:
            check(bind(m,'MIDIClientCreate',C.c_int,P,P,P,P)(label,None,None,C.byref(self.client)))
            check(bind(m,'MIDIInputPortCreate',C.c_int,U,P,Read,P,P)(self.client,label,self.callback,None,C.byref(self.port)))
            check(bind(m,'MIDISourceCreate',C.c_int,U,P,P)(self.client,label,C.byref(self.output)))
        finally:self.release(label)

    def on_receive(self,address,_,source):
        if source!=self.selected:return
        for data in packets(address):
            try:self.events.put_nowait([str(source),data])
            except queue.Full:break

    def inputs(self):
        names={}
        for i in range(self.count()):
            src=self.source(i)
            if not src or src==self.output.value:continue
            name=P()
            title='MIDI '+str(src)
            if self.getprop(src,self.display,C.byref(name))==0 and name.value:
                buf=C.create_string_buffer(1024)
                if self.readstring(name,buf,len(buf),UTF8):title=buf.value.decode('utf8','replace')
                self.release(name)
            names[str(src)]=title
        return names

    def select(self,value):
        with self.lock:
            src=int(value)
            if src and str(src) not in self.inputs():raise ValueError('Port absent')
            if src==self.selected:return
            if self.selected:self.detach(self.port,self.selected)
            self.selected=0
            if src:
                check(self.attach(self.port,src,P(src)))
                self.selected=src

    def send(self,messages):
        with self.lock:
            for data in messages:
                if not isinstance(data,list) or len(data)!=3 or not all(type(v)==int for v in data):raise ValueError()
                cmd,n,v=data
                if not (0<=n<=127 and 0<=v<=127 and (cmd>>4 in (8,9) or (cmd>>4==11 and n in (64,120,123)))):raise ValueError()
                self.channels.add(cmd&15)
                # Un MIDIPacketList compact, alignement 4, horodatage de la machine.
                raw=C.create_string_buffer(struct.pack('=IQHBBB',1,self.clock(),3,cmd,n,v),24)
                check(self.deliver(self.output,raw))

    def stop(self):
        with self.lock:
            self.select(0)
            self.send([[176+c,k,0] for c in list(self.channels) for k in (64,123)])
            self.channels.clear()

def server(core,html):
    token='/'+secrets.token_urlsafe(24)+'/'
    class Local(http.server.BaseHTTPRequestHandler):
        def log_message(self,*a):pass
        def valid(self):
            return (self.headers.get('Host')==host and self.path.startswith(token)
                    and self.headers.get('Origin',origin)==origin
                    and self.headers.get('Sec-Fetch-Site','none') in ('none','same-origin'))
        def head(self,kind):
            self.send_response(200)
            self.send_header('Content-Type',kind)
            self.send_header('Cache-Control','no-store')
            self.send_header('Referrer-Policy','no-referrer')
            self.send_header('X-Frame-Options','DENY')
            self.send_header('Cross-Origin-Resource-Policy','same-origin')
            self.end_headers()
        def do_GET(self):
            if not self.valid():return self.send_error(404)
            if self.path==token:
                self.head('text/html; charset=utf-8');self.wfile.write(html)
            elif self.path==token+'ports':
                self.head('application/json');self.wfile.write(json.dumps(core.inputs()).encode())
            elif self.path==token+'events':
                self.head('text/event-stream')
                try:
                    while True:
                        try:
                            data=core.events.get(timeout=1)
                            self.wfile.write(b'data: '+json.dumps(data).encode()+b'\n\n')
                        except queue.Empty:self.wfile.write(b': ping\n\n')
                        self.wfile.flush()
                except OSError:pass
            else:self.send_error(404)
        def do_POST(self):
            if not self.valid() or self.headers.get('Origin')!=origin:return self.send_error(403)
            try:
                size=int(self.headers.get('Content-Length',0))
                if not 0<size<=65536:raise ValueError()
                data=json.loads(self.rfile.read(size))
                if self.path==token+'select':core.select(data)
                elif self.path==token+'play':core.send(data)
                elif self.path==token+'stop':core.stop()
                else:raise ValueError()
            except (TypeError,ValueError,RuntimeError,OverflowError):return self.send_error(400)
            self.send_response(204);self.end_headers()
    srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),Local)
    host='127.0.0.1:'+str(srv.server_port)
    origin='http://'+host
    return srv,origin+token

def main():
    if sys.platform!='darwin':sys.exit("Ce lanceur est réservé à macOS. Ouvrez index.html dans Chrome ou Edge.")
    root=pathlib.Path(__file__).resolve().parent
    html=(root/'index.html').read_text(encoding='utf8')
    js=(root/'coremidi.js').read_text(encoding='utf8')
    html=html.replace('</head>','<script>'+js+'</script></head>',1)
    core=Core()
    srv,url=server(core,html.encode('utf8'))
    print('Accord · CoreMIDI prêt. Gardez cette fenêtre ouverte. Ctrl+C pour quitter.\n'+url,flush=True)
    subprocess.run(['open','-a','Safari',url],check=False)
    try:srv.serve_forever()
    except KeyboardInterrupt:pass
    finally:
        srv.server_close()
        try:core.stop()
        finally:core.dispose(core.client)
if __name__=='__main__':main()
