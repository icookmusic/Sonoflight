'use strict'
const albumAccess=(()=>{
 let upcoming=null,staged=null
 // The listening edition is self-contained on Pages. Its shared link
 // applies only to the phone mixes, never to the original site.
 function edition(){
  const part=new URLSearchParams(location.hash.slice(1))
  const code=part.get('p')
  if(!code&&!location.search?.includes('m=1'))return null
  if(!/^[a-zA-Z0-9_-]{24}$/.test(code||''))throw Error('link')
  return code
 }
 async function readMobile(id,signal){
  if(!/^audio-(?:0[1-9]|1[012])$/.test(id))throw Error('media')
  const path='mobile/'+id.slice(6)+'.bin'
  for(let i=0;i<2;i++){
   const ctl=new AbortController()
   const stop=()=>ctl.abort()
   if(signal?.aborted)throw new DOMException('Canceled','AbortError')
   signal?.addEventListener('abort',stop,{once:true})
   const timer=setTimeout(stop,i===0?22000:42000)
   try{
    const r=await fetch(path,{signal:ctl.signal,credentials:'omit',cache:i?'reload':'default'})
    if(!r.ok)throw Error('media')
    const data=new Uint8Array(await r.arrayBuffer())
    if(data.length<100000||data.length>5000000)throw Error('media')
    return data
   }catch(err){
    if(signal?.aborted)throw new DOMException('Canceled','AbortError')
    if(i)throw Error('mobile')
   }finally{
    clearTimeout(timer)
    signal?.removeEventListener('abort',stop)
   }
  }
 }
 let ready=null,nextMobile=null
 async function phoneSong(id,pass,signal){
  const stagedMobile=ready
  ready=null
  nextMobile=null
  let data
  if(stagedMobile?.id===id){
   const stop=()=>stagedMobile.ctrl.abort()
   signal?.addEventListener('abort',stop,{once:true})
   data=await stagedMobile.bytes
   signal?.removeEventListener('abort',stop)
  }else stagedMobile?.ctrl.abort()
  if(!data)data=await readMobile(id,signal)
  if(signal?.aborted)throw new DOMException('Canceled','AbortError')
  const encode=s=>new TextEncoder().encode(s)
  const info=encode('Lionzed/mobile/1/'+id)
  let key
  try{
   const root=await crypto.subtle.importKey('raw',encode(pass),'HKDF',false,['deriveKey'])
   key=await crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:data.subarray(0,16),info},root,{name:'AES-GCM',length:256},false,['decrypt'])
  }catch{throw Error('https')}
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:data.subarray(16,28),additionalData:info},key,data.subarray(28)).catch(()=>{throw Error('link')})
  if(signal?.aborted)throw new DOMException('Canceled','AbortError')
  if(+id.slice(6)<12)nextMobile={cur:id,id:'audio-'+String(Number(id.slice(6))+1).padStart(2,'0')}
  return new Blob([plain],{type:'audio/mpeg'})
 }
 async function gated(id,publicKey,signal){
  if(!/^audio-(?:0[1-9]|1[012])$/.test(id))throw Error('media')
  const timerCtrl=new AbortController()
  const abort=()=>timerCtrl.abort()
  if(signal?.aborted)throw new DOMException('Canceled','AbortError')
  signal?.addEventListener('abort',abort,{once:true})
  const timeout=setTimeout(abort,10000)
  try{
  const res=await fetch('https://lionzed-light.creamcube64.chatgpt.site/api/pages/'+id,{method:'POST',credentials:'omit',signal:timerCtrl.signal,headers:{'Content-Type':'text/plain'},body:publicKey})
  if(!res.ok)throw Error('connection')
  const info=await res.json()
  function local(path){
   if(!/^\/sealed\/[a-f0-9]{36}\.bin$/.test(path))throw Error('media')
   return path.slice(1)
  }
  info.url=local(info.url)
  if(info.next)info.next=local(info.next)
  return info
  }finally{
   clearTimeout(timeout)
   signal?.removeEventListener('abort',abort)
  }
 }
 async function retryRead(read,signal){
  try{return await read()}
  catch(e){
   if(signal?.aborted||!(e instanceof TypeError||e.message==='connection'))throw e
   await new Promise(done=>setTimeout(done,850))
   if(signal?.aborted)throw new DOMException('Canceled','AbortError')
   return read()
  }
 }
 function download(url,signal){
  return retryRead(async()=>{
   const r=await fetch(url,{signal,cache:'no-store'})
   if(!r.ok)throw Error(r.status>=500||r.status===408?'connection':'media')
   return new Uint8Array(await r.arrayBuffer())
  },signal)
 }
 function warm(id){
  if(nextMobile?.cur===id&&!navigator.connection?.saveData){
   const ctrl=new AbortController(), n=nextMobile.id
   nextMobile=null
   ready={ctrl,id:n,bytes:readMobile(n,ctrl.signal).catch(()=>null)}
   return
  }
  if(upcoming?.id!==id||navigator.connection?.saveData)return
  const {url}=upcoming
  upcoming=null
  const controller=new AbortController()
  staged={url,controller,bytes:download(url,controller.signal).catch(()=>null)}
 }
 // Each tab gets a temporary non-exportable playback key. No key or
 // recording is saved to local storage, IndexedDB or a service worker.
 let tabKey
 async function requestSong(id,signal){
  if(!tabKey)tabKey=crypto.subtle.generateKey({name:'RSA-OAEP',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},false,['wrapKey','unwrapKey']).catch(e=>{tabKey=null;throw e})
  const pair=await tabKey
  const spki=await crypto.subtle.exportKey('spki',pair.publicKey)
  const publicKey=btoa(String.fromCharCode(...new Uint8Array(spki)))
  const info=await retryRead(()=>gated(id,publicKey,signal),signal)
  const key=await crypto.subtle.unwrapKey('raw',Uint8Array.from(atob(info.envelope),c=>c.charCodeAt(0)),pair.privateKey,'RSA-OAEP','AES-GCM',false,['decrypt'])
  return {key,info}
 }
 async function load(id,signal){
  if(!window.crypto?.subtle)throw Error('https')
  const pass=edition()
  if(pass)return phoneSong(id,pass,signal)
  const {info,key}=await requestSong(id,signal).catch(e=>{if(signal?.aborted)throw e;throw Error('service')})
  if(signal?.aborted)throw new DOMException('Canceled','AbortError')
  let sealed
  if(id.startsWith('audio-')){
   const stored=staged
   staged=null
   upcoming=info.next?{id,url:info.next}:null
   if(stored?.url===info.url){
    const cancel=()=>stored.controller.abort()
    signal?.addEventListener('abort',cancel,{once:true})
    sealed=await stored.bytes
    signal?.removeEventListener('abort',cancel)
   }else stored?.controller.abort()
  }
  if(!sealed)sealed=await download(info.url,signal)
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:sealed.slice(0,12),additionalData:new TextEncoder().encode(id)},key,sealed.subarray(12))
  return new Blob([plain],{type:'audio/mpeg'})
 }

return {load,warm}
})()
