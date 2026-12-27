"""Bodies and clothes from the MakeHuman base mesh (CC0), as packed by the ara3d-data npm package, stood on the game's skeleton.

PEOPLE_SRC is that package's `assets` folder. `body()` gives a naked shape, `proxy()` a garment, wig or shoe fitted to it, and
`Fit` takes either into the game's rest pose: arms down, legs straight, joints where Humanoid.ts keeps them."""
import gzip, hashlib, json, os, struct, tempfile
import numpy as np
from PIL import Image

P = os.path.join(os.environ['PEOPLE_SRC'], '')

def pack(f):
    b = gzip.open(P + f).read(); n = struct.unpack('<I', b[4:8])[0]; h = json.loads(b[8:8 + n]); o = (8 + n + 3) // 4 * 4
    T = {'Uint32Array': '<u4', 'Float32Array': '<f4', 'Uint16Array': '<u2', 'Int16Array': '<i2', 'Uint8Array': 'u1', 'Int8Array': 'i1', 'Int32Array': '<i4'}
    return h['meta'], {a['name']: np.frombuffer(b, T[a['type']], a['length'], o + a['offset']) for a in h['arrays']}

BM,B=pack('base.pack'); TM,T=pack('targets.pack')
BP=B['positions'].reshape(-1,3).astype(np.float64)
def target(n):
    s,c,k=TM['targets'][n]; i=np.cumsum(T['idx'][s:s+c].astype(np.int64))
    d=np.stack([(T[a+'lo'][s:s+c].astype(np.uint16)|(T[a+'hi'][s:s+c].astype(np.uint16)<<8)).astype(np.int16) for a in'xyz'],-1); d=(np.cumsum(d.astype(np.int64),0)+32768)%65536-32768; d=d*k
    return i,d
def tri3(x,names):  # x 0..1 -> weights for min, average, max
    return {names[0]:max(0,1-2*x),names[1]:1-abs(2*x-1),names[2]:max(0,2*x-1)}
_body_cache = os.path.join(tempfile.gettempdir(), 'people-bodies')
def body(*a, **k):
    """build_body, remembered on disk: the morphs are slow to add up."""
    f = os.path.join(_body_cache, hashlib.md5(repr((a, sorted(k.items()))).encode()).hexdigest() + '.npy')
    if os.path.exists(f): return np.load(f)
    v = build_body(*a, **k); os.makedirs(_body_cache, exist_ok=True); np.save(f, v); return v
def build_body(male=1.,age=.5,muscle=.5,weight=.5,height=.5,race=None,prop=.5,extra=()):
    v=BP.copy()
    # age .5 = 25 (young) ; 1 = 90 (old) ; <.5 toward child
    ages={'young':1-max(0,(age-.5)*2),'old':max(0,(age-.5)*2)}
    race=race or {'caucasian':1.}
    G={'male':male,'female':1-male}; M=tri3(muscle,('minmuscle','averagemuscle','maxmuscle')); W=tri3(weight,('minweight','averageweight','maxweight')); H=tri3(height,('minheight','average','maxheight'))
    def add(n,w):
        if w<1e-3 or n not in TM['targets']: return
        i,d=target(n); np.add.at(v,i,d*w)
    for g,gw in G.items():
        for a,aw in ages.items():
            for r,rw in race.items(): add(f'macrodetails/{r}-{g}-{a}',gw*aw*rw)
            for m,mw in M.items():
                for w,ww in W.items():
                    k=gw*aw*mw*ww
                    add(f'macrodetails/universal-{g}-{a}-{m}-{w}',k)
                    for h,hw in H.items(): add(f'macrodetails/height/{g}-{a}-{m}-{w}-{h}',k*hw)
                    add(f'macrodetails/proportions/{g}-{a}-{m}-{w}-idealproportions',k*max(0,prop*2-1))
    for n,w in extra: add(n,w)
    return v
class Mesh: pass
def tris_of(sizes,fv,fu):
    o=0; F=[];U=[]
    for s in sizes.tolist():
        for k in range(1,s-1): F.append((fv[o],fv[o+k],fv[o+k+1])); U.append((fu[o],fu[o+k],fu[o+k+1]))
        o+=s
    return np.array(F),np.array(U)
_c={}
def proxy(name,v):
    if name not in _c: _c[name]=pack(f'proxies/{name}.pack')
    m,a=_c[name]; r=a['refs'].reshape(-1,3); w=a['weights'].reshape(-1,3); o=a['offsets'].reshape(-1,3).astype(float)
    sc=np.ones(3)
    for k,(p,q,d) in enumerate(m['scale']): sc[k]=abs(v[p][k]-v[q][k])/d
    x=Mesh(); x.v=(v[r]*w[...,None]).sum(1)+o*sc; x.meta=m; x.refs=r; x.w=w
    x.F,x.U=tris_of(a['faceSizes'],a['faceVerts'],a['faceUVs']); x.uv=a['uvs'].reshape(-1,2); x.dele=a['deleteVerts']; x.name=name
    return x
def base_mesh(v,hide=None):
    x=Mesh(); x.v=v; f=B['faceVerts'].reshape(-1,4); u=B['faceUVs'].reshape(-1,4)
    ok=f.max(1)<13380  # the body proper; helpers and joints after
    if hide is not None and len(hide): h=np.zeros(len(v),bool); h[hide]=1; ok&=~h[f].all(1)
    f=f[ok];u=u[ok]
    x.F=np.concatenate([f[:,[0,1,2]],f[:,[0,2,3]]]);x.U=np.concatenate([u[:,[0,1,2]],u[:,[0,2,3]]]);x.uv=B['uvs'].reshape(-1,2);x.name='body'
    return x
def normals(v,F):
    n=np.zeros_like(v); c=np.cross(v[F[:,1]]-v[F[:,0]],v[F[:,2]]-v[F[:,0]])
    for k in range(3): np.add.at(n,F[:,k],c)
    return n/(np.linalg.norm(n,axis=1,keepdims=True)+1e-12)
_t={}
def tex(f):
    if f not in _t: _t[f]=np.array(Image.open(P+'textures/'+f).convert('RGBA'))
    return _t[f]
# the game's skeleton for a 1.75 m figure, x forward, y up, +z one side
D=dict(shin=.42,thigh=.42,pelvisY=.95,abdomen=.2,chest=.3,neck=.08,headR=.112,upperArm=.27,forearm=.26,shoulderW=.17,hipW=.095)
PELVIS,CHEST,HEAD,SH_L,EL_L,SH_R,EL_R,HIP_L,KN_L,HIP_R,KN_R=range(11)
chestY=D['pelvisY']+D['abdomen']; shY=chestY+D['chest']-.065; shZ=D['shoulderW']+.012; hipY=D['pelvisY']-.04
J0=np.array([(0,D['pelvisY'],0),(0,chestY,0),(0,chestY+D['chest']+D['neck']+D['headR']*.95,0),(0,shY,shZ),(0,shY-D['upperArm'],shZ),(0,shY,-shZ),(0,shY-D['upperArm'],-shZ),(0,hipY,D['hipW']),(0,hipY-D['thigh'],D['hipW']),(0,hipY,-D['hipW']),(0,hipY-D['thigh'],-D['hipW'])])
names=[b['name'] for b in BM['bones']]; par=[b['parent'] for b in BM['bones']]; bi={n:i for i,n in enumerate(names)}
def group(n):
    s=n[-2:] if n[-2:] in('.L','.R') else ''; b=n[:-2] if s else n; L=s=='.R'   # our left is +z, which is the model's right
    if b in('root','pelvis','spine05','spine04'): return PELVIS
    if b in('spine03','spine02','spine01','clavicle','shoulder01','breast','neck01'): return CHEST
    if b.startswith('upperarm'): return SH_L if L else SH_R
    if b.startswith(('lowerarm','wrist','metacarpal','finger')): return EL_L if L else EL_R
    if b.startswith('upperleg'): return HIP_L if L else HIP_R
    if b.startswith(('lowerleg','foot','toe')): return KN_L if L else KN_R
    return HEAD
GR=np.array([group(n) for n in names])
_w=np.zeros((19158,len(names)),np.float32)
o=B['wOff'].astype(np.int64)
r=np.repeat(np.arange(19158),np.diff(o)); np.add.at(_w,(r,B['wBone'].astype(int)),B['wVal']); _w/=_w.sum(1,keepdims=True)+1e-9
WB=_w
def rotto(a,b):
    a=a/np.linalg.norm(a);b=b/np.linalg.norm(b);v=np.cross(a,b);c=a@b;K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]);return np.eye(3)+K+K@K/(1+c+1e-9)
def axrot(ax,t):
    ax=ax/np.linalg.norm(ax);K=np.array([[0,-ax[2],ax[1]],[ax[2],0,-ax[0]],[-ax[1],ax[0],0]]);return np.eye(3)+np.sin(t)*K+(1-np.cos(t))*K@K
class Fit:
    """Takes a MakeHuman shape to the game's rest pose: arms down, legs straight, joints where they belong."""
    def __init__(s,v,girth=1.,curl=.46,hang=0.):
        lo,hi=v[:13380,1].min(),v[:13380,1].max(); s.k=1.75/(hi-lo); s.lo=lo
        q=s.norm(v); jt=lambda n:q[BM['joints'][n]].mean(0)
        M=np.zeros((len(names),4,4)); 
        def T(R,p,to): m=np.eye(4); m[:3,:3]=R; m[:3,3]=to-R@p; return m
        heads={n:jt(b['head']) for n,b in zip(names,BM['bones'])}; tails={n:jt(b['tail']) for n,b in zip(names,BM['bones'])}
        G=np.diag([girth,1,girth]); down=np.array([0,-1.,0])
        base={PELVIS:T(G,np.array([-.004*0,.94 if 0 else heads['pelvis.L'][1],0]),J0[PELVIS]),HEAD:None}
        pel=T(G,np.array([heads['upperleg01.L'][0]*.0,heads['upperleg01.L'][1],0]),J0[HIP_L]*[1,1,0]); 
        che=T(G,np.zeros(3),np.array([0,1.401-(1.401+heads['upperarm01.L'][1])/2,0]))
        def drop(sd):  # the shoulder girdle: turned down about the collar bone so the joint lands on the game's
            a=(che@np.r_[heads['clavicle'+sd],1])[:3]; b_=(che@np.r_[heads['upperarm01'+sd],1])[:3]; to=J0[SH_L if sd=='.R' else SH_R]; R=rotto(b_-a,to-a); return T(R,a,a)@che
        gird={sd:drop(sd) for sd in('.L','.R')}
        # the head goes over so its middle is on the joint
        hd=(WB[:13380][:,GR==HEAD].sum(1)>.95); mid=(q[:13380][hd][:,1].max()+jt('jaw____tail')[1])/2 if 'jaw____tail' in BM['joints'] else heads['head'][1]
        chin=jt('jaw____tail')[1] if 'jaw____tail' in BM['joints'] else mid-.11
        s.chin=chin
        hx=q[:13380][hd]; hx=hx[hx[:,1]>heads['eye.L'][1]-.02]; fx=(hx[:,0].max()+hx[:,0].min())/2
        head=T(np.eye(3),np.array([fx,1.75-.114,0]),J0[HEAD])
        for i,n in enumerate(names):
            g=GR[i]; sd=n[-2:]
            if g==PELVIS: m=pel
            elif g==CHEST: m=gird[sd] if n[:-2] in('clavicle','shoulder01') else che
            elif g==HEAD: m=head
            elif g in(SH_L,SH_R,EL_L,EL_R):
                a,b_,c=heads['upperarm01'+sd],heads['lowerarm01'+sd],heads['wrist'+sd]
                R1=rotto(b_-a,down); L1=np.linalg.norm(b_-a); m1=T(np.diag([girth,D['upperArm']/L1,girth])@R1,a,J0[SH_L if g in(SH_L,EL_L) else SH_R])
                if g in(SH_L,SH_R): m=m1
                else:
                    R2=rotto(R1@(c-b_),down)@R1
                    # palms to the thighs: turn the forearm till the knuckles' line runs fore and aft
                    kn=R2@(heads['finger2-1'+sd]-heads['finger5-1'+sd]); tw=np.arctan2(kn[2],kn[0]); full=axrot(np.array([0,1.,0]),tw*.92)
                    part={'lowerarm01':.3,'lowerarm02':.7}.get(n[:-2],1.); R2=axrot(np.array([0,1.,0]),tw*.92*part)@R2
                    L2=np.linalg.norm(c-b_); j=J0[EL_L if g==EL_L else EL_R]; S=np.diag([1,D['forearm']/L2,1])
                    if n.startswith('lowerarm'): m=T(np.diag([(1+girth)/2,D['forearm']/L2,(1+girth)/2])@R2,b_,j)
                    else:
                        wr=j+down*D['forearm']; Rf=R2; m=T(Rf,c,wr)
                        if n.startswith('finger') and n[6]!='1':
                            f=n[6]; seg=int(n[8]); ax=Rf@(heads['finger2-1'+sd]-heads['finger5-1'+sd]); sgn=1 if sd=='.L' else -1
                            chain=np.eye(4)
                            for t in range(1,seg+1):
                                pt=(m@np.r_[heads[f'finger{f}-{t}{sd}'],1])[:3]; pt=(chain@np.r_[pt,1])[:3]
                                if t==1:  # fingers together
                                    un=lambda z:z/np.linalg.norm(z); way=lambda f_:un(Rf@(heads[f'finger{f_}-2{sd}']-heads[f'finger{f_}-1{sd}'])); Q=np.eye(4); Q[:3,:3]=rotto(way(f),un(way(f)*.2+way('3')*.8)); Q[:3,3]=pt-Q[:3,:3]@pt; chain=Q@chain
                                A=axrot(ax,s.curlsign(sd)*curl*(.7 if t==1 else 1)*(1+.12*(int(f)-2))); C=np.eye(4); C[:3,:3]=A; C[:3,3]=pt-A@pt; chain=C@chain
                            m=chain@m
                        elif n.startswith('finger1'):  # the thumb, laid along the hand
                            un=lambda z:z/np.linalg.norm(z); d1=un(Rf@(heads['finger1-3'+sd]-heads['finger1-1'+sd])); d3=un(Rf@(heads['finger3-1'+sd]-c)); pt=(m@np.r_[heads['finger1-1'+sd],1])[:3]; Q=np.eye(4); Q[:3,:3]=rotto(d1,un(d1*.45+d3*.55)); Q[:3,3]=pt-Q[:3,:3]@pt; m=Q@m
            else:
                a,b_,c=heads['upperleg01'+sd],heads['lowerleg01'+sd],heads['foot'+sd]; h,k_=(HIP_L,KN_L) if sd=='.R' else (HIP_R,KN_R)
                R1=rotto(b_-a,down); L1=np.linalg.norm(b_-a)
                if g in(HIP_L,HIP_R): m=T(np.diag([girth,D['thigh']/L1,girth])@R1,a,J0[h])
                elif n.startswith('lowerleg'):
                    R2=rotto(c-b_,down); m=T(np.diag([(1+girth)/2,D['shin']/np.linalg.norm(c-b_),(1+girth)/2])@R2,b_,J0[k_])
                else: m=T(axrot(np.array([0,1.,0]),(1 if sd=='.L' else -1)*.05),c,J0[k_]+down*D['shin'])
                # feet flat on the floor
                    
            M[i]=m
        s.M=M; s.q=q; s.sole=None
        p=s.pose(q[:13380],WB[:13380]); s.dy=-p[:,1].min(); 
        foot=np.array([n.startswith(('foot','toe')) for n in names]); s.M[foot,1,3]+=s.dy*0
    def curlsign(s,sd): return 1 if sd=='.L' else -1
    def norm(s,v):  # model space (x left, y up, z front, decimetres) to metres, x forward
        return np.stack([v[:,2]*s.k,(v[:,1]-s.lo)*s.k,-v[:,0]*s.k],-1)
    def pose(s,q,w): return np.einsum('ij,jkl,il->ik',w,s.M[:,:3,:],np.c_[q,np.ones(len(q))])
    def mesh(s,x):   # any mesh made of base vertices
        w=WB if x.name=='body' else np.clip((WB[x.refs]*x.w[...,None]).sum(1),0,None); w=w/(w.sum(1,keepdims=True)+1e-9)
        g=np.zeros((len(x.v),11)); 
        for b in range(11): g[:,b]=w[:,GR==b].sum(1)
        ni=[bi[n] for n in('neck02','neck03','neck01')]
        # the neck gives way gradually to the head
        n2,n3,n1=w[:,ni[0]],w[:,ni[1]],w[:,ni[2]]; g[:,HEAD]+=n1*.15-n2*.4; g[:,CHEST]+=n2*.4-n1*.15; g=np.clip(g,0,None)
        x.pv=s.pose(s.norm(x.v),w); x.g=g/g.sum(1,keepdims=True); return x
