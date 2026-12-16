// Trusted parent-side promotion (run only after the sandbox container has exited).
// Usage: node promote.cjs <agent-id> <relpath> [<relpath>...]  ; per-file 256KiB, cumulative 1MiB
const fs=require('fs'),path=require('path');
const [aid,...rels]=process.argv.slice(2);
if(!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(aid))throw new Error('bad id');
const root=(process.env.SA_RUN||(()=>{throw new Error('set SA_RUN')})())+'/agents/'+aid;
const S=path.join(root,'scratch'),A=path.join(root,'artifacts');const PER=262144,CUM=1048576;let tot=0;
for(const rel of rels){
  if(!rel||rel.includes('\\')||rel.includes(':')||path.isAbsolute(rel)||rel.split(/[\/]/).some(c=>c===''||c==='.'||c==='..'))throw new Error('bad path '+rel);
  let cur=S;const parts=rel.split(/[\/]/);
  for(const c of parts.slice(0,-1)){cur=path.join(cur,c);const st=fs.lstatSync(cur);if(!st.isDirectory()||st.isSymbolicLink())throw new Error('non-dir component '+c);}
  const src=path.join(S,rel);const l=fs.lstatSync(src);
  if(!l.isFile()||l.isSymbolicLink()||l.nlink!==1||l.size>PER||tot+l.size>CUM)throw new Error('reject '+rel);
  const fd=fs.openSync(src,fs.constants.O_RDONLY);const f1=fs.fstatSync(fd);
  if(!f1.isFile()||f1.nlink!==1||f1.ino!==l.ino||f1.size!==l.size)throw new Error('changed '+rel);
  const buf=Buffer.alloc(f1.size);let off=0;while(off<f1.size){const n=fs.readSync(fd,buf,off,f1.size-off,off);if(n<=0)break;off+=n;}
  const f2=fs.fstatSync(fd);fs.closeSync(fd);if(off!==f1.size||f2.size!==f1.size||f2.ino!==f1.ino)throw new Error('size changed '+rel);
  let d=A;for(const c of parts.slice(0,-1)){d=path.join(d,c);try{fs.mkdirSync(d)}catch(e){if(e.code!=='EEXIST')throw e}const st=fs.lstatSync(d);if(!st.isDirectory()||st.isSymbolicLink())throw new Error('bad dest dir');}
  const dfd=fs.openSync(path.join(A,rel),'wx');fs.writeSync(dfd,buf);const ds=fs.fstatSync(dfd);fs.closeSync(dfd);
  if(!ds.isFile()||ds.nlink!==1||ds.size!==f1.size)throw new Error('dest verify failed');
  tot+=f1.size;console.log('promoted agents/'+aid+'/artifacts/'+parts.join('/')+' ('+f1.size+' B)');
}
