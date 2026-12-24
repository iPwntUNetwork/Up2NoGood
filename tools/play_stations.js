/* The real player, real step(), key held down: street -> deepest platform -> street at each underground station */
(()=>{const m=melbourne,P=m.player,K=m.keys,out=[],W=m.underData.walk;m.manual=true;const hold=v=>{K.u=v?1:0};
const goto=(x,z,y)=>{let st=0,lx=P.x,lz=P.z;for(let k=0;k<1500;k++){const dx=x-P.x,dz=z-P.z,d=Math.hypot(dx,dz);if(d<.7)return 0;P.yaw=Math.atan2(dx,-dz);const s=d<2.5?.02:.05;m.step(s);if(Math.hypot(P.x-lx,P.z-lz)<.01){if(++st>30)return d}else st=0;lx=P.x;lz=P.z}return 99};
m.underData.st.forEach((s,wi)=>{const N=W[wi].n,E=W[wi].e,adj=N.map(()=>[]);for(const [a,b] of E){adj[a].push(b);adj[b].push(a)}
for(const e of s.ent){const r=s.ra.find(r=>r[9]&&Math.hypot(r[0]-e[0],r[1]-e[1])<.1),foot=[r[3]+e[3]*.8,r[4]+e[4]*.8,r[5]],near=N.map((q,i)=>[i,Math.hypot(q[0]-foot[0],q[1]-foot[1])+(Math.abs(q[2]-foot[2])>.4?1e3:0)]).sort((a,b)=>a[1]-b[1])[0][0];
const pv={[near]:-1},Q=[near];for(let i=0;i<Q.length;i++)for(const b of adj[Q[i]])if(!(b in pv)){pv[b]=Q[i];Q.push(b)}
const deep=Q.reduce((a,b)=>N[b][2]<N[a][2]-.05?b:a,near),path=[];for(let c=deep;c!==-1;c=pv[c])path.unshift(N[c]);path.unshift([e[0],e[1],null],foot);
const st=[e[0]-e[3]*2.5,e[1]-e[4]*2.5,null];P.x=st[0];P.z=st[1];P.u=0;P.y=m.physics.ground(P.x,P.z,99);P.vx=P.vz=0;const y0=P.y;hold(1);let bad='',lo=99,uu=0;
for(const q of [...path,...path.slice().reverse(),st])if(!bad){const w=goto(q[0],q[1]);lo=Math.min(lo,P.y);if(P.u)uu=1;if(w||(q[2]!==null&&Math.abs(P.y-q[2])>.7))bad=`FAIL ${w.toFixed(1)} m short of ${q} at ${[P.x,P.y,P.z].map(v=>v.toFixed(1))}`}
hold(0);out.push(`${s.n} ${e[0]},${e[1]}: `+(bad||(Math.abs(P.y-y0)<.5&&!P.u&&uu?`down to ${lo.toFixed(1)} and back to the street ok`:`FAIL ended y ${P.y} u ${P.u}`)))}});return out.join('\n')})()
