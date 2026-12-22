'use strict'
const albumAccess=(()=>{
 let upcoming=null,staged=null
 async function gated(id,publicKey,signal){
  if(!/^audio-(?:0[1-9]|1[012])$/.test(id))throw Error('media')
  const res=await fetch('https://lionzed-light.creamcube64.chatgpt.site/api/pages/'+id,{method:'POST',credentials:'omit',signal,headers:{'Content-Type':'text/plain'},body:publicKey})
  if(!res.ok)throw Error('connection')
  const info=await res.json()
  function local(path){
   if(!/^\/sealed\/[a-f0-9]{36}\.bin$/.test(path))throw Error('media')
   return path.slice(1)
  }
  info.url=local(info.url)
  if(info.next)info.next=local(info.next)
  return info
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
  const {info,key}=await requestSong(id,signal)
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
