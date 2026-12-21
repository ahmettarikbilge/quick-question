// Unmodified @echogarden/flite-wasi 0.1.1 (vendor/LICENSE-flite.txt).
// Minimal WASI host. Only the virtual output file is writable. No host filesystem.
function pronounce(module,text){
  const args=['flite','-voice','slt','-t',text,'-o','voice.wav'].map(s=>new TextEncoder().encode(s+'\0'));
  let instance,position=0,size=0;
  const view=()=>new DataView(instance.exports.memory.buffer);
  const bytes=()=>new Uint8Array(instance.exports.memory.buffer);
  const set=(i,n)=>view().setUint32(i,n,true);
  const wav=new Uint8Array(2*1024*1024);
  const wasi={
    args_sizes_get(count,n){set(count,args.length);set(n,args.reduce((a,b)=>a+b.length,0));return 0;},
    args_get(argv,p){for(const a of args){set(argv,p);argv+=4;bytes().set(a,p);p+=a.length;}return 0;},
    clock_time_get(id,precision,p){view().setBigUint64(p,BigInt(Date.now())*1000000n,true);return 0;},
    fd_prestat_get(fd,p){if(fd!==3)return 8;set(p,0);set(p+4,1);return 0;},
    fd_prestat_dir_name(fd,p){bytes()[p]=46;return 0;},
    path_open(fd,flags,p,n,mode,base,inherit,fdflags,out){
      if(fd!==3||new TextDecoder().decode(bytes().subarray(p,p+n))!=='voice.wav')return 44;
      set(out,4);return 0;
    },
    fd_fdstat_get(fd,p){
      bytes().fill(0,p,p+24);bytes()[p]=fd===4?4:fd===3?3:2;
      view().setBigUint64(p+8,0x1fffffffn,true);
      return 0;
    },
    fd_write(fd,iov,n,out){
      let total=0;
      for(let i=0;i<n;i++,iov+=8){
        const p=view().getUint32(iov,true),len=view().getUint32(iov+4,true);
        if(fd===4){
          wav.set(bytes().subarray(p,p+len),position);position+=len;size=Math.max(position,size);
        }
        total+=len;
      }
      set(out,total);return 0;
    },
    fd_seek(fd,off,whence,out){
      if(fd!==4)return 70;
      position=(whence===2?size:whence===1?position:0)+Number(off);
      view().setBigUint64(out,BigInt(position),true);return 0;
    },
    fd_read:()=>8,fd_close:()=>0,fd_fdstat_set_flags:()=>0,
    proc_exit(code){if(code)throw Error('voice');}
  };
  instance=new WebAssembly.Instance(module,{wasi_snapshot_preview1:wasi});
  instance.exports._start();
  if(size<45||new TextDecoder().decode(wav.slice(0,4))!=='RIFF')throw Error('empty voice');
  return wav.slice(0,size);
}
let engine;
self.onmessage=async({data:{word:data,id}})=>{
  try{
    if(typeof data!=='string'||!data.length||data.length>100)throw Error();
    engine??=fetch('./vendor/flite.wasm').then(r=>r.arrayBuffer()).then(b=>WebAssembly.compile(b));
    const wav=pronounce(await engine,data);
    self.postMessage({id,wav},[wav.buffer]);
  }catch{engine=null;self.postMessage({id});}
};
