#!/usr/bin/env python3
"""
Builds the shop customers' pixel art (A6) into src/art/customerMaps.ts.

Each customer is drawn as body parts in materials (shirt, skin, denim...),
then shaded like the player sprite: light from the top-left, each part's
right and bottom edges in a darker shade of its own colour (no near-black
outline), and a speckled texture on fabric. Faces and small details are
placed pixel by pixel on top. Colour variants swap a material, e.g. a blue
shirt for a green one.

Run: python3 scripts/build-customers.py   (then npm test checks the maps)
"""
import json, os
W,H=40,65
# Material ramps (Endesga keys), darkest -> lightest. Index 2 is the base.
RAMPS={
 'skin':['d','w','u','s'], 'burn':['R','w','k','u'], 'tan':['e','d','b','t'],
 'blue':['1','B','B','L'], 'green':['h','f','F','G'], 'purple':['e','p','p','P'],
 'red':['e','R','R','E'], 'khaki':['d','b','t','s'], 'tweed':['e','d','b','t'],
 'grey':['1','2','3','4'], 'denim':['1','B','L','L'], 'white':['3','4','5','W'],
 'hairb':['e','e','d','b'], 'hairg':['2','3','4','5'], 'shoe':['e','e','d','b'],
 'oxblood':['e','R','R','E'], 'cap':['e','R','E','k'], 'cream':['b','t','s','s'],
 'gold':['r','O','Y','y'], 'sock':['4','5','W','W'], 'beanie':['h','f','F','G'],
 'canvas':['d','b','t','s'],
}
def h(x,y,s):  # deterministic noise 0..1
    v=(x*73856093 ^ y*19349663 ^ s*83492791) & 0xffffffff
    v=(v*2654435761)&0xffffffff
    return v/0xffffffff
class Fig:
    def __init__(s): s.m=[[None]*W for _ in range(H)]; s.d=[[None]*W for _ in range(H)]; s.shadow=[[0]*W for _ in range(H)]
    def px(s,x,y,mat,sh=0):
        if 0<=x<W and 0<=y<H: s.m[y][x]=mat; s.shadow[y][x]=sh
    def rows(s,y0,spans,mat,sh=0):
        # spans: list of (x0,x1) inclusive per row starting at y0
        for i,(a,b) in enumerate(spans):
            for x in range(a,b+1): s.px(x,y0+i,mat,sh)
    def ell(s,cx,cy,rx,ry,mat,sh=0):
        for y in range(H):
            for x in range(W):
                if ((x+.5-cx)/rx)**2+((y+.5-cy)/ry)**2<=1: s.px(x,y,mat,sh)
    def det(s,x,y,k):
        if 0<=x<W and 0<=y<H: s.d[y][x]=k
    def text(s,x,y,rows):
        for j,r in enumerate(rows):
            for i,c in enumerate(r):
                if c!='.' : s.det(x+i,y+j,c)
    def render(s,seed):
        out=[]
        for y in range(H):
            row=''
            for x in range(W):
                if s.d[y][x]: row+=s.d[y][x]; continue
                mat=s.m[y][x]
                if mat is None: row+='.'; continue
                r=RAMPS[mat]; same=lambda X,Y: 0<=X<W and 0<=Y<H and s.m[Y][X]==mat
                i=2
                if not same(x+1,y) or not same(x,y+1): i=1
                if not same(x+1,y) and not same(x,y+1): i=0
                elif not same(x-1,y) or not same(x,y-1): i=3
                if i==2:
                    n=h(x,y,seed)
                    if n<0.16: i=1
                    elif n>0.92: i=3
                i=max(0,i-s.shadow[y][x])
                # silhouette edge on the right/bottom: darkest of its own ramp
                if (s.m[y][x+1] if x+1<W else None) is None or (s.m[y+1][x] if y+1<H else None) is None:
                    i=min(i,0 if (x+1>=W or s.m[y][x+1] is None) else 1)
                row+=r[i]
            out.append(row)
        return out

FABRIC={'blue','green','purple','red','khaki','tweed','grey','denim','canvas','cap','beanie'}
SMOOTH={'skin','skin','tan','white','sock','gold','cream','shoe','oxblood'}
def render(s,seed):
    out=[]
    base=lambda m: m.split('#')[0] if m else None
    for y in range(H):
        row=''
        for x in range(W):
            if s.d[y][x]: row+=s.d[y][x]; continue
            mat=s.m[y][x]
            if mat is None: row+='.'; continue
            r=RAMPS[base(mat)]
            get=lambda X,Y: s.m[Y][X] if 0<=X<W and 0<=Y<H else None
            R,D,L,U=get(x+1,y),get(x,y+1),get(x-1,y),get(x,y-1)
            i=2
            if R!=mat or D!=mat: i=1
            if R!=mat and D!=mat: i=0
            elif L!=mat or U!=mat: i=3 if (L is None or U is None or base(L)!=base(mat) or base(U)!=base(mat)) else 1
            if R is None or D is None: i=0
            if i==2 and base(mat) in FABRIC:
                n=h(x,y,seed)
                if n<0.13: i=1
                elif n>0.94: i=3
            if i==2 and base(mat) in ('hairb','hairg') and h(x,y,seed)<0.3: i=1
            i=max(0,i-s.shadow[y][x])
            row+=r[i]
        out.append(row)
    return out

def body(f,top,arm_back,legs=True):
    t=top
    f.rows(19,[(13,27),(11,29)]+[(10,30)]*20+[(11,29)]*3,t)
    f.rows(21,[(7,10)]*15,arm_back+'#a',1)
def legs(f,mat,y0,y1):
    f.rows(y0,[(12,19)]*(y1-y0),mat+'#l'); f.rows(y0,[(21,28)]*(y1-y0),mat+'#r')
def shoes(f,mat,y0=59):
    f.rows(y0,[(11,19),(11,20),(11,21),(11,21),(11,21),(11,21)][:65-y0],mat+'#l'); f.rows(y0,[(21,29),(21,30),(21,31),(21,31),(21,31),(21,31)][:65-y0],mat+'#r')
def head(f,skin):
    f.rows(17,[(17,23)]*3,skin); f.ell(20,10.5,8,8.5,skin)

def tourist(shirt='blue'):
    f=Fig(); body(f,shirt,shirt)
    f.rows(36,[(7,10)]*4,'skin',1)
    f.rows(27,[(31,31),(31,32)]+[(31,33)]*9+[(31,32),(30,31)],shirt)  # belly
    f.rows(43,[(11,29)]*3,'khaki'); legs(f,'khaki',46,50)
    legs(f,'skin',50,57); f.rows(57,[(12,19)]*2,'sock#l'); f.rows(57,[(21,28)]*2,'sock#r')
    f.rows(59,[(11,20)]*4,'shoe#l'); f.rows(59,[(21,31)]*4,'shoe#r')
    f.text(11,63,['eeeeeeeeee.eeeeeeeeeee']); f.text(11,64,['oooooooooo.ooooooooooo'][:0] or ['dddddddddd.ddddddddddd'])
    f.text(12,59,['ssssssss']); f.text(22,59,['ssssssss'])
    # front arm down to the camera
    f.rows(21,[(25,29)]*9,shirt+'#a'); f.rows(30,[(26,30)]*3,'skin')
    f.rows(31,[(20,29)]*5,'grey'); f.ell(23.5,33.5,2.2,2.2,'grey')
    f.text(22,32,['5.','o4']); f.det(28,32,'E'); f.text(10,22,['1','1','1','1','1','1','1','1','1'])
    head(f,'skin')
    f.ell(19.5,5.5,8.5,4.8,'cap'); f.rows(8,[(12,33),(19,34)],'cap'); f.det(20,3,'k')
    f.text(19,11,['oo3oooo3','ooooooo.'])
    f.text(14,11,['ww','wdw','ww'])
    f.text(22,15,['RRRw']); f.text(19,16,['d.d.d.d.d']); f.text(20,17,['d.d.d.d'])
    f.text(25,13,['kkk']); f.text(16,13,['kk']); f.text(27,12,['k'])
    for (x,y) in [(13,23),(21,25),(16,32),(25,38),(12,28),(28,22),(18,39),(30,29),(14,40)]:
        f.det(x,y,'y' if (x+y)%2 else 'k')
    return f

def collector(jacket='tweed'):
    f=Fig(); body(f,jacket,jacket)
    f.rows(36,[(7,10)]*4,'skin',1)
    f.rows(19,[(18,21),(18,22),(18,22)]+[(19,22)]*6+[(19,21)]*4,'cream')
    f.text(18,20,['ERE','.R.'])
    for y in (30,34,38): f.det(20,y,'e')
    f.text(12,31,['eeee']); f.text(12,32,['dddd'])
    f.rows(43,[(11,29)]*2,'grey'); legs(f,'grey',45,59)
    f.text(15,46,['1','1','1','1','1','1','1','1','1','1']); f.text(24,46,['1','1','1','1','1','1','1','1','1','1'])
    shoes(f,'oxblood')
    f.text(11,64,['eeeeeeeee.eeeeeeeeeee'])
    # front arm raised, loupe in front of the face
    f.rows(21,[(25,29)]*4,jacket+'#a'); f.rows(25,[(26,30),(27,31),(28,32)],jacket+'#a')
    f.rows(20,[(30,32)]*5,jacket+'#a'); f.rows(17,[(30,33)]*3,'skin')
    f.ell(34,12.5,3.4,3.4,'gold'); f.ell(34,12.5,2.1,2.1,'white'); f.det(33,11,'W'); f.rows(16,[(33,33)],'gold')
    head(f,'skin')
    f.rows(4,[(12,15)]*11,'hairg'); f.rows(6,[(11,13)]*8,'hairg'); f.rows(15,[(13,16)],'hairg')
    f.text(20,7,['555.555']); f.text(20,8,['25522552'][:7]); f.text(20,9,['2o522o5'][:7]); f.text(21,10,['22.22'])
    f.text(27,10,['uw','uw'][:1]); f.text(27,11,['ww'])
    f.text(21,13,['55555']); f.text(20,14,['4555554']); f.text(22,15,['RR'])
    f.text(15,10,['w','dw','w'])
    return f

def bargain(cardigan='purple', hat='beanie'):
    f=Fig()
    f.rows(27,[(2,9)]*12,'canvas'); f.rows(21,[(5,5),(5,5),(6,6),(6,6),(7,7),(8,8)],'canvas#s')
    f.text(3,26,['.FG.tt']); f.text(4,25,['G'])
    body(f,cardigan,cardigan); f.rows(36,[(7,10)]*4,'tan',1)
    f.rows(19,[(18,21)]*8+[(19,20)]*5,'cream')
    for y in (30,34,38): f.det(20,y,'Y')
    f.rows(43,[(11,29)]*3,'denim'); legs(f,'denim',46,58)
    f.text(15,48,['1','1','1','1','1','1','1','1','1','1']); f.text(24,48,['1','1','1','1','1','1','1','1','1','1'])
    f.rows(58,[(12,19)],'sock#l'); f.rows(58,[(21,28)],'sock#r')
    shoes(f,'white'); f.text(13,61,['RRR']); f.text(23,61,['RRR'])
    f.text(11,64,['333333333.33333333333'])
    f.rows(21,[(25,29)]*5,cardigan+'#a'); f.rows(26,[(26,31),(27,32),(28,33)],cardigan+'#a')
    f.rows(27,[(34,35)]*2,'tan'); f.rows(23,[(34,39)]*4,'cream'); f.text(35,24,['RRR','4.4'])
    head(f,'tan')
    f.rows(9,[(12,15)]*8,'hairb'); f.rows(17,[(14,16)],'hairb')
    f.ell(20,5.5,8.5,5,hat); f.rows(7,[(11,29)]*2,hat+'#b')
    f.ell(20,1.2,2,1.6,'cream')
    f.text(21,11,['ooo.oo']); f.text(21,10,['d...d']); f.text(28,12,['d']); f.text(23,15,['RR'])
    f.text(15,11,['d','ed','d'])
    return f


# Each type's variants: the drawn colours first.
VARIANTS = {
    'tourist': [(tourist, dict(shirt=s)) for s in ('blue', 'green', 'purple')],
    'collector': [(collector, dict(jacket=j)) for j in ('tweed', 'grey', 'green')],
    'bargainHunter': [
        (bargain, dict(cardigan='purple', hat='beanie')),
        (bargain, dict(cardigan='red', hat='gold')),
        (bargain, dict(cardigan='green', hat='cap')),
    ],
}

lines = [
    '// Generated by scripts/build-customers.py: edit that script, not this file.',
    "import type { PixelMap } from './palette';",
    '',
    '/** Customer pixel maps by type: one 40x65 standing pose per colour variant. */',
    'export const CUSTOMER_MAPS: Readonly<Record<string, PixelMap[]>> = {',
]
for seed, (kind, variants) in enumerate(VARIANTS.items(), 1):
    lines.append(f'  {kind}: [')
    for fn, kw in variants:
        lines.append('    [')
        lines += [f"      '{row}'," for row in render(fn(**kw), seed)]
        lines.append('    ],')
    lines.append('  ],')
lines.append('};')
out = os.path.join(os.path.dirname(__file__), '..', 'src', 'art', 'customerMaps.ts')
with open(out, 'w') as f:
    f.write('\n'.join(lines) + '\n')
print('wrote', os.path.normpath(out))
