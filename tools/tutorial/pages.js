/* ---- the other pages */
function dontPage(){
  const it=LIST.flatMap(p=>p.s||[]).find(x=>x.id==="jn316"), v={it,step:0,look:look0(),frame:true,snow:true,refs:["Psalm 23:1","John 3:16"],lights:1,air:true};
  stage($("#pA"),"stream")(v); stage($("#pB"),"stream")(Object.assign({},v,{it:null})); stage($("#pC"),"stream")(Object.assign({},v,{it:null,frame:false,snow:false,refs:[],air:false}));
  $("#donts").replaceChildren(...DONTS.flatMap(([t,l])=>[h("h3",{class:"sec"},t),h("ul",{class:"dont"},l.map(([a,b,c,d])=>h("li",{},h("div",{class:"no"},h("b",{},h("span",{html:ico(ICO.cross),style:"display:contents"}),a),h("p",{},b)),h("div",{class:"yes"},h("b",{},h("span",{html:ico(ICO.tick),style:"display:contents"}),c),h("p",{},d)))))]));
}
function toggles(l,on,multi){ const bs=l.map((t,i)=>h("button",{type:"button",class:"btn","aria-pressed":"false",onclick:()=>{ if(multi) bs[i].setAttribute("aria-pressed",bs[i].getAttribute("aria-pressed")==="true"?"false":"true"); else bs.forEach((b,k)=>b.setAttribute("aria-pressed",k===i?"true":"false")); on(i,bs.map(b=>b.getAttribute("aria-pressed")==="true")); }},t)); return bs; }
function fxPage(){
  const all=LIST.flatMap(p=>p.s||[]), get=(id)=>copy(all.find(x=>x.id===id)), base=(o)=>Object.assign({step:0,look:look0(),frame:true,snow:false,refs:[],lights:1},o);
  const card=(t,p,body,where)=>h("section",{},h("h4",{},t),h("p",{},p),body,h("p",{class:"where"},where));
  const out=[];
  { // transitions
    const box=h("div",{class:"demo"}), A=[get("s1"),Object.assign(get("s2"),{bg:"dawn"})]; let i=0, busy=0; box.append(fullNode(A[0],0));
    const play=(k)=>{
      if(busy) return; const old=box.lastElementChild, nu=fullNode(A[i=1-i],0), ms=calm.matches?1:1100, o={duration:ms,easing:"cubic-bezier(.45,.05,.25,1)",fill:"both"}, extra=[]; busy=1; let an;
      const over=(n,l)=>{ const s=h("div",{style:"position:absolute;inset:0;pointer-events:none;"+n}); l.append(s); extra.push(s); return s; };
      if(k===0){ box.prepend(nu); old.style.transformOrigin="0 50%"; old.style.backfaceVisibility="hidden"; over("background:linear-gradient(90deg,#0009,#0000 45%,#0006)",old).animate([{opacity:0},{opacity:1}],o); an=old.animate([{transform:"rotateY(0deg) skewY(0deg)"},{transform:"rotateY(-52deg) skewY(-2deg)",offset:.55},{transform:"rotateY(-92deg) skewY(0deg)"}],o); }
      else if(k===1){ box.append(nu); an=nu.animate([{opacity:0},{opacity:1}],o); }
      else if(k===2){ box.append(nu); old.animate([{transform:"translateX(0) rotateY(0)"},{transform:"translateX(-50%) rotateY(-90deg) translateX(-50%)"}],o); an=nu.animate([{transform:"translateX(50%) rotateY(90deg) translateX(50%)"},{transform:"translateX(0) rotateY(0)"}],o); }
      else if(k===3){ const N=8; for(let s=0;s<N;s++){ const c=fullNode(A[i],0), l=100/N*s, r=100-100/N*(s+1); box.append(c); extra.push(c); c.animate([{clipPath:"inset(0 "+(100-l)+"% 0 "+l+"%)"},{clipPath:"inset(0 "+(r-.2)+"% 0 "+l+"%)"}],Object.assign({},o,{duration:ms*.6,delay:ms*.05*s})); } an=box.animate([{opacity:1},{opacity:1}],{duration:ms}); }
      else { box.append(nu); const b=over("width:26%;inset:0 auto 0 0;background:linear-gradient(90deg,#fff0,#ffe9b8cc 60%,#fff0)",box); b.animate([{transform:"translateX(-60%)"},{transform:"translateX(360%)"}],o); an=nu.animate([{clipPath:"inset(0 100% 0 0)"},{clipPath:"inset(0 0% 0 0)"}],o); }
      an.finished.catch(()=>{}).then(()=>{ if(k===3) box.append(nu); extra.forEach(x=>x.remove()); old.remove(); busy=0; });
    };
    out.push(card("Turn the page between slides","About 160 transitions in groups, with a whole group of page turns. A song, or a single slide, can have its own.",h("div",{},box,h("div",{class:"ctl"},["Page turn","Dissolve","Cube","Strips","Sweep of light"].map((t,i)=>h("button",{type:"button",class:"btn",onclick:()=>play(i)},t)))),"Where: the button over the slides that says \u201cDissolve, 0.4s\u201d."));
  }
  { // a list that grows
    const el=h("div",{class:"demo stage"}), draw=stage(el,"stream"), it=get("pts"); let n=1; const L=look0(), go2=()=>draw(base({it,step:n,look:L}));
    const w=toggles(["Box: Auto","Box: Set"],(i)=>{ L.w=i?"set":"auto"; go2(); }); w[0].setAttribute("aria-pressed","true"); go2();
    out.push(card("A box that grows with the list","Points come in one after another. On Auto the box is always as big as what is in it. On Set it keeps the size you gave it.",h("div",{},el,h("div",{class:"ctl"},h("button",{type:"button",class:"btn lamp",onclick:()=>{ n=n>2?1:n+1; go2(); }},"Next point"),h("button",{type:"button",class:"btn",onclick:()=>{ n=Math.max(1,n-1); go2(); }},"Back"),w)),"Where: right-click a slide, How it comes in, Words come in. The size: Builder, \u201cWidth is\u201d and \u201cHeight is\u201d."));
  }
  { // name looks
    const el=h("div",{class:"demo stage"}), draw=stage(el,"stream"), it=get("n1"); let c=0; const inp=h("input",{type:"text",value:"First Last | Senior Pastor","aria-label":"Name and title",maxlength:60});
    const go2=(again)=>{ const [a,b]=inp.value.split("|"); it.a=(a||"").trim()||"First Last"; it.b=(b||"").trim(); it.id="n"+(again?++uid:"1"); draw(base({it,look:{c:{name:c},z:100}})); const p=$$(".pl",el).pop(); if(p&&!again){ $("b",p).textContent=it.a; $("span",p).textContent=it.b; } };
    inp.addEventListener("input",()=>go2()); const b=toggles(["Navy and gold","Burgundy","Charcoal","Forest"],(i)=>{ c=i; go2(true); }); b[0].setAttribute("aria-pressed","true"); go2();
    out.push(card("Names in seconds","Write First Last | Title and it goes in the name plate. The app has 16 name looks: solid, gradient, moving, or words only.",h("div",{},el,h("div",{style:"margin-top:10px"},inp),h("div",{class:"ctl"},b)),"Where: right-click a slide, Template, Name looks."));
  }
  { // the frame in other colors
    const el=h("div",{class:"demo stage"}), draw=stage(el,"stream"), made=[PIC.frame]; let cur=0;
    // the dark blue of it turns into c, each shade by its own light; the gold stays
    const dyed=(c)=>new Promise((ok)=>{ const i=new Image(); i.onerror=()=>ok(PIC.frame); i.onload=()=>{ try{ const v=document.createElement("canvas"), g=v.getContext("2d"); v.width=i.naturalWidth; v.height=i.naturalHeight; g.drawImage(i,0,0); const o=g.getImageData(0,0,v.width,v.height), d=o.data, to=[1,3,5].map(k=>parseInt(c.slice(k,k+2),16)); for(let k=0;k<d.length;k+=4) if(d[k+2]>=d[k]&&d[k]<140){ const y=Math.min(1.6,(d[k]*.3+d[k+1]*.59+d[k+2]*.11+4)/30); for(let j=0;j<3;j++) d[k+j]=Math.min(255,to[j]*y); } g.putImageData(o,0,0); ok(v.toDataURL()); }catch(e){ ok(PIC.frame); } }; i.src=PIC.frame; });
    const go2=async()=>{ const n=cur; draw(base({it:get("jn316"),look:{c:{verse:n},z:100}})); if(!made[n]) made[n]=await dyed(COLORS[n][1]); if(n===cur) $(".fr",el).src=made[n]; };
    const b=toggles(COLORS.map(c=>c[0]),(i)=>{ cur=i; go2(); }); b[0].setAttribute("aria-pressed","true"); go2();
    out.push(card("Any frame, in your colors","Click a color in a frame and choose what it turns into. Its plates go along. You can also pull its sides, bend them, round the corners, give it a bevel, or turn it. What you make is kept in the Media bin, and the first one stays as it was.",h("div",{},el,h("div",{class:"ctl"},b)),"Where: right-click it in Builder or on a slide you edit, Change its colors\u2026"));
  }
  { // moving overlays
    const el=h("div",{class:"demo stage"}), draw=stage(el,"stream"), box=h("div"); draw(base({it:get("s1")})); el.insertBefore(box,$(".plates",el)); const K=["snow","rain","flies","haze"], ns=K.map(k=>{ const n=h("div",{class:"fall "+k+" off"},h("i")); el.insertBefore(n,$(".plates",el)); return n; });
    const b=toggles(["Snow","Rain","Fireflies","Haze"],(i,on)=>ns.forEach((n,k)=>n.classList.toggle("off",!on[k])),true); b[0].click(); box.remove();
    out.push(card("Weather over the camera","Moving overlays that stay up while slides come and go. Put several up at once.",h("div",{},el,h("div",{class:"ctl"},b)),"Where: Builder, Add a layer, Motion overlay. After that it has a switch in Looks."));
  }
  { // motions
    const el=h("div",{class:"demo stage"}), draw=stage(el,"stream"); draw(base({it:get("jn316")})); const pl=$(".plates",el), k=$(".pl",pl); k.classList.remove("up"); const ws=[0,1,2,3,4].map(()=>h("div",{class:"mvw"})); pl.append(ws[0]); ws.forEach((w,i)=>{ if(i) ws[i-1].append(w); w.style.transformOrigin="50% 92%"; }); ws[4].append(k); pl.style.overflow="visible";
    const b=toggles(["Pulse","Sway","Float","Glow","Shine"],(i,on)=>ws.forEach((w,x)=>w.classList.toggle("mv"+x,on[x])),true); b[4].click();
    out.push(card("Several motions at once","Pick as many as you like. Each keeps its own speed and strength. A little goes a long way.",h("div",{},el,h("div",{class:"ctl"},b)),"Where: Builder, a layer, Motion, Continuous motion."));
  }
  { // small camera
    const el=h("div",{class:"demo stage"}), draw=stage(el,"room"); el.replaceChildren(); const f=fullNode(get("pts"),0,true); f.style.cssText+=";position:absolute;inset:0;width:100%;height:100%;transition:padding .5s"; const cam=h("div",{class:"camw lights1",html:camera()}); el.append(f,cam); let s=0, side=1;
    const go2=()=>{ const w=[40,34,46][s], r=[16/9,4/3,2.35][s], hh=w/r*16/9; cam.style.width=w+"%"; cam.style.height=hh+"%"; cam.style.top=(50-hh/2)+"%"; cam.style.left=side?(96-w)+"%":"4%"; f.style.padding=side?"5cqw "+(w+6)+"cqw 5cqw 4cqw":"5cqw 4cqw 5cqw "+(w+6)+"cqw"; $("b",f).style.fontSize="3.700cqw"; $("ol",f).style.fontSize="2.800cqw"; };
    const b=toggles(["16:9","4:3","Extra wide"],(i)=>{ s=i; go2(); }); b[0].setAttribute("aria-pressed","true"); go2();
    out.push(card("The camera small, beside the slide","The slide fills the stream and the camera sits in a frame of its own that matches.",h("div",{},el,h("div",{class:"ctl"},b,h("button",{type:"button",class:"btn",onclick:()=>{ side=1-side; go2(); }},"Other side"))),"Where: Builder, Add a layer, + Small camera\u2026"));
  }
  { // notes
    const ta=h("textarea",{rows:5,"aria-label":"Sermon notes"}), found=h("div",{class:"found"}), btn=h("button",{type:"button",class:"btn lamp",style:"margin-top:10px"},"Add them all"); ta.value="Opening: read Ps 23. God works all things for good (Rom 8:28), so be strong, Josh 1:9. Close with Phil 4:13 and prayer.";
    const look2=()=>{ const r=readRefs(ta.value).out; found.replaceChildren(...(r.length?r.map(x=>h("span",{},x)):["No references in there yet."])); btn.disabled=!r.length; btn.textContent=r.length===1?"Add it":"Add all "+r.length; return r; };
    ta.addEventListener("input",look2); btn.onclick=()=>{ const r=look2(); found.replaceChildren(h("span",{},r.length+" slides are in the playlist, in this order. Nothing went on air.")); }; look2();
    out.push(card("Paste the sermon notes","The app finds every reference in them and makes the slides. Change the text and see.",h("div",{},ta,found,btn),"Where: the box at the foot of a playlist."));
  }
  { // a message
    const el=h("div",{class:"demo stage"}), draw=stage(el,"stream"), inp=h("input",{type:"text",value:"Child 214","aria-label":"What goes in the blank",maxlength:40}); let on=false; const btn=h("button",{type:"button",class:"btn lamp"},"Show it"), go2=()=>{ draw(base({it:get("s2"),msg:on?"Parent of "+(inp.value.trim()||"\u2026")+", please come to the nursery":""})); btn.textContent=on?"Take it down":"Show it"; };
    inp.addEventListener("input",go2); btn.onclick=()=>{ on=!on; go2(); }; go2();
    out.push(card("Call a parent without a new slide","Write the message once with a blank: Parent of {child}, please come to the nursery. Then only fill in the blank.",h("div",{},el,h("div",{style:"margin-top:10px"},inp),h("div",{class:"ctl"},btn)),"Where: the Messages tab, at the right. F6 takes it down."));
  }
  $("#fx").replaceChildren(...out);
  $("#more").replaceChildren(...MORE.map(([a,b,c])=>h("li",{},h("b",{},a),h("span",{},b),h("em",{},c))));
}
function servicePage(){
  const on=new Set(store.get("ticks",[]));
  $("#chk").replaceChildren(...CHECKS.map(([t,l],i)=>h("div",{},h("h3",{},t),l.map((x,k)=>{ const id=i+"-"+k; return h("label",{},h("input",{type:"checkbox",id:"k"+id,checked:on.has(id),onchange:(e)=>{ e.target.checked?on.add(id):on.delete(id); store.set("ticks",[...on]); }}),h("span",{},x)); }))));
  $("#chkClear").onclick=()=>{ on.clear(); store.set("ticks",[]); $$("#chk input").forEach(x=>x.checked=false); };
  $("#keys").replaceChildren(...KEYS.map(([k,t])=>h("li",{},h("kbd",{},k),h("span",{},t))));
}
const PAGES={practice:0,how:0,dont:dontPage,features:fxPage,service:servicePage}, made={};
let page="";
function open(p){
  if(!(p in PAGES)) p="practice"; if(p===page) return; const first=!page; page=p; closeUp(); toast(); if(dlg){ dlg.remove(); dlg=null; }
  for(const k in PAGES) $("#v-"+k).hidden=k!==p;
  $$("nav a").forEach(a=>a.getAttribute("href")==="#"+p?a.setAttribute("aria-current","page"):a.removeAttribute("aria-current"));
  if(PAGES[p]&&!made[p]){ made[p]=1; PAGES[p](); }
  tell({page}); airNote();
  if(!first) scrollTo(0,0);
}
$$("[data-fire]").forEach(b=>b.addEventListener("click",()=>{ const f=$("#flow"); f.classList.remove("fire"); $$(".src",f).forEach(x=>x.classList.toggle("pick",x.id===b.dataset.fire)); void f.offsetWidth; f.classList.add("fire"); clearTimeout(f._t); f._t=setTimeout(()=>f.classList.remove("fire"),4200); }));
function start(was){
  was=was||store.get("at")||{}; D.documentElement.classList.toggle("in-app",!!APP); if(!APP) $("#keysay").hidden=false; if(!KEEPS) $("#ticksay").textContent="Tick things off as you go. The ticks are gone when this page closes.";
  draws.stream=stage($("#oStream"),"stream"); draws.room=stage($("#oRoom"),"room");
  coach.set(was.mode,was.n); open((location.hash||"").slice(1)||(APP&&APP.page)||was.page||"practice");
  addEventListener("hashchange",()=>open(location.hash.slice(1)));
}
const hot=window.claude&&window.claude.hot;
if(hot&&hot.snapshot) hot.snapshot(()=>Object.assign({page},coach.state()));
if(hot&&hot.ready) hot.ready(start); else start(hot&&hot.data);
tell({ready:1});
}
