"""Add a fuller note to each chapter of a content file, and drop one- to three-word filler notes.
Use: enrich.py content/full/x.txt notes.txt   (notes: "@title prefix", then one line per chapter)"""
import re,sys
f,m=sys.argv[1:]; add={}; cur=None
for l in open(m):
    l=l.rstrip('\n')
    if l.startswith('@'): cur=l[1:]; add[cur]=[]
    elif l.strip(): add[cur].append(l)
s=open(f).read(); parts=re.split(r'(?m)^(?=@)',s); used=set(); bad=0
def filler(x): return len(x.split())<=3 and not re.search(r'[=<>0-9`→×÷/]',x)
for i,p in enumerate(parts):
    k=next((k for k in add if re.sub(r'^@\S+ ','',p).startswith(k) and re.match(r'[,\s|]',re.sub(r'^@\S+ ','',p)[len(k):][:1] or ' ')),None)
    if not k: continue
    used.add(k); ch=re.split(r'(?m)^#\n',p)
    if len(ch)-1!=len(add[k]): print('COUNT',k,len(ch)-1,len(add[k])); bad=1; continue
    for j,n in enumerate(add[k],1):
        if n in ch[j]: continue
        L=ch[j].split('\n'); L=[x for x in L if not(x.startswith('- ') and filler(x[2:]))]
        last=max(q for q,x in enumerate(L) if x.startswith('- ')); L.insert(last+1,'- '+n); ch[j]='\n'.join(L)
    parts[i]='#\n'.join(ch)
for k in add:
    if k not in used: print('UNUSED',k); bad=1
if not bad: open(f,'w').write(''.join(parts)); print('ok',f,sum(map(len,add.values())))
