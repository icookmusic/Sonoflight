'use strict'
const $ = id=> document.getElementById(id)
const all = s=> [...document.querySelectorAll(s)]
const paths={
 play:'<path fill="currentColor" stroke="none" d="M5.8 4.16c0-1.17 1.18-1.85 2.17-1.28l13 7.83a1.5 1.5 0 0 1 0 2.58l-13 7.83c-.99.57-2.17-.11-2.17-1.28z"/>',
 pause:'<g fill="currentColor" stroke="none"><rect x="5" y="3.3" width="5" height="17.4" rx="1.2"/><rect x="14" y="3.3" width="5" height="17.4" rx="1.2"/></g>',
 prev:'<path fill="currentColor" stroke="none" d="M4 4.4h2.6v15.2H4zM20 5c0-1-.8-1.4-1.7-.9l-10.1 7c-.7.5-.7 1.3 0 1.8l10.1 7c.9.5 1.7.1 1.7-.9z"/>',
 book:'<path d="M12 6.1C9.7 4.2 6 3.6 1.8 4.3v14.1c4.2-.7 7.9-.1 10.2 1.8 2.3-1.9 6-2.5 10.2-1.8V4.3C18 3.6 14.3 4.2 12 6.1v14.1"/>',
 share:'<path d="M12 15V2.5m-4.1 4.2L12 2.5l4.1 4.2M7.5 9.5H5.6c-1 0-1.6.6-1.6 1.8v8.2c0 1 .6 1.5 1.7 1.5h12.6c1.1 0 1.7-.5 1.7-1.5v-8.2c0-1.2-.6-1.8-1.6-1.8h-1.9"/>',
 turn:'<path d="M4.4 15.7C2.9 15 2 14 2 12.6 2 10 6.5 8 12 8s10 2 10 4.6c0 2.2-3.4 4-8 4.5H9m2.3-2.7L8.5 17l2.8 2.7"/><path d="M10.7 3.8h2.6v9.4h-2.6z"/>',
 list:'<path d="M3 5h18M3 11h12M3 17h9m5.5-3.8 4.2 3.3-4.2 3.3z"/>',
 shuffle:'<path d="M3 6h2c5 0 7.2 12 12.4 12H21l-3-3m0 6 3-3M3 18h2c2.6 0 3.9-2.5 4.6-3.6m4.6-5C15 8 16 6 18 6h3l-3 3m0-6 3 3"/>',
 repeat:'<path d="M3 11V9a4 4 0 0 1 4-4h13l-3-3m0 6 3-3M21 13v2a4 4 0 0 1-4 4H4l3 3m0-6-3 3"/>',
 volume:'<path d="M11 4 5.5 9H2v6h3.5l5.5 5zM15 8q3.8 4 0 8m3-11q6.5 7 0 14"/>',
 mute:'<path d="M11 4 5.5 9H2v6h3.5l5.5 5zM16 9l6 6m0-6-6 6"/>',
 right:'<path d="m9 5 7 7-7 7"/>',left:'<path d="m15 5-7 7 7 7"/>',
 sync:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>',
 album:'<circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="3"/><path d="M5.6 12A6.4 6.4 0 0 1 12 5.6"/>',
 pen:'<path d="m14 6 4 4m-15 11 5-1L21 7c2-2-2-6-4-4L4 16zM13 21h8"/>',
 zoom:'<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6M7 10h6m-3-3v6"/>',
 minus:'<path d="M5 12H19"/>',plus:'<path d="M5 12H19M12 5V19"/>',close:'<path d="M5 5l14 14M5 19 19 5"/>'
}
paths.next='<g transform="translate(24 0) scale(-1 1)">'+paths.prev+'</g>'
paths.one=paths.repeat+'<path d="m10 11 2-2v6"/>'
function icon(s){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths[s]+'</svg>'}
all('[data-i]').forEach(e=>e.innerHTML=icon(e.dataset.i))
const audio=$('audio'),body=document.body, seek=$('seek'), lyrics=$('lyrics')
const fmt=s=>Math.floor(Math.max(0,s)/60)+':'+String(Math.floor(s%60)).padStart(2,'0')
const two=n=>String(n).padStart(2,'0')

const el=(tag,s,cls)=>{const a=document.createElement(tag);if(s!=null)a.textContent=s;if(cls)a.className=cls;return a}
const reduce=matchMedia('(prefers-reduced-motion:reduce)')
let view='home',idx=0,active=-2,hold=0,playMode=0,random=false,previous=[],turns=0,opening=0,didPlay=false,selected=1,blessed=false
let noticeTimer
function notify(message,ms=2400){$('notice').textContent=message;$('notice').hidden=false;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('notice').hidden=true,ms)}
function go(name){
  if(!$(name))return
  clearTimeout(opening); opening=0
  $('scene').classList.remove('opening')
  view=name;body.dataset.view=name
  all('.screen').forEach(s=>s.hidden=name!==s.id)
  all('nav button').forEach(e=>e.dataset.go===name?e.setAttribute('aria-current','page'):e.removeAttribute('aria-current'))
  $('toLyrics').classList.toggle('active',name==='listen')
  $('toList').classList.toggle('active',name==='list')
  if(name==='listen'){release(); requestAnimationFrame(()=>center(true))}
  if(name==='list')queueFocus()
  if(name==='home') flip(0)
  $(name).scrollTop=0
}
all('[data-go]').forEach(b=>b.onclick=()=>{
 go(b.dataset.go)
})
let pendingPlay=false,generation=0,liveURL=null,fetching=null,seekLater=0,prepared=false
const silent='data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQIAAAAAAA=='
function setBusy(on){
 $('play').setAttribute('aria-busy',String(on))
 if(on&&!$('loading'))$('play').insertAdjacentHTML('beforeend','<span id="loading"></span>')
 if(!on&&$('loading'))$('loading').remove()
}
function primeAudio(){
 if(audio.src&&audio.src!==silent)return
 // Keep the user's tap associated with this same media element while the track loads.
 audio.src=silent
 audio.play().catch(()=>{})
}
function fetchTrack(){
 if(fetching||prepared)return
 const job=++generation,controller=new AbortController()
 fetching=controller
 albumAccess.load('audio-'+tracks[idx].number,controller.signal).then(blob=>{
  if(job!==generation)return
  fetching=null
  liveURL=URL.createObjectURL(blob)
  audio.src=liveURL
  prepared=true
  if(seekLater)audio.currentTime=seekLater
  const play=pendingPlay
  pendingPlay=false
  if(play)safePlay()
  updateState()
 }).catch(err=>{
  if(job!==generation||err.name==='AbortError')return
  fetching=null;pendingPlay=false;prepared=false;updateState()
  const message={
   service:'播放授权连接失败，请用完整的手机听歌链接打开',
   mobile:'歌曲加载超时或中断，请切换网络后再点播放',
   link:'听歌链接不完整或已失效，请重新打开完整链接',
   https:'当前浏览器不支持播放，请用新版 Safari 或 Chrome 打开'
  }
  notify(message[err.message]||'音频加载失败，请检查网络后再点播放',7500)
 })
}
function seekSong(t){
 if(prepared)audio.currentTime=t
 else seekLater=t
 sync(t)
}
function safePlay(){
 if(!prepared){pendingPlay=true;primeAudio();fetchTrack();updateState();return}
 if(audio.ended||blessed){blessed=false;audio.currentTime=0}
 if(audio.error)audio.load()
 const now=audio.src
 const promise=audio.play()
 if(promise)promise.catch(e=>{if(audio.src===now&&e.name!=='AbortError'){updateState();notify('音频已就绪，请再点一次播放',6000)}})
}
function loadTrack(n,autoplay=true){
 idx=n;blessed=false;const t=tracks[idx]
 ++generation
 if(fetching)fetching.abort()
 fetching=null;pendingPlay=false;prepared=false;seekLater=0
 audio.pause();audio.removeAttribute('src');audio.load()
 if(liveURL)URL.revokeObjectURL(liveURL)
 liveURL=null
 if(autoplay||view==='listen'||(typeof initial!=='undefined'&&initial))fetchTrack()
 $('playingName').textContent=t.title
 $('current').title=t.title
 $('trackid').textContent='Track '+t.number+'   /   Lionzed'
 $('song').textContent=t.title
 $('total').textContent=fmt(Math.round(t.duration))
 seek.max=t.duration
 $('elapsed').textContent='0:00'
 seek.value=0;paint(seek)
 active=-2;clearTimeout(hold);hold=0;$('follow').hidden=true
 lyrics.replaceChildren();lyrics.scrollTop=0
 if(t.words[0][0]>3)lyrics.append(row([0,'','前奏'], -1))
 t.words.forEach((w,i)=>lyrics.append(row(w,i)))
 $('translate').hidden=!t.words.some(w=>w[2]&&w[1])
 $('translate').setAttribute('aria-pressed',String(!lyrics.classList.contains('oneLanguage')))
 if('mediaSession' in navigator)try{navigator.mediaSession.metadata=new MediaMetadata({title:t.title,artist:'Lionzed',album:'光明之子',artwork:[{src:'art/cover.webp',sizes:'1440x1440',type:'image/webp'}]})}catch{}
 if(autoplay)safePlay()
 updateState();sync(0);if(view==='listen')center(true);if(view==='list')queueFocus()
}
function toggle(){if(pendingPlay){pendingPlay=false;audio.pause();updateState();return}if(view==='end'){go('listen');loadTrack(0);return}audio.paused?safePlay():audio.pause()}
function updateState(){
 const playing=pendingPlay||prepared&&!audio.paused&&!audio.ended
 body.classList.toggle('playing',playing)
 $('play').innerHTML=icon(playing?'pause':'play')
 setBusy(pendingPlay);$('play').setAttribute('aria-label',pendingPlay?'取消加载后的播放':playing?'暂停':'播放')
 $('start').querySelector('span').textContent=pendingPlay?'正在加载':playing?'正在播放':didPlay&&!audio.ended?'继续播放':'播放专辑'
 $('start').querySelector('i').innerHTML=icon(playing?'album':'play')
 all('.songRow').forEach((b,n)=>{b.classList.toggle('now',idx===n);b.querySelector('.rowIcon').innerHTML=icon(idx===n&&playing?'pause':'play')})
}
function openCase(){
 if(opening)return
 if(blessed||prepared&&audio.ended)loadTrack(0)
 else if(audio.paused)safePlay()
 if(reduce.matches||didPlay&&audio.currentTime>1||turns%2){go('listen');return}
 $('scene').classList.add('opening')
 opening=setTimeout(()=>go('listen'),1460)
}
function choose(n){loadTrack(n);go('listen')}
function skip(dir,auto=false){
 if(auto&&playMode===2){audio.currentTime=0;safePlay();return}
 let n=idx+dir
 if(random){
   if(dir===-1&&previous.length)n=previous.pop()
   else{previous.push(idx);n=(idx+1+Math.floor(Math.random()*(tracks.length-1)))%tracks.length}
 }else if(n>=tracks.length&&auto&&playMode===0){
   blessed=true;didPlay=false;updateState()
   go('end');return
 }
 if(view==='end')go('listen')
 loadTrack((n+tracks.length)%tracks.length)
}
function paint(input){input.style.setProperty('--used',(input.value/input.max*100)+'%')}
function sync(t){
 if(!Number.isFinite(t))return
 if(!scrubbing){seek.value=t;paint(seek);$('elapsed').textContent=fmt(t)}
 const words=tracks[idx].words
 let k=words.length-1
 while(k>=0&&words[k][0]>t+.075)k--
 if(k<0&&words[0][0]<=3)k=0
 if(k===active)return
 active=k
 const old=lyrics.querySelector('.active')
 if(old)old.classList.remove('active')
 const fresh=lyrics.querySelector('[data-line="'+active+'"]')
 if(fresh)fresh.classList.add('active')
 if(!hold)center()
}
function center(immediate=false){
 if(view!=='listen')return
 const line=lyrics.querySelector('.active')
 if(line)lyrics.scrollTo({top:line.offsetTop-(lyrics.clientHeight-line.offsetHeight)*.47,behavior:immediate||reduce.matches?'instant':'smooth'})
}
function row([s,word,tr],k){
 const b=el('button',null,'line'+(word?'':' cue'))
 b.dataset.line=k;b.title='从 '+fmt(s)+' 播放'
 b.append(el('span',word||tr))
 if(word&&tr)b.append(el('small',tr))
 b.onclick=()=>{release();seekSong(s);center();if(!prepared||audio.paused)safePlay()}
 return b
}
function freeze(){clearTimeout(hold);hold=setTimeout(release,5200);$('follow').hidden=false}
function release(){clearTimeout(hold);hold=0;$('follow').hidden=true;center()}
;['wheel','touchmove','keydown'].forEach(e=>lyrics.addEventListener(e,freeze,{passive:true}))
$('follow').onclick=release
$('translate').onclick=()=>{$('translate').setAttribute('aria-pressed',String(!lyrics.classList.toggle('oneLanguage')));release();center(true)}
$('start').onclick=openCase
$('play').onclick=()=>{if(view==='home'&&!didPlay&&!pendingPlay)return openCase();toggle()}
$('bigdisc').onclick=toggle
$('all').onclick=()=>{if(random)$('random').click();if(playMode===2)$('repeat').click();choose(0)}
$('current').onclick=()=>go('listen')
$('toLyrics').onclick=()=>go(view==='listen'?'home':'listen')
$('toList').onclick=()=>go(view==='list'?'listen':'list')
$('next').onclick=()=>skip(1)
$('prev').onclick=()=>skip(-1)
$('repeat').onclick=()=>{
 playMode=(playMode+1)%3
 const msg=['顺序播放','列表循环','单曲循环'][playMode]
 $('repeat').setAttribute('aria-pressed',String(playMode!==0))
 $('repeat').querySelector('i').innerHTML=icon(playMode===2?'one':'repeat')
 $('repeat').title=msg
 $('repeat').setAttribute('aria-label',msg+'，切换循环方式');notify(msg)
}
$('random').onclick=()=>{random=!random;$('random').setAttribute('aria-pressed',String(random));previous=[];notify(random?'随机播放已开启':'随机播放已关闭')}
audio.onplay=()=>{if(prepared){didPlay=true;updateState()}}
audio.onpause=updateState
audio.onended=()=>{if(prepared&&audio.ended)skip(1,true)}
audio.ontimeupdate=()=>{
 if(!prepared)return
 sync(audio.currentTime)
 if(!random&&playMode!==2&&!audio.paused&&audio.duration-audio.currentTime<25)albumAccess.warm('audio-'+tracks[idx].number)
}
audio.onloadedmetadata=()=>{if(prepared&&Number.isFinite(audio.duration)){seek.max=audio.duration;if(seekLater){audio.currentTime=seekLater;seekLater=0}}}
audio.onerror=()=>{if(prepared)notify('暂时无法载入音频，请重试')}
let scrubbing=false
seek.oninput=()=>{
 scrubbing=true;paint(seek)
 $('elapsed').textContent=fmt(+seek.value)
}
seek.onchange=()=>{scrubbing=false;release();blessed=false;seekSong(+seek.value)}
seek.onblur=()=>{scrubbing=false}
$('volume').oninput=()=>{audio.volume=+$('volume').value;audio.muted=false;paint($('volume'))}
$('mute').onclick=()=>{if(audio.volume===0){audio.volume=.75;audio.muted=false}else audio.muted=!audio.muted}
audio.onvolumechange=()=>{const off=audio.muted||audio.volume===0;$('mute').innerHTML=icon(off?'mute':'volume');$('mute').setAttribute('aria-label',off?'取消静音':'静音');$('volume').value=off?0:audio.volume;paint($('volume'))}
if('mediaSession' in navigator)for(const [a,f] of Object.entries({play:safePlay,pause:()=>audio.pause(),previoustrack:()=>skip(-1),nexttrack:()=>skip(1),seekto:e=>seekSong(e.seekTime)}))try{navigator.mediaSession.setActionHandler(a,f)}catch{}
function queueFocus(){requestAnimationFrame(()=>{const row=$('tracklist').children[idx];if(row)$('tracklist').scrollTop=row.offsetTop-($('tracklist').clientHeight-row.offsetHeight)/2})}
tracks.forEach((t,n)=>{
 const b=el('button',null,'songRow')
 b.innerHTML='<span class="num">'+t.number+'</span><span class="trackname">'+t.title+'</span><time>'+fmt(Math.round(t.duration))+'</time><i class="rowIcon"></i>'
 b.onclick=()=>{if(n===idx&&didPlay){toggle();return}choose(n)}
 $('tracklist').append(b)
 all('.spots').forEach(spots=>{
  const hit=el('button')
  hit.setAttribute('aria-label','播放 '+t.title)
  hit.title=t.title
  hit.style.top=(16.55+n*4.934)+'%'
  hit.onclick=()=>{if(!dragged)choose(n)}
  spots.append(hit)
 })
})
let drag=null,dragged=false
const box=$('case')
function flip(n){
 turns=n;box.style.setProperty('--turn',n*180+'deg')
 const turned=Math.abs(n%2)===1
 $('scene').classList.toggle('turned',turned)
 $('turn').querySelector('span').textContent=turned?'翻回封面':'拖动翻转唱片'
 box.querySelector('.reverse').inert=!turned;box.querySelector('.front').inert=turned
}
$('turn').onclick=()=>flip(turns%2?0:1)
$('lid').onclick=()=>{if(!dragged)openCase()}
box.onpointerdown=e=>{
 if(opening||e.button!==0)return
 dragged=false;drag={x:e.clientX,id:e.pointerId}
}
box.onpointermove=e=>{
 if(!drag||e.pointerId!==drag.id)return
 const dx=e.clientX-drag.x
 if(Math.abs(dx)<7&&!dragged)return
 dragged=true
 box.classList.add('grab')
 box.setPointerCapture(e.pointerId)
 box.style.setProperty('--turn',turns*180+Math.max(-164,Math.min(164,dx*245/box.clientWidth))+'deg')
}
box.onpointerup=box.onpointercancel=e=>{
 if(!drag)return
 const dx=e.clientX-drag.x
 drag=null;box.classList.remove('grab')
 if(dragged){flip(turns+(Math.abs(dx)>box.clientWidth*.095?Math.sign(dx):0));setTimeout(()=>dragged=false,40)}
}
box.querySelector('.disk').onclick=()=>{if(!dragged)openCase()}
$('songPage').onclick=toggle
$('share').onclick=async()=>{
 const url=new URL('./',location.href)
 const pass=new URLSearchParams(location.hash.slice(1)).get('p')
 if(pass){
  url.search='?m=1'
  url.hash='p='+encodeURIComponent(pass)+(view==='listen'?'&t='+(idx+1):'')
 }else url.hash=view==='listen'?'track-'+(idx+1):''
 const title=(view==='listen'?tracks[idx].title+' · ':'')+'《光明之子》Lionzed'
 try{if(navigator.share){await navigator.share({title,url:url.href});return}
 await navigator.clipboard.writeText(url.href);notify('链接已复制')}catch(e){if(e.name!=='AbortError')prompt('复制链接',url.href)}
}
document.addEventListener('keydown',e=>{
 if($('qrDialog')?.open)return
 if(e.target.matches('input, select, textarea'))return
 if(e.key==='Escape')go('home')
 if(e.code==='Space'&&!e.target.matches('button')){e.preventDefault();$('play').click()}
})
window.addEventListener('resize',()=>{if(view==='listen')center(true)})
;[[5,23,42],[11,72,24],[23,13,22],[43,19,33],[50,32,18],[54,72,28],[91,26,50],[95,72,29],[77,82,19],[64,19,17],[36,77,34],[89,62,20],[39,32,26],[81,15,27],[51,57,25],[15,81,13]].forEach(([x,y,s],i)=>{
 const a=el('span',null,'glint')
 a.style.cssText='left:'+x+'%;top:'+y+'%;width:'+s+'px;height:'+1.3*s+'px;color:'+(i%3?'#fffdf5':'#c08a3b')+';animation-delay:-'+i*.83+'s'
 $('sky').append(a)
})
let initial=parseInt(new URLSearchParams(location.hash.slice(1)).get('t')||location.hash.match(/^#track-(\d+)$/)?.[1]||0)
if(!(initial>=1&&initial<=12))initial=0
window.addEventListener('popstate',()=>go(didPlay?'listen':'home'))
loadTrack(initial?initial-1:0,false);go(initial?'listen':'home')
