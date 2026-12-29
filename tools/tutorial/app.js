{
const D=document, $=(s,r)=>(r||D).querySelector(s), $$=(s,r)=>[...(r||D).querySelectorAll(s)];
const calm=matchMedia("(prefers-reduced-motion: reduce)");
function h(tag,a,...kids){
  const e=D.createElement(tag);
  for(const [n,v] of Object.entries(a||{})){
    if(v==null||v===false) continue;
    if(n==="class") e.className=v; else if(n==="html") e.innerHTML=v;
    else if(n.startsWith("on")) e.addEventListener(n.slice(2),v);
    else e.setAttribute(n,v===true?"":v);
  }
  e.append(...kids.flat(3).filter(x=>x!=null&&x!==false));
  return e;
}
const fill=(e,...k)=>e.replaceChildren(...k.flat(3).filter(x=>x!=null&&x!==false));
const later=(ms)=>new Promise(r=>setTimeout(r,ms)), copy=(o)=>JSON.parse(JSON.stringify(o));
/* In the app (Help, Tutorial) this page lies in a frame that is shut off from everything around it. The frame's name brings
   what was kept the last time; what is kept from now on is told to the app, which hears that and Escape, and nothing else.
   APP: {keep, page} there, null in a browser. */
const APP=(()=>{ try{ return parent!==window&&/^lte:/.test(window.name)?JSON.parse(window.name.slice(4)):null; }catch(e){ return null; } })();
const tell=(m)=>{ if(APP) parent.postMessage(Object.assign({lte:1},m),"*"); };
const kept=Object.assign({},APP&&APP.keep), KEEPS=!!APP||(()=>{ try{ localStorage.setItem("lte-tut-try","1"); localStorage.removeItem("lte-tut-try"); return true; }catch(e){ return false; } })();
const store={get(k,d){ if(k in kept) return kept[k]; try{ const v=APP?null:localStorage.getItem("lte-tut-"+k); return v?JSON.parse(v):d; }catch(e){ return d; } },set(k,v){ kept[k]=v; if(APP) return tell({keep:kept}); try{ localStorage.setItem("lte-tut-"+k,JSON.stringify(v)); }catch(e){} }};
const bg=(n)=>n?"background-image:url("+PIC[n]+")":"";

/* ---- the two pictures: the camera, and the room */
let uid=0;
const wall=(id)=>'<defs><linearGradient id="'+id+'" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--b)"/><stop offset=".62" style="stop-color:var(--a)"/><stop offset="1" style="stop-color:var(--b)"/></linearGradient></defs><rect width="160" height="90" fill="url(#'+id+')"/>';
const beam=(p)=>'<polygon class="lit" points="'+p+'" style="fill:var(--beam);opacity:var(--bo)"/>';
function camera(){
  let s='<svg viewBox="0 0 160 90" preserveAspectRatio="xMidYMid slice" aria-hidden="true">'+wall("g"+(++uid));
  for(let x=4;x<160;x+=9) s+='<rect x="'+x+'" width="1.2" height="90" fill="#000" opacity=".17"/>';
  s+=beam("30,-4 40,-4 82,90 34,90")+beam("122,-4 132,-4 130,90 78,90");
  // the speaker
  s+='<path d="M55 90c0-27 9-36 20-39h12c12 3 21 12 21 39z" fill="#20283a"/><path d="M75 50l6 9 6-9-6-2z" fill="#e9e6df"/><path d="M80 55l1.700 0 1.300 14-2.200 3-2.200-3z" fill="#7a2333"/>'
    +'<rect x="77" y="42" width="8" height="9" rx="3" fill="#a9785a"/><ellipse cx="81" cy="34" rx="8.200" ry="10" fill="#b98767"/><path d="M72.400 33c-1-10 4-14 9-14s9.600 4 8.300 14c-1-5-3-7-5-7.500-4 1.500-8 1-10 .5-1.500 1.500-2 4-2.300 7z" fill="#2a211c"/>';
  // the pulpit
  s+='<path d="M50 66h62l-4 6H54z" fill="#6a4a30"/><path d="M57 72h48l-3 18H60z" fill="#53381f"/><path d="M77 66l3-3h16l2 3z" fill="#e8e2d2"/>'
    +'<path d="M63 66c2-6 5-9 8-10" stroke="#111" stroke-width="1" fill="none"/><circle cx="71.500" cy="55.500" r="1.600" fill="#111"/></svg>';
  return s;
}
function room(){
  let s='<svg viewBox="0 0 160 90" preserveAspectRatio="xMidYMid slice" aria-hidden="true">'+wall("g"+(++uid));
  s+=beam("18,-2 26,-2 52,66 16,66")+beam("134,-2 142,-2 144,66 108,66")+beam("6,-2 11,-2 30,66 6,66")+beam("149,-2 154,-2 154,66 130,66");
  s+='<rect x="40.600" y="5.300" width="78.800" height="45.400" fill="#08080a"/>';
  s+='<rect y="66" width="160" height="24" fill="#17120f"/><rect y="64" width="160" height="3" fill="#4a3525"/>';
  s+='<path d="M31 64V52c0-3 2-4 4-4s4 1 4 4v12z" fill="#20283a"/><circle cx="35" cy="44.500" r="2.700" fill="#b98767"/><path d="M29 55h12l-1 9H30z" fill="#53381f"/>';
  for(let r=0;r<2;r++) for(let x=(r?2:9);x<162;x+=14) s+='<g fill="'+(r?"#050505":"#0d0b0a")+'"><circle cx="'+x+'" cy="'+(77+r*7)+'" r="3.600"/><rect x="'+(x-6)+'" y="'+(80.500+r*7)+'" width="12" height="12" rx="5"/></g>';
  return s+'</svg>';
}

/* ---- a slide, full screen and in its template */
const verse=(r)=>VERSES[r]||"";
function pointsOf(it,n){ return it.p.slice(0,n).map(t=>h("li",{},t)); }
function fullNode(it,step,all){
  const f=h("div",{class:"full"+(it.k==="pic"?" pic":""),style:bg(it.bg)});
  if(it.k==="text") f.append(h("b",{},it.big),h("p",{},it.sub));
  else if(it.k==="song") f.append(...it.l.map(t=>h("p",{},t)));
  else if(it.k==="verse"){ const p=h("p",{class:"v"},verse(it.r)); if(verse(it.r).length>170) p.style.fontSize="3.5cqw"; f.append(p,h("div",{class:"r"},it.r)); }
  else if(it.k==="name") f.append(h("b",{},it.a),h("p",{},it.b));
  else if(it.k==="points"){ const b=h("b",{},it.title); b.style.fontSize="5.2cqw"; f.append(b,h("ol",{},pointsOf(it,all?it.p.length:step))); }
  return f;
}
const FIT={verse:"verse",song:"song",name:"name",points:"points",pic:"pict"};
function plateNode(it,tpl,step,o){
  const c=COLORS[(o.c||{})[tpl]||0], p=h("div",{class:"pl "+tpl+(o.w==="set"&&tpl==="points"?" set":""),style:"--pc:"+c[1]+";--pg:"+c[2]+";--z:"+((o.z||100)/100)*(it.k==="verse"&&verse(it.r).length>170?.84:1)});
  if(it.k==="verse") p.append(h("div",{class:"r"},it.r),h("p",{},verse(it.r)));
  else if(it.k==="song") it.l.forEach(t=>p.append(h("div",{},t)));
  else if(it.k==="name") p.append(h("b",{},it.a),h("span",{},it.b));
  else if(it.k==="points") p.append(h("div",{class:"t"},it.title),h("ol",{},pointsOf(it,step)));
  else if(it.k==="pic") p.append(h("i",{style:bg(it.bg)}));
  return p;
}
function swap(box,key,make,leave,ms){
  if(box._k===key) return box._n;
  const old=box._n; box._k=key;
  if(old){ if(leave) old.className=old.className.replace(/ (up|in)\b/g,"")+" "+leave; setTimeout(()=>old.remove(),leave?ms||380:0); }
  box._n=key?make():null; if(box._n) box.append(box._n);
  return box._n;
}
function grow(ol,it,step){
  if(!ol||ol.children.length===step) return;
  if(step===ol.children.length+1) ol.append(h("li",{class:"new"},it.p[step-1]));
  else ol.replaceChildren(...pointsOf(it,step));
}
/* v: it, step, look {c,z,w}, frame, snow, refs, msg, lights */
function stage(el,kind){
  el.replaceChildren(); el.classList.add("stage");
  const cam=h("div",{html:kind==="room"?room():camera()}); el.append(cam);
  if(kind==="room"){
    const scr=h("div",{class:"scr"}); el.append(scr);
    return (v)=>{ light(el,v.lights); const n=swap(scr,v.it?v.it.id:"",()=>{ const f=fullNode(v.it,v.step); f.classList.add("in"); return f; },"outg",330); if(n&&v.it&&v.it.k==="points") grow($("ol",n),v.it,v.step); };
  }
  const full=h("div"), fr=h("img",{class:"fr off",src:PIC.frame,alt:""}), snow=h("div",{class:"fall snow off"},h("i")), pls=h("div",{class:"plates"}), refs=h("div",{class:"refs"}), msg=h("div",{class:"msg",hidden:true});
  el.append(full,fr,snow,pls,refs,msg);
  return (v)=>{
    light(el,v.lights); const it=v.it, t=it&&it.tpl&&FIT[it.k]===it.tpl?it.tpl:"", L=v.look||{};
    el.classList.toggle("air",!!v.air);
    const f=swap(full,it&&!t?it.id:"",()=>{ const n=fullNode(it,v.step); n.classList.add("in"); return n; },"outg",330); if(f&&it.k==="points") grow($("ol",f),it,v.step);
    // a slide in the same template: the plate stays, only its words change
    const same=t&&pls._t===t&&pls._k&&pls._k!==it.id+t; pls._t=t;
    const p=swap(pls,t?it.id+t:"",()=>{ const n=plateNode(it,t,v.step,L); n.classList.add(same?"same":"up"); return n; },same?"":"down");
    if(p){ const c=COLORS[(L.c||{})[t]||0]; p.style.setProperty("--pc",c[1]); p.style.setProperty("--pg",c[2]); p.style.setProperty("--z",((L.z||100)/100)*(it.k==="verse"&&verse(it.r).length>170?.84:1)); p.classList.toggle("set",L.w==="set"&&t==="points"); if(it.k==="points") grow($("ol",p),it,v.step); }
    fr.classList.toggle("off",!v.frame); snow.classList.toggle("off",!v.snow);
    refs.replaceChildren(...((v.refs||[]).length?[h("b",{},"Scriptures"),...v.refs.slice(-4).map(r=>h("div",{},r))]:[]));
    msg.hidden=!v.msg; msg.textContent=v.msg||"";
  };
}
function light(el,n){ for(let i=1;i<5;i++) el.classList.toggle("lights"+i,i===(n||1)); }
const CUES=[["Warm",1],["Blue wash",2],["Low for a video",3],["Rose",4]];

/* ---- what the practice copy knows */
const look0=()=>({c:{},z:100,w:"auto"});
const fresh=()=>({view:"shows",list:copy(LIST),pp:copy(PPS),air:null,step:0,pv:null,sel:"w1",frame:true,snow:false,down:false,refs:[],msg:"",lights:1,on:look0(),dr:look0(),feed:true,tab:"verse",bar:"",issues:[],ppDead:false});
let S=fresh();
const slides=()=>S.list.flatMap(p=>p.s||[]), find=(id)=>slides().concat(S.pp).find(x=>x.id===id);
const isPP=(id)=>S.pp.some(x=>x.id===id), waits=()=>JSON.stringify(S.on)!==JSON.stringify(S.dr);
const air=()=>S.air?find(S.air):null;
function act(type,d){ const was=S.air; ACTS[type](d||{}); render(); coach.saw(type,d||{},was); }
const ACTS={
  air({id}){ const it=find(id); S.air=id; S.step=it.k==="points"?1:0; S.pv=null; if(!isPP(id)) S.sel=id; S.down=false; if(it.cue) S.lights=it.cue; if(it.k==="verse"){ S.refs=S.refs.filter(r=>r!==it.r).concat(it.r); } closeUp(); },
  pv({id}){ S.pv=id; closeUp(); },
  sel({id}){ S.sel=id; },
  step({by}){ S.step+=by; },
  f2(){ S.air=null; S.step=0; },
  f1(){ const had=!S.down&&(S.frame||S.snow); S.air=null; S.step=0; S.refs=[]; S.msg=""; S.down=true; if(had) toast("F1 took the frame"+(S.snow&&S.frame?" and the snow":"")+" down too.",["Put "+(S.snow&&S.frame?"them":"it")+" back",()=>act("back")]); },
  f5(){ S.refs=[]; }, f6(){ S.msg=""; }, none(){},
  back(){ S.down=false; toast(); },
  layer({k}){ if(S.down){ S.down=false; toast(); if(!S[k]) S[k]=true; } else S[k]=!S[k]; },
  add({refs}){ const at=S.list.findIndex(p=>p.id==="points"); S.list.splice(at<0?S.list.length:at,0,...refs.map(r=>{ const id="v"+(++uid); return {id:"p"+id,t:r,c:"#d9973a",s:[{id,k:"verse",r,bg:"night",tpl:"verse"}]}; })); toast(refs.length===1?refs[0]+" is in the playlist.":refs.length+" scriptures are in the playlist."); },
  link({id,tpl}){ find(id).tpl=tpl; closeUp(); toast(tpl?"Linked to \u201c"+TPLS[tpl]+"\u201d.":"No template: it goes up full screen."); },
  cue({id,n}){ find(id).cue=n; closeUp(); toast(n?"\u201c"+CUES[n-1][0]+"\u201d goes with this slide now.":"No lighting cue on this slide."); },
  view({v}){ S.view=v; closeUp(); },
  draft(d){ if(d.c!=null) S.dr.c[S.tab]=d.c; if(d.z) S.dr.z=d.z; if(d.w) S.dr.w=d.w; },
  tab({k}){ S.tab=k; }, feed(){ S.feed=!S.feed; },
  revert(){ S.dr=copy(S.on); },
  take(){ if(S.view==="builder") S.on=copy(S.dr); else if(S.pv){ ACTS.air({id:S.pv}); } },
  check(){ checkUp(); }, fixed({k}){ if(k==="pp"){ S.ppDead=false; if(S.bar==="pp") S.bar=""; } S.issues=S.issues.filter(x=>x!==k); if(k==="obs"&&S.bar==="obs") S.bar=""; checkUp(true); },
  bar({k}){ S.bar=k||""; }, dead({on}){ S.ppDead=on; S.bar=on?"pp":S.bar==="pp"?"":S.bar; }
};
function go(by){
  const it=air(), l=isPP(S.air)?S.pp:slides();
  if(it&&it.k==="points"&&S.step+by>=1&&S.step+by<=it.p.length) return act("step",{by});
  const i=it?l.indexOf(it):by>0?l.findIndex(x=>x.id===S.sel)-1:l.length, n=l[i+by];
  if(n) act("air",{id:n.id,by}); else toast(by>0?"That was the last slide of the playlist.":"This is the first slide.");
}

/* ---- drawing it */
const ico=(d)=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+d+'</svg>';
const ICO={builder:'<path d="M12 3l9 5-9 5-9-5zM3 13l9 5 9-5"/>',search:'<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500L21 21"/>',show:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9v6l5-3z"/>',edit:'<path d="M4 20l1-5L16 4l4 4L9 19z"/>',text:'<path d="M5 6h14M12 6v13"/>',theme:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 15h10"/>',bible:'<path d="M5 4h12a2 2 0 012 2v14H7a2 2 0 01-2-2zM12 8v7M9.500 10.500h5"/>',check:'<circle cx="12" cy="12" r="9"/><path d="M8 12.500l3 3 5-6"/>',media:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M4 17l5-5 4 4 3-3 4 4"/>',looks:'<rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/>',screens:'<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M9 20h6M12 16v4"/>',calendar:'<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>',remote:'<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>',record:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>',gear:'<circle cx="12" cy="12" r="3.200"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M18.400 5.600l-2.100 2.100M7.700 16.300l-2.100 2.100"/>',eye:'<path d="M2 12s4-6.500 10-6.500S22 12 22 12s-4 6.500-10 6.500S2 12 2 12z"/><circle cx="12" cy="12" r="2.800"/>',noeye:'<path d="M3 3l18 18M6 7.500C3.500 9.500 2 12 2 12s4 6.500 10 6.500c1.700 0 3.200-.5 4.500-1.200M10 5.700c.7-.1 1.300-.2 2-.2 6 0 10 6.500 10 6.500s-.8 1.300-2.200 2.700"/>',tick:'<path d="M5 13l5 5L20 7"/>',cross:'<path d="M6 6l12 12M18 6L6 18"/>',ptr:'<path d="M5 2l14 13-6.500.5L16 22l-3 1.200-3.300-6.700L5 21z" fill="#fff" stroke="#111" stroke-width="1.400"/>'};
const draws={};
let built="";
function skeleton(){
  const app=$("#app"); if(built===S.view) return; built=S.view;
  const T=(k,l,run)=>h("button",{type:"button",id:"t-"+k,"data-f":"t-"+k,html:ico(ICO[k]),onclick:(e)=>run?run(e.currentTarget):tip(e.currentTarget,TIPS[k])},l);
  app.replaceChildren(
    h("div",{class:"tb",role:"toolbar","aria-label":"Toolbar"},
      T("builder","Builder",()=>act("view",{v:S.view==="builder"?"shows":"builder"})),T("search","Search"),T("show","Show"),T("edit","Edit"),T("text","Text"),T("theme","Theme"),T("bible","Bible"),T("check","Check",()=>act("check")),
      h("span",{class:"gap"}),h("button",{type:"button",class:"clk",onclick:(e)=>tip(e.currentTarget,TIPS.timer)},"5:00"),h("span",{class:"gap"}),
      T("media","Media"),T("looks","Looks"),T("screens","Screens"),T("calendar","Calendar"),T("remote","Remote"),T("record","Record"),
      h("span",{class:"sign",id:"sign"},"Standby"),
      h("button",{type:"button",class:"pill",id:"obs",onclick:(e)=>S.issues.includes("obs")?act("check"):tip(e.currentTarget,TIPS.obs)},h("i",{class:"g"}),"OBS"),
      h("button",{type:"button",class:"pill",onclick:(e)=>tip(e.currentTarget,TIPS.cloud)},h("i",{class:"g"}),"Cloud"),
      h("button",{type:"button","aria-label":"Settings",html:ico(ICO.gear),onclick:(e)=>tip(e.currentTarget,TIPS.gear)})),
    h("div",{id:"bar"}));
  if(S.view==="shows"){
    const box=h("input",{id:"vbox",type:"text",autocomplete:"off",spellcheck:"false",placeholder:"Verse: John 3:16","aria-label":"Type a scripture and press Enter",onkeydown:(e)=>{ if(e.key==="Enter"){ e.preventDefault(); addRefs(e.target); } }});
    app.append(h("div",{class:"cols"},
      h("div",{class:"lib"},h("h3",{},"Sunday service"),h("ul",{id:"lib"}),h("div",{class:"vbox"},box,h("p",{id:"vsay"},"Type it, press Enter. Nothing goes on air."))),
      h("div",{class:"mid",id:"mid"}),
      h("div",{class:"right"},h("h3",{},h("i",{class:"dot",id:"pdot"}),"Program"),h("div",{class:"pgrow"},h("div",{class:"stage",id:"prog"}),h("div",{class:"clr",id:"clr"})),h("div",{class:"nx",id:"nx"}),h("h3",{},"Layers on air"),h("div",{class:"lay",id:"lay"}))));
    draws.prog=stage($("#prog"),"stream"); delete draws.pv; delete draws.prog2;
  }else{
    app.append(h("div",{class:"bcols"},
      h("div",{class:"lib"},h("h3",{},"Layers"),h("div",{id:"cards"})),
      h("div",{},h("h3",{},h("i",{class:"dot b"}),"Preview"),h("div",{class:"stage",id:"pv"}),h("div",{id:"set"})),
      h("div",{},h("h3",{},h("i",{class:"dot l"}),"Program"),h("div",{class:"stage",id:"prog2"}),h("div",{id:"takes"}))));
    draws.pv=stage($("#pv"),"stream"); draws.prog2=stage($("#prog2"),"stream"); $("#pv").classList.add("pvb"); delete draws.prog;
  }
}
const pressed=(b)=>b?"true":"false";
function tile(it,c,pp){
  const on=S.air===it.id, nx=!on&&S.sel===it.id&&!pp&&!S.air;
  return h("div",{class:"sl"+(on?" air":S.pv===it.id?" pvw":nx?" next":""),"data-id":it.id,oncontextmenu:pp?null:(e)=>{ e.preventDefault(); slideMenu(it,e.clientX,e.clientY); }},
    h("button",{type:"button",class:"go","data-f":"go"+it.id,disabled:pp&&S.ppDead,"aria-label":(on?"On air: ":"Put on air: ")+nameOf(it),onclick:()=>act("air",{id:it.id,pp:!!pp})},
      h("span",{class:"th"},fullNode(it,0,true)),
      h("span",{class:"st",style:"--c:"+c},it.g||nameOf(it).slice(0,17),it.key?h("em",{},it.key):null,it.tpl?h("em",{title:"Linked to a template"},TPLS[it.tpl].split(" ")[0]):null,it.cue?h("em",{title:"Lighting cue"},"Lights"):null)),
    pp?null:h("button",{type:"button",class:"more","data-f":"m"+it.id,"aria-label":"Menu for "+nameOf(it),onclick:(e)=>{ const r=e.currentTarget.getBoundingClientRect(); slideMenu(it,r.left,r.bottom); }},"\u22ef"));
}
const nameOf=(it)=>it.k==="verse"?it.r:it.k==="name"?it.a:it.k==="points"?"Main points":it.k==="pic"?"Photo":it.k==="text"?it.big:it.g||it.l[0];
function look(){ return {it:air(),step:S.step,look:S.on,frame:S.frame&&!S.down,snow:S.snow&&!S.down,refs:S.refs,msg:S.msg,lights:S.lights,air:!!S.air||(!S.down&&(S.frame||S.snow))}; }
function render(){
  const f=D.activeElement&&D.activeElement.dataset?D.activeElement.dataset.f:null, keep=$("#mid")?$("#mid").scrollTop:0;
  skeleton();
  const v=look(); draws.stream(v); draws.room(v);
  $("#sign").textContent=v.air?"On air":"Standby"; $("#sign").classList.toggle("on",v.air);
  $("#obs i").className=S.issues.includes("obs")?"w":"g"; $("#t-builder").classList.toggle("on",S.view==="builder"); $("#t-looks").classList.toggle("on",S.view==="shows");
  banner();
  if(S.view==="shows"){
    draws.prog(v); $("#pdot").className="dot"+(v.air?" l":"");
    $("#lib").replaceChildren(...S.list.map(p=>p.h?h("li",{class:"h",style:"--c:"+p.c},p.h):h("li",{class:p.s.some(x=>x.id===S.air)?"on":"",style:"--c:"+p.c},h("button",{type:"button","data-f":"lib"+p.id,onclick:()=>{ act("sel",{id:p.s[0].id}); const t=$('.sl[data-id="'+p.s[0].id+'"]'), m=$("#mid"); if(t&&m.scrollHeight>m.clientHeight) m.scrollTo({top:t.offsetTop-m.offsetTop-48,behavior:calm.matches?"auto":"smooth"}); }},h("i",{class:"dot"}),p.t,p.s.some(x=>x.id===S.air)?h("i",{class:"dot"}):null))));
    $("#mid").replaceChildren(...S.list.filter(p=>p.s).flatMap(p=>[h("div",{class:"it"},h("i",{class:"dot",style:"background:"+p.c+";border-radius:2px"}),p.t,h("span",{},p.s.length+(p.s.length===1?" slide":" slides"))),h("div",{class:"grid"},p.s.map(s=>tile(s,p.c)))]));
    $("#mid").scrollTop=keep;
    const C=(k,l,key,can,run)=>h("button",{type:"button","data-f":"c-"+k,id:"c-"+k,class:can?"can":"",onclick:run},l,key?h("small",{},key):null);
    $("#clr").replaceChildren(C("all","Clear everything","F1",v.air||S.refs.length||S.msg,()=>act("f1")),C("slide","Clear slide","F2",!!S.air,()=>act("f2")),C("media","Media","F3",false,(e)=>tip(e.currentTarget,TIPS.media3)),C("props","Props","F4",false,(e)=>tip(e.currentTarget,TIPS.props)),C("audio","Audio","",false,(e)=>tip(e.currentTarget,TIPS.audio)),C("msgs","Messages","F6",!!S.msg,()=>act("f6")),C("ann","Announce","F7",false,(e)=>tip(e.currentTarget,TIPS.announce)));
    fill($("#nx"),h("button",{type:"button",class:"btn",id:"prev","data-f":"prev",onclick:()=>go(-1)},"\u2039 Back"),h("button",{type:"button",class:"btn",id:"next","data-f":"next",onclick:()=>go(1)},"Next \u203a"),S.pv?h("button",{type:"button",class:"btn lamp",id:"takepv","data-f":"takepv",onclick:()=>act("take")},"Take"):null);
    const it=air(), waitsFor=(k)=>it&&it.tpl===k?"live":"ready";
    const row=(k,n,st)=>h("button",{type:"button",id:"l-"+k,"data-f":"l-"+k,class:st==="On air"?"live":st==="Ready"?"ready":"no",onclick:(e)=>k==="frame"||k==="snow"?act("layer",{k}):tip(e.currentTarget,["Scripture list","The verses read so far, at the top right of the stream. F5 empties it, and so does F1."])},h("span",{style:"display:contents",html:ico(st==="On air"||st==="Ready"?ICO.eye:ICO.noeye)}),h("b",{},n),h("span",{},st));
    const st=(k)=>!S[k]?"Off":S.down?"Down since F1":"On air";
    $("#lay").replaceChildren(row("frame","Church frame",st("frame")),row("snow","Snow",st("snow")),row("refs","Scripture list",S.refs.length?"On air":"Ready"));
  }else{
    const sample=slides().find(x=>FIT[x.k]===S.tab)||S.pp[0], sm=Object.assign({},sample,{tpl:S.tab}), pvIt=S.air&&air().tpl===S.tab?air():sm;
    draws.pv({it:pvIt,step:pvIt===air()?S.step:3,look:S.dr,frame:S.frame,snow:S.snow,lights:S.lights}); draws.prog2(v);
    const redraw=()=>draws.pv({it:pvIt,step:pvIt===air()?S.step:3,look:S.dr,frame:S.frame,snow:S.snow,lights:S.lights});
    fill($("#cards"),[["Church frame","Whole screen","#c8a45c"],["Snow",S.snow?"Whole screen":"Off","#9fb6d6"],["Scripture list","Top right","#55A3FF"]].map(([n,t,c])=>h("div",{class:"card",style:"--c:"+c},n,h("small",{},t))),
      h("div",{class:"card open",style:"--c:#EF3E33"},"Template",h("div",{class:"set"},
        h("div",{},h("label",{for:"tplsel"},"Which"),h("select",{id:"tplsel","data-f":"tplsel",onchange:(e)=>act("tab",{k:e.target.value})},Object.entries(TPLS).map(([k,n])=>h("option",{value:k,selected:S.tab===k},n)))),
        h("div",{},h("span",{class:"l"},"Color"),h("div",{id:"swatches",style:"display:flex;gap:8px"},COLORS.map((c,i)=>h("button",{type:"button",class:"sw","data-f":"sw"+i,"aria-label":c[0],title:c[0],"aria-pressed":pressed((S.dr.c[S.tab]||0)===i),style:"--x:"+c[1]+";--y:"+c[2],onclick:()=>act("draft",{c:i})})))),
        h("div",{},h("label",{for:"zz"},"Words"),h("input",{type:"range",id:"zz","data-f":"zz",min:80,max:125,step:5,value:S.dr.z,oninput:(e)=>{ S.dr.z=+e.target.value; redraw(); takes(); },onchange:(e)=>act("draft",{z:+e.target.value})})),
        S.tab==="points"?h("div",{},h("span",{class:"l"},"Box"),h("div",{class:"seg"},[["auto","Auto"],["set","Set"]].map(([k,n])=>h("button",{type:"button","data-f":"bw"+k,"aria-pressed":pressed(S.dr.w===k),onclick:()=>act("draft",{w:k})},n)))):null)));
    fill($("#set"),h("button",{type:"button",class:"feed"+(S.feed?"":" offf"),id:"feed","data-f":"feed",onclick:()=>{ act("feed"); tip($("#feed"),S.feed?["Preview follows ProPresenter","Red here means the feed is live. It is not an error."]:["Only Preview stopped following","Program and OBS didn\u2019t change. To take graphics off the air, press F2 or F1."]); }},S.feed?"\u25cf ProPresenter feed: LIVE":"\u25cb ProPresenter feed: OFF"));
    takes();
  }
  $("#pp").replaceChildren(h("div",{class:"hd"},"ProPresenter 7",h("span",{},S.ppDead?"isn\u2019t answering right now":"a click here goes out through the app too"),h("label",{},h("input",{type:"checkbox",id:"ppdead","data-f":"ppdead",checked:S.ppDead,onchange:(e)=>act("dead",{on:e.target.checked})}),"Pretend it stops answering")),h("div",{class:"grid"},S.pp.map(s=>tile(s,"#7d8b9a",true))));
  if(f){ const e=$('[data-f="'+f+'"]'); if(e&&e!==D.activeElement) e.focus({preventScroll:true}); }
  coach.ring();
}
function takes(){
  const w=waits();
  $("#takes").replaceChildren(
    h("button",{type:"button",id:"take","data-f":"take",class:"take"+(w?" go":""),onclick:()=>act("take")},w?"TAKE TO AIR":"ON AIR"),
    h("div",{class:"nx"},h("button",{type:"button",class:"btn",id:"revert","data-f":"revert",disabled:!w,onclick:()=>act("revert")},"Revert"),h("button",{type:"button",class:"btn",id:"toShows","data-f":"toShows",onclick:()=>act("view",{v:"shows"})},"\u2039 Back to Shows")),
    h("p",{style:"color:var(--mut);margin-top:10px"},w?"Something is waiting. The stream still has the old one.":"What you see here is what is on air."));
}
function banner(){
  const b=$("#bar"), B=(t,id,run,cls)=>h("button",{type:"button",class:"btn"+(cls||""),id,"data-f":id,onclick:run},t);
  if(!S.bar&&S.view==="shows"&&waits()){ b.className="bar"; b.replaceChildren(h("i",{class:"dot w"}),h("b",{},"Something you changed in Builder isn\u2019t on air."),B("Put it on air","b-put",()=>{ S.on=copy(S.dr); act("none"); })); return; }
  b.className=S.bar?"bar":"";
  const X=()=>B("Later","b-x",()=>act("bar",{k:""}));
  b.replaceChildren(...(S.bar==="upd"?[h("i",{class:"dot w"}),h("b",{},"A new version is ready."),"Restart well before the service, or leave it until after.",B("Restart now","b-restart",()=>coach.saw("restart",{})),X()]
    :S.bar==="obs"?[h("i",{class:"dot l"}),h("b",{},"OBS isn\u2019t connected."),B("How to set up OBS","b-obs",()=>act("check"))]
    :S.bar==="pp"?[h("i",{class:"dot w"}),h("b",{},"ProPresenter isn\u2019t answering."),"F1 and F2 still take the graphics down, and Shows goes on as before.",B("Check connection","b-pp",(e)=>tip(e.currentTarget,["Settings, ProPresenter, Status","It says what is wrong. Most often: in ProPresenter\u2019s own settings, under Network, turn Enable Network off and on again."]))]:[]));
}
function readRefs(t){
  const B=[["Genesis","gen|gn"],["Joshua","josh|jos"],["Psalm","psalms|psalm|psa|ps"],["Proverbs","proverbs|prov|pr"],["Isaiah","isa|is"],["Jeremiah","jer"],["Matthew","matt|mt"],["John","john|jn|jhn"],["Romans","rom|ro"],["1 Corinthians","1 ?cor|first corinthians"],["2 Corinthians","2 ?cor|second corinthians"],["Galatians","gal"],["Ephesians","eph"],["Philippians","phil|php"],["Hebrews","heb"],["James","jas"],["1 Peter","1 ?pet|first peter"],["1 John","1 ?jn|1 ?john|first john"]];
  const out=[], bad=[], re=new RegExp("("+B.flatMap(([n,a])=>[n.toLowerCase(),...a.split("|")]).sort((a,b)=>b.length-a.length).join("|")+")\\.?\\s+(\\d+)(?:\\s*[: .]\\s*(\\d+))?","gi");
  let m; while((m=re.exec(t))){ const k=m[1].toLowerCase(), b=B.find(([n,a])=>n.toLowerCase()===k||new RegExp("^(?:"+a+")$").test(k)); if(!b) continue; const r=b[0]+" "+m[2]+":"+(m[3]||1); (VERSES[r]?out:bad).push(r); }
  return {out:[...new Set(out)],bad};
}
function addRefs(box){
  const r=readRefs(box.value), say=$("#vsay");
  if(r.out.length){ box.value=r.bad.join("; "); act("add",{refs:r.out}); say.textContent=r.bad.length?"The practice copy only knows some verses. The real app has the whole Bible.":"Added. Type the next one, or click it to put it up."; }
  else say.textContent=box.value.trim()?(r.bad.length?"The practice copy only knows some verses, such as Romans 8:28 or Psalm 46:10. The real app has them all.":"That isn\u2019t a reference it can read. Try John 14:6."):"Type a reference first, for example John 14:6.";
}

/* ---- menus, hints, the Check window */
let up=null;
function closeUp(){ if(up){ up.remove(); up=null; } }
function place(n,x,y){ D.body.append(n); up=n; const r=n.getBoundingClientRect(); n.style.left=Math.max(8,Math.min(x,innerWidth-r.width-8))+"px"; n.style.top=Math.max(8,Math.min(y,innerHeight-r.height-8))+"px"; }
function tip(a,t){ closeUp(); const r=a.getBoundingClientRect(); place(h("div",{class:"tip",role:"status"},h("b",{},t[0]),t[1]),r.left,r.bottom+8); }
function slideMenu(it,x,y,sub){
  closeUp();
  const again=(s)=>()=>{ slideMenu(it,x,y,s); coach.ring(); };
  const I=(t,run,o)=>h("button",Object.assign({type:"button",role:"menuitem",onclick:run},o||{}),h("span",{},t),o&&o.sub?h("span",{"aria-hidden":"true"},"\u203a"):null), dim=(t,s)=>I(t,(e)=>{ const b=e.currentTarget.getBoundingClientRect(); closeUp(); tip({getBoundingClientRect:()=>b},[t.replace("\u2026",""),TIPS.sample[1]]); },{class:"dim",sub:s}), hr=()=>h("hr");
  const ck=(b)=>b?"\u2713 ":"";
  const m=h("div",{class:"menu",role:"menu","aria-label":"Slide menu"},sub==="tpl"?[I("\u2039 Back",again()),h("div",{class:"hd"},"Goes up in"),I(ck(!it.tpl)+"No template",()=>act("link",{id:it.id,tpl:""}),{id:"m-none"}),Object.entries(TPLS).map(([k,n])=>I(ck(it.tpl===k)+n,()=>FIT[it.k]===k?act("link",{id:it.id,tpl:k}):(closeUp(),toast("There is no place for this slide in \u201c"+n+"\u201d"+(FIT[it.k]?". Use \u201c"+TPLS[FIT[it.k]]+"\u201d.":" here."))),{id:"m-t-"+k,class:FIT[it.k]===k?"":"dim"}))]
    :sub==="cue"?[I("\u2039 Back",again()),h("div",{class:"hd"},"When this slide goes on air"),CUES.map(([n,i])=>I(ck(it.cue===i)+n,()=>act("cue",{id:it.id,n:i}),{id:"m-q-"+i})),hr(),I("No lighting cue",()=>act("cue",{id:it.id,n:0})),dim("Set up a lighting console\u2026")]
    :[I("Put it on air",()=>act("air",{id:it.id})),I("Show it on Preview",()=>act("pv",{id:it.id}),{id:"m-pv"}),hr(),dim("Edit slide\u2026"),dim("Words and chords",1),I("Template",again("tpl"),{sub:1,id:"m-tpl"}),dim("Pictures",1),hr(),I("Lighting cue",again("cue"),{sub:1,id:"m-cue"}),dim("Actions and macros",1),dim("How it comes in",1),hr(),dim("Duplicate"),dim("Use it in Builder, or keep it",1),dim("Skip this slide")]);
  place(m,x,y); const b=$("button",m); b.focus({preventScroll:true});
  m.addEventListener("keydown",(e)=>{ const l=$$("button",m), i=l.indexOf(D.activeElement); if(e.key==="ArrowDown"||e.key==="ArrowUp"){ e.preventDefault(); e.stopPropagation(); l[(i+(e.key==="ArrowDown"?1:l.length-1))%l.length].focus(); } });
}
let dlg=null;
function closeDlg(){ if(dlg){ dlg.remove(); dlg=null; const t=$("#t-check"); if(t) t.focus({preventScroll:true}); } }
function checkUp(stay){
  closeUp(); const open=stay&&dlg; if(dlg) dlg.remove();
  const n=S.issues.length+(S.ppDead?1:0), row=(k,t,p,b,more)=>{ const steps=h("div",{hidden:true,style:"flex-basis:100%"},more); return h("div",{class:"row"},h("i",{class:"dot w"}),h("div",{},h("b",{},t),h("p",{},p)),h("button",{type:"button",class:"btn lamp",id:"fix-"+k,onclick:(e)=>{ if(more){ steps.hidden=false; e.currentTarget.hidden=true; coach.ring(); }else act("fixed",{k}); }},b),more?steps:null); };
  const rows=S.issues.map(k=>k==="obs"?row("obs","OBS isn\u2019t connected","Without it the words don\u2019t reach the stream.","How to set up OBS",[h("ol",{},h("li",{},"In OBS, add a Browser source over the camera."),h("li",{},"Paste ",h("code",{},"http://localhost:7777/output"),", width 1920, height 1080."),h("li",{},"Leave \u201cShutdown source when not visible\u201d off.")),h("button",{type:"button",class:"btn lamp",id:"fix-obs2",style:"margin-top:10px",onclick:()=>act("fixed",{k:"obs"})},"I\u2019ve done that")]):row("pic","A picture isn\u2019t on this computer","\u201cPhoto of the retreat\u201d would go up empty.","Find it\u2026"));
  if(S.ppDead) rows.push(row("pp","ProPresenter isn\u2019t answering","Its slides don\u2019t come through. Shows doesn\u2019t need it.","It answers again"));
  const fine=["The other items of the playlist"].concat(S.ppDead?[]:["ProPresenter answers"],["The screens are going out","F1 and F2 work from anywhere"]).concat(S.issues.includes("obs")?[]:["OBS is connected"]);
  const box=h("div",{class:"dlg",role:"dialog","aria-modal":"true","aria-label":"Check before the service"},h("h2",{},"Check before the service"),h("p",{},n?n+(n===1?" thing":" things")+" to look at":"Everything is ready."),rows,h("div",{},h("b",{},"Fine"),h("p",{style:"color:var(--mut)"},fine.join(". ")+".")),h("div",{class:"end"},h("button",{type:"button",class:"btn lamp",id:"chkDone",onclick:()=>{ closeDlg(); coach.saw("checked",{}); render(); }},"Done")));
  dlg=h("div",{class:"veil",onclick:(e)=>{ if(e.target===dlg){ closeDlg(); render(); } }},box); D.body.append(dlg); if(!open||!$("button.lamp",box).id) $("button",box).focus({preventScroll:true}); else $("button",box).focus({preventScroll:true});
}
let toastT=0;
function toast(t,a){ const o=$(".toast"); if(o) o.remove(); clearTimeout(toastT); if(!t) return; D.body.append(h("div",{class:"toast",role:"status"},t,a?h("button",{type:"button",class:"btn",id:"putback",onclick:()=>{ toast(); a[1](); }},a[0]):null)); toastT=setTimeout(()=>toast(),a?14000:4200); }
D.addEventListener("pointerdown",(e)=>{ if(up&&!up.contains(e.target)) closeUp(); },true);
