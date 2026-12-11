import sys,os
d=os.path.dirname(os.path.abspath(__file__));out=sys.argv[1] if len(sys.argv)>1 else os.path.join(d,'..','index.html')
r=lambda f:open(os.path.join(d,f),encoding='utf-8').read()
p=r('page.html')
for k,f in [('CHARS','chars.js'),('ANALYZE','analyze.js'),('SONGS','songs.js'),('GAME','game.js')]:p=p.replace('/*@@%s@@*/'%k,r(f))
open(out,'w',encoding='utf-8').write(p);print(len(p))
