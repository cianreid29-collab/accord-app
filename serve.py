"""Lanceur facultatif pour Chrome et Edge. Sert uniquement Accord sur cet ordinateur."""
import http.server, pathlib, webbrowser,sys
class Accord(http.server.BaseHTTPRequestHandler):
 def do_GET(self):
  if self.path not in ('/','/index.html'):
   self.send_error(404);return
  data=(pathlib.Path(__file__).resolve().parent/'index.html').read_bytes()
  self.send_response(200)
  self.send_header('Content-Type','text/html; charset=utf-8')
  self.send_header('Content-Length',str(len(data)))
  self.send_header('Cache-Control','no-store')
  self.send_header('Permissions-Policy','midi=(self)')
  self.send_header('X-Frame-Options','DENY')
  self.end_headers();self.wfile.write(data)
if __name__=='__main__':
 with http.server.ThreadingHTTPServer(('127.0.0.1',8765),Accord) as httpd:
  url='http://127.0.0.1:8765'
  print('Ouvrez', url, 'dans Chrome ou Edge. Ctrl+C pour quitter.',flush=True)
  try:httpd.serve_forever()
  except KeyboardInterrupt:pass
