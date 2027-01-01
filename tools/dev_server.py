#!/usr/bin/env python3
"""Servidor local de desarrollo: sin caché, /ph/ -> carpeta de fuentes, y POST /__save/<archivo> (solo assets/trees y dev/out)."""
import http.server, os, sys, re
R=os.path.realpath(os.path.join(os.path.dirname(__file__),'..')); PH=os.path.realpath(sys.argv[2]) if len(sys.argv)>2 else None
class H(http.server.SimpleHTTPRequestHandler):
    extensions_map={**http.server.SimpleHTTPRequestHandler.extensions_map,'.js':'text/javascript','.glb':'model/gltf-binary','.webp':'image/webp','.hdr':'application/octet-stream'}
    def __init__(s,*a,**k): super().__init__(*a,directory=R,**k)
    def translate_path(s,p):
        q=p.split('?')[0]
        if PH and q.startswith('/ph/'):
            f=os.path.realpath(os.path.join(PH,q[4:])); return f if f.startswith(PH+os.sep) else os.devnull
        return super().translate_path(p)
    def end_headers(s): s.send_header('Cache-Control','no-store'); super().end_headers()
    def do_POST(s):
        m=re.fullmatch(r'/__save/((?:assets/trees|dev/out)/[\w.-]+)',s.path)
        if not m: return s.send_error(403)
        f=os.path.join(R,m[1]); os.makedirs(os.path.dirname(f),exist_ok=True); open(f,'wb').write(s.rfile.read(int(s.headers['Content-Length']))); s.send_response(204); s.end_headers()
    def log_message(s,*a): pass
http.server.ThreadingHTTPServer(('127.0.0.1',int(sys.argv[1])),H).serve_forever()
