// Dependency-free GIF89a writer. A local median-cut palette per frame preserves photographs.
class GifWriter {
  constructor(w,h){this.w=w;this.h=h;this.parts=[];this.buf=[];this.ascii("GIF89a");this.word(w);this.word(h);this.byte(0x70,0,0);this.byte(0x21,0xff,11);this.ascii("NETSCAPE2.0");this.byte(3,1,0,0,0);}
  byte(...a){this.buf.push(...a)}
  word(n){this.byte(n&255,n>>8&255)}
  ascii(s){this.byte(...Array.from(s,c=>c.charCodeAt(0)))}
  flush(){if(this.buf.length){this.parts.push(Uint8Array.from(this.buf));this.buf=[]}}
  frame(rgba,delay,maxColors=128){
    const {palette,indices}=quantize(rgba,maxColors);
    const bits=Math.max(2,Math.ceil(Math.log2(palette.length/3))),size=1<<bits;
    this.byte(0x21,0xf9,4,4);this.word(Math.max(2,Math.round(delay/10)));this.byte(0,0);
    this.byte(0x2c);this.word(0);this.word(0);this.word(this.w);this.word(this.h);this.byte(0x80|(bits-1));
    for(let i=0;i<size*3;i++)this.byte(palette[i]||0);
    this.byte(bits);let data=lzw(indices,bits);
    for(let i=0;i<data.length;i+=255){const b=data.subarray(i,i+255);this.byte(b.length);this.flush();this.parts.push(b);}
    this.byte(0);this.flush();
  }
  finish(){this.byte(0x3b);this.flush();return new Blob(this.parts,{type:'image/gif'})}
}
function quantize(data,maxColors){
  const counts=new Uint32Array(32768),rs=new Uint32Array(32768),gs=new Uint32Array(32768),bs=new Uint32Array(32768);
  for(let i=0;i<data.length;i+=4){let r=data[i],g=data[i+1],b=data[i+2],k=(r>>3)<<10|(g>>3)<<5|b>>3;counts[k]++;rs[k]+=r;gs[k]+=g;bs[k]+=b}
  let pts=[];for(let k=0;k<32768;k++)if(counts[k])pts.push({k,n:counts[k],r:rs[k]/counts[k],g:gs[k]/counts[k],b:bs[k]/counts[k]});
  function box(p){let lo=[255,255,255],hi=[0,0,0],n=0;for(let a of p){n+=a.n;let v=[a.r,a.g,a.b];for(let c=0;c<3;c++){lo[c]=Math.min(lo[c],v[c]);hi[c]=Math.max(hi[c],v[c])}}let ranges=hi.map((v,i)=>v-lo[i]),axis=ranges.indexOf(Math.max(...ranges));return {p,n,axis,score:p.length>1?ranges[axis]*Math.sqrt(n):0}}
  let boxes=[box(pts)];
  while(boxes.length<maxColors){let j=0;for(let i=1;i<boxes.length;i++)if(boxes[i].score>boxes[j].score)j=i;let b=boxes[j];if(!b.score)break;let ch=['r','g','b'][b.axis];b.p.sort((a,c)=>a[ch]-c[ch]);let sum=0,cut=1;for(;cut<b.p.length;cut++){sum+=b.p[cut-1].n;if(sum>=b.n/2)break}cut=Math.min(cut,b.p.length-1);boxes.splice(j,1,box(b.p.slice(0,cut)),box(b.p.slice(cut)))}
  const palette=[],map=new Uint8Array(32768);for(let b of boxes){let r=0,g=0,bl=0;for(let p of b.p){r+=p.r*p.n;g+=p.g*p.n;bl+=p.b*p.n}palette.push(Math.round(r/b.n),Math.round(g/b.n),Math.round(bl/b.n))}
  // Nearest palette colour for each occupied 5-bit bin.
  for(let p of pts){let best=Infinity,idx=0;for(let j=0;j<palette.length;j+=3){let dr=p.r-palette[j],dg=p.g-palette[j+1],db=p.b-palette[j+2],d=dr*dr+dg*dg+db*db;if(d<best){best=d;idx=j/3}}map[p.k]=idx}
  let indices=new Uint8Array(data.length/4);for(let i=0,j=0;i<data.length;i+=4,j++)indices[j]=map[(data[i]>>3)<<10|(data[i+1]>>3)<<5|data[i+2]>>3];
  return {palette,indices}
}
function lzw(pixels,min){
  const clear=1<<min,end=clear+1;let next=end+1,bits=min+1,acc=0,n=0,out=[],dict=new Map();
  function emit(code){acc|=code<<n;n+=bits;while(n>=8){out.push(acc&255);acc>>>=8;n-=8}if(next===(1<<bits)&&bits<12)bits++}
  emit(clear);let prefix=pixels[0];
  for(let i=1;i<pixels.length;i++){let k=pixels[i],key=prefix*256+k,c=dict.get(key);if(c!==undefined){prefix=c;continue}emit(prefix);
    if(next<4096){dict.set(key,next++)}else{emit(clear);dict.clear();next=end+1;bits=min+1}prefix=k
  }
  emit(prefix);emit(end);if(n)out.push(acc&255);return Uint8Array.from(out)
}
