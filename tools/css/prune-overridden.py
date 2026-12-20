"""Run from the repo root: python3 tools/css/prune-overridden.py [--list] [--write]

Finds declarations in index.html's inline <style> blocks that a later rule overrides for certain: same context (same at-rule
chain), same selector (each selector of a list), same property or a shorthand that sets it, and not losing on !important.
Later sources: later inline blocks and ui/ui.css (loaded after them). Such a declaration never shows: ui/ui.css is a render-blocking style sheet after the inline blocks, so the later rule
always wins, from the first paint on. --list shows them, --write takes them out (and rules left empty). Design, 14.12.2026."""
import re, sys, json
SH = {
 'margin':['margin-top','margin-right','margin-bottom','margin-left'],
 'padding':['padding-top','padding-right','padding-bottom','padding-left'],
 'inset':['top','right','bottom','left'],
 'overflow':['overflow-x','overflow-y'],
 'gap':['row-gap','column-gap'],
 'flex':['flex-grow','flex-shrink','flex-basis'],
 'background':['background-color','background-image','background-position','background-size','background-repeat','background-attachment','background-origin','background-clip'],
 'border-radius':['border-top-left-radius','border-top-right-radius','border-bottom-right-radius','border-bottom-left-radius'],
 'font':['font-style','font-variant','font-weight','font-stretch','font-size','line-height','font-family'],
 'border':['border-top','border-right','border-bottom','border-left','border-width','border-style','border-color','border-top-width','border-top-style','border-top-color','border-right-width','border-right-style','border-right-color','border-bottom-width','border-bottom-style','border-bottom-color','border-left-width','border-left-style','border-left-color'],
 'outline':['outline-width','outline-style','outline-color'],
 'transition':['transition-property','transition-duration','transition-timing-function','transition-delay'],
 'animation':['animation-name','animation-duration','animation-timing-function','animation-delay','animation-iteration-count','animation-direction','animation-fill-mode','animation-play-state'],
 'text-decoration':['text-decoration-line','text-decoration-style','text-decoration-color','text-decoration-thickness'],
 'list-style':['list-style-type','list-style-position','list-style-image'],
 'place-items':['align-items','justify-items'],'place-content':['align-content','justify-content'],'place-self':['align-self','justify-self'],
 'grid-template':['grid-template-rows','grid-template-columns','grid-template-areas'],
}
for side in ['top','right','bottom','left']:
    SH['border-'+side]=['border-'+side+'-width','border-'+side+'-style','border-'+side+'-color']
def covers(later, earlier):
    if later==earlier: return True
    seen=set(); st=[later]
    while st:
        p=st.pop()
        for q in SH.get(p,[]):
            if q==earlier: return True
            if q not in seen: seen.add(q); st.append(q)
    return False

def strip_comments(s):
    out=[];i=0;n=len(s)
    while i<n:
        if s.startswith('/*',i):
            j=s.find('*/',i+2); j=n if j<0 else j+2
            out.append(' '*(j-i)); i=j
        elif s[i] in '"\'':
            q=s[i]; j=i+1
            while j<n and s[j]!=q:
                j+=2 if s[j]=='\\' else 1
            out.append(s[i:j+1]); i=j+1
        else: out.append(s[i]); i+=1
    return ''.join(out)

def parse(s, base=0, ctx=()):
    """yield ('rule', ctx, prelude, body_start, body_end) and ('at', ctx, prelude, start, end) with absolute offsets"""
    c=strip_comments(s); i=0; n=len(c); items=[]
    while i<n:
        while i<n and c[i] in ' \t\r\n;': i+=1
        if i>=n: break
        st=i
        # read prelude to { or ;
        depth=0
        while i<n and c[i] not in '{;':
            if c[i] in '"\'':
                q=c[i]; i+=1
                while i<n and c[i]!=q: i+=2 if c[i]=='\\' else 1
            if c[i]=='(' : depth+=1
            i+=1
        if i>=n: break
        prelude=c[st:i].strip()
        if c[i]==';': items.append(('stmt',ctx,prelude,base+st,base+i+1)); i+=1; continue
        # find matching brace
        j=i+1; d=1
        while j<n and d:
            ch=c[j]
            if ch in '"\'':
                q=ch; j+=1
                while j<n and c[j]!=q: j+=2 if c[j]=='\\' else 1
            elif ch=='{': d+=1
            elif ch=='}': d-=1
            j+=1
        body=(i+1,j-1)
        if prelude.startswith('@') and re.match(r'@(media|supports|container|layer|document)\b',prelude):
            items.append(('group',ctx,prelude,base+st,base+j))
            items+=parse(s[body[0]:body[1]], base+body[0], ctx+(re.sub(r'\s+',' ',prelude),))
        elif prelude.startswith('@'):
            items.append(('at',ctx,re.sub(r'\s+',' ',prelude),base+st,base+j,base+body[0],base+body[1]))
        else:
            items.append(('rule',ctx,prelude,base+st,base+j,base+body[0],base+body[1]))
        i=j
    return items

def split_top(s, sep):
    out=[];d=0;cur=[];q=None
    for ch in s:
        if q:
            cur.append(ch)
            if ch==q: q=None
            continue
        if ch in '"\'': q=ch
        elif ch in '([': d+=1
        elif ch in ')]': d-=1
        if ch==sep and d==0: out.append(''.join(cur)); cur=[]
        else: cur.append(ch)
    out.append(''.join(cur)); return out

def decls(text, base):
    """list of (prop, important, start, end) for declarations in a rule body (offsets absolute, end includes the ;)"""
    c=strip_comments(text); res=[]; pos=0
    for part in split_top(c,';'):
        st=pos; pos+=len(part)+1
        if ':' not in part or not part.strip(): continue
        prop=part.split(':',1)[0].strip()
        if not prop.startswith('--'): prop=prop.lower()  # custom properties are case-sensitive
        imp=bool(re.search(r'!\s*important\s*$',part.strip()))
        res.append((prop,imp,base+st,base+min(pos,len(c))))
    return res

def norm_sel(s): return re.sub(r'\s*([>+~,])\s*',r'\1',re.sub(r'\s+',' ',s.strip()))

def collect(src, items, srcid):
    out=[]
    for it in items:
        if it[0]=='rule':
            _,ctx,pre,st,en,bs,be=it
            sels=[norm_sel(x) for x in split_top(pre,',')]
            ds=decls(src[bs:be],bs)
            out.append(dict(kind='rule',src=srcid,ctx=ctx,sels=sels,decls=ds,start=st,end=en,bs=bs,be=be))
        elif it[0]=='at':
            out.append(dict(kind='at',src=srcid,ctx=it[1],pre=it[2],start=it[3],end=it[4]))
    return out

# Kept inline on purpose even when ui.css overrides them (code review of #609):
# - the colour tokens, so the page still has its colours if ui.css fails to load
# - .shot.vz img max-width:100%, the fallback for ui.css's max-width:100cqw on Safari before 16
KEEP=[(':root',lambda p:p.startswith('--')),('.shot.vz img',lambda p:p=='max-width')]
def keep(sels,prop): return any(s in sels and f(prop) for s,f in KEEP)

def main():
    write='--write' in sys.argv
    html=open('index.html').read(); ui=open('ui/ui.css').read()
    blocks=[(m.start(1),m.end(1)) for m in re.finditer(r'<style>(.*?)</style>',html[:html.find('<body')],re.S)]
    seq=[]
    for k,(a,b) in enumerate(blocks):
        seq+= [dict(r,order=(k,i)) for i,r in enumerate(collect(html,parse(html[a:b],a),'inline'))]
    seq+= [dict(r,order=(99,i)) for i,r in enumerate(collect(ui,parse(ui),'ui'))]
    dead=[]  # (start,end) declaration spans in html
    for idx,r in enumerate(seq):
        if r['src']!='inline' or r['kind']!='rule': continue
        later=[x for x in seq[idx+1:] if x['kind']=='rule' and x['ctx']==r['ctx']]
        for (prop,imp,ds,de) in r['decls']:
            ok=True
            for sel in r['sels']:
                hit=False
                for x in later:
                    if sel in x['sels']:
                        for (p2,i2,_,_) in x['decls']:
                            if covers(p2,prop) and (i2 or not imp): hit=True;break
                    if hit:break
                if not hit: ok=False;break
            if ok and not keep(r['sels'],prop): dead.append((ds,de,prop,r['sels'][0]))
    # duplicate @keyframes: an earlier one with the same name in the same context is dead
    deadat=[]
    for idx,r in enumerate(seq):
        if r['src']=='inline' and r['kind']=='at' and r['pre'].startswith('@keyframes'):
            if any(x['kind']=='at' and x['pre']==r['pre'] and x['ctx']==r['ctx'] for x in seq[idx+1:]): deadat.append((r['start'],r['end'],r['pre']))
    tot=sum(e-s for s,e,_,_ in dead)+sum(e-s for s,e,_ in deadat)
    print('dead declarations',len(dead),'dead keyframes',len(deadat),'bytes',tot)
    if '--list' in sys.argv:
        for s,e,p,sel in dead: print(sel,'|',html[s:e].strip()[:90])
        for s,e,p in deadat: print('KF',p)
    if write:
        spans=sorted([(s,e) for s,e,_,_ in dead]+[(s,e) for s,e,_ in deadat],reverse=True)
        out=html
        for s,e in spans: out=out[:s]+out[e:]
        # drop rules left with no declarations
        # only inside <style> blocks: the head's scripts and comments are left alone
        empty=lambda m: re.sub(r'(?:(?<=[}{;])|(?<=\*/))\s*(?:(?!/\*|\*/)[^{}@;])+\{\s*;*\s*\}','',m.group(0))  # a comment before an emptied rule stays
        for _ in range(3):
            head=out[:out.find('<body')]
            out=re.sub(r'<style>.*?</style>',empty,head,flags=re.S)+out[out.find('<body'):]
        open('index.html','w').write(out)
main()
