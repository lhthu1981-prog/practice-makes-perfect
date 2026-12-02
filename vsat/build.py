import sys
api=sys.argv[1]; out=sys.argv[2] if len(sys.argv)>2 else 'index.html'
t=open('app.html').read().replace('__BASE_CSS__',open('base.css').read()).replace('__API_URL__',api).replace('__QRLIB__',open('qrlib.min.js').read()).replace('__BANNER__',__import__('base64').b64encode(open('banner.jpg','rb').read()).decode())
assert '<'+'?' not in t
open(out,'w').write(t); print('OK',out,len(t)//1024,'KB')
