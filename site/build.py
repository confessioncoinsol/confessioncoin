import json,base64,sys
d='/tmp/cfn/data/'; t=open('/tmp/cfn/site/template.html').read()
b=lambda f: base64.b64encode(open(d+'img/'+f,'rb').read()).decode()
c=json.load(open(d+'confessions.json'))
rows=[[x['id'],x['text'],x['approx_date'],x['likes'],x['me_too'],x['tip_address'],x['tx']] for x in c]
data=json.dumps(rows,ensure_ascii=False).replace('<','\\u003c')
for k,v in {'__LOGO__':b('confessioncoin-desktop-logo.webp'),'__HAND__':b('confessioncoin-header-logo.webp'),'__BAR__':b('confessioncoin-bar.webp'),'__BURST__':b('burst.webp'),'__LINES__':b('lines.webp'),'__DATA__':data}.items(): t=t.replace(k,v)
open('/tmp/cfn/site/index.html','w').write(t); print(len(t))
