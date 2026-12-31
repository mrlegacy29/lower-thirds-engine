/* ---- the lessons */
const at=(id)=>'.sl[data-id="'+id+'"] .go', want=(id,say)=>(t,d)=>t==="air"?d.id===id||say:false;
const LESSONS=[
 {t:"Put a slide on air",go(){},steps:[
  {say:"Click the slide that says <b>Welcome</b>, and watch both pictures.",ring:at("w1"),ok:want("w1","That works too, but this lesson starts with Welcome. Click it."),show:[["click",at("w1")]],why:"It was live at once. There is no second button to press. This slide has no template, so on the stream it fills the screen and hides the camera. The frame stays over it."},
  {say:"Now click <b>Verse 1</b> of the opening song.",ring:at("s1"),ok:want("s1","Close. Click Verse 1 of the opening song."),show:[["click",at("s1")]],why:"This one is linked to the template \u201cSong words\u201d. On the stream it sits in the plate and the camera is back. In the room it is still full screen. One click did both."}]},
 {t:"Go to the next slide and back",go(){ ACTS.air({id:"s1"}); },steps:[
  {say:"Press <b>\u2192</b> on the keyboard, or <b>Next</b> by the slides.",ring:"#next",ok:(t,d)=>t==="air"?d.by===1||"Clicking a slide works. This time use \u2192 or Next.":false,show:[["click","#next"]],why:"At the end of a song it goes on into the next item of the playlist by itself."},
  {say:"Go back one with <b>\u2190</b>, or <b>Back</b>.",ring:"#prev",ok:(t,d)=>t==="air"?d.by===-1||"Use \u2190 or Back for this one.":false,show:[["click","#prev"]],why:"Space does the same as \u2192."},
  {say:"The band jumps to the chorus. Press the letter under that slide, <b>C</b>, or click it.",ring:at("s2"),ok:want("s2","That isn\u2019t the chorus. Press C."),show:[["key","c"]],why:"Every part of a song has its own key: V for a verse, C for the chorus, B for the bridge."}]},
 {t:"Take the words down: F2 or F1?",go(){ S.snow=true; ACTS.air({id:"ps23"}); ACTS.air({id:"jn316"}); },steps:[
  {say:"The reading is over. Take the words down with <b>F2</b>, or click <b>Clear slide</b>.",ring:"#c-slide",ok:(t)=>t==="f2"||(t==="f1"?"That was F1. The frame, the snow and the list of verses went too. Press \u201cPut them back\u201d, click John 3:16, and try F2.":false),show:[["key","F2"]],why:"Only the words left. The frame, the snow and the list of verses are still there, and you see the camera."},
  {say:"Put <b>John 3:16</b> up again.",ring:at("jn316"),ok:want("jn316","Click John 3:16."),show:[["click",at("jn316")]],why:"Good. Now the other key."},
  {say:"Press <b>F1</b>, or click <b>Clear everything</b>, and look at what else goes.",ring:"#c-all",ok:(t)=>t==="f1"||(t==="f2"?"That was F2 again. Press F1 this time.":false),show:[["key","F1"]],why:"F1 takes everything: the words, the frame, the snow, the list of verses, and the sound. It is for the end of the service."},
  {say:"Get the frame and the snow back: click <b>Church frame</b> under On air now.",ring:"#l-frame",ok:(t,d)=>t==="back"||(t==="layer"&&!S.down)||(t==="air"?"The next slide brings them back as well. That\u2019s fine too. Press \u201cStart again\u201d if you want to try the switch.":false),show:[["click","#l-frame"]],why:"The next slide you click would have brought them back too."}]},
 {t:"Add a scripture in seconds",go(){},steps:[
  {say:"The pastor adds a verse. In the box at the foot of the playlist type <b>John 14:6</b> and press <b>Enter</b>.",ring:"#vbox",ok:(t)=>t==="add"||(t==="air"?"That put a slide on air. Type the verse in the box first.":false),show:[["type","#vbox","John 14:6"]],why:"It is in the playlist and nothing went on air. Short forms work, and several at once: ps 46:10; rom 5:8."},
  {say:"When the pastor gets to it, click the slide.",ring:()=>S.list.filter(p=>/^pv\d/.test(p.id||"")).map(p=>at(p.s[0].id)).join(",")||"#vbox",ok:(t,d)=>t==="air"?/^v\d/.test(d.id)||"Click the verse you just added.":false,show:[["click",()=>at((S.list.find(p=>/^pv\d/.test(p.id||""))||{s:[{id:"jn316"}]}).s[0].id)]],why:"You typed it once and never opened the Bible window. New verses go in the template that is picked in Bible (Ctrl+B), so pick your scripture plate there once."}]},
 {t:"Put a photo inside the plate",go(){},steps:[
  {say:"Click the <b>photo of the retreat</b>.",ring:at("pic"),ok:want("pic","Click the photo, at the foot of the slides."),show:[["click",at("pic")]],why:"It covers the whole stream. Nobody online can see the pastor now. That\u2019s right for a full-screen moment, and wrong for this one."},
  {say:"Take it down again with <b>F2</b>.",ring:"#c-slide",ok:(t)=>t==="f2"||(t==="f1"?"F1 took the frame too. The next slide brings it back. Press \u201cStart again\u201d.":false),show:[["key","F2"]],why:"Now link it to a template."},
  {say:"Right-click the photo, or press <b>\u22ef</b> under it. Choose <b>Template</b>, then <b>Picture plate</b>.",ring:()=>$("#m-t-pict")?"#m-t-pict":$("#m-tpl")?"#m-tpl":'.sl[data-id="pic"] .go',ok:(t,d)=>t==="link"?(d.id==="pic"&&d.tpl==="pict")||"Not that one. Open the menu on the photo and choose Picture plate.":false,show:[["menu","pic"],["click","#m-tpl"],["click","#m-t-pict"]],why:"The slide has a small mark now. You do this once, before the service."},
  {say:"Click the photo again.",ring:at("pic"),ok:want("pic","Click the photo."),show:[["click",at("pic")]],why:"It comes up inside the plate, and the camera stays. Videos and book pages work the same way."}]},
 {t:"A list that grows point by point",go(){},steps:[
  {say:"Click the slide with the <b>three points</b>.",ring:at("pts"),ok:want("pts","Click the slide called Main points."),show:[["click",at("pts")]],why:"Only the first point is up, and the box is just big enough for it."},
  {say:"The pastor goes on to the second point. Press <b>\u2192</b>, or <b>Next</b>.",ring:"#next",ok:(t)=>t==="step"||(t==="air"?"That left the list. Click Main points, then press \u2192.":false),show:[["click","#next"]],why:"The point came in, and the box grew with it."},
  {say:"And the third.",ring:"#next",ok:(t)=>t==="step"||(t==="air"?"That left the list. Click Main points and go on from there.":false),show:[["click","#next"]],why:"In Builder, \u201cWidth is\u201d and \u201cHeight is\u201d can each be Auto or Set. Auto follows the words. Set keeps the size you gave it."}]},
 {t:"Change the design in Builder",go(){ ACTS.air({id:"jn316"}); },steps:[
  {say:"A verse is on air. Open <b>Builder</b>, beside Shows at the top left.",ring:"#t-builder",ok:(t)=>t==="view"&&S.view==="builder",show:[["click","#t-builder"]],why:"The verse is still on air. Opening Builder changes nothing for the people watching."},
  {say:"Pick <b>another color</b> for the plate.",ring:"#swatches",ok:(t,d)=>t==="draft"&&d.c!=null&&waits(),show:[["click","#swatches button:nth-child(2)"]],why:"Preview has the new color. Program and the stream still have the old one. This is where people think it\u2019s broken. It isn\u2019t."},
  {say:"Press <b>TAKE TO AIR</b>.",ring:"#take",ok:(t)=>t==="take"||(t==="view"?"You left with the change still waiting. Shows says so at the top. Press \u201cPut it on air\u201d there, or go back.":false),show:[["click","#take"]],why:"Now everybody sees it. Every verse linked to this template has the new color too. For one slide only, use \u201cEdit slide\u2026\u201d in Shows."},
  {say:"Go back with <b>Shows</b>, at the top left.",ring:"#t-shows",ok:(t)=>t==="view"&&S.view==="shows",show:[["click","#t-shows"]],why:"You run the service from Shows. Builder is for designing."}]},
 {t:"Lights that follow the words",go(){ ACTS.air({id:"s1"}); },steps:[
  {say:"Right-click the <b>chorus</b>, or press <b>\u22ef</b> under it. Choose <b>Lighting cue</b>, then <b>Blue wash</b>.",ring:()=>$("#m-q-2")?"#m-q-2":$("#m-cue")?"#m-cue":at("s2"),ok:(t,d)=>t==="cue"?(d.id==="s2"&&d.n>0)||"Set it on the chorus.":false,show:[["menu","s2"],["click","#m-cue"],["click","#m-q-2"]],why:"The cue is on the slide now. In the real app you see the cues of your own console here."},
  {say:"Click the <b>chorus</b> and watch the room.",ring:at("s2"),ok:want("s2","Click the chorus."),show:[["click",at("s2")]],why:"The words and the lights changed with one click. The console is set up once, under Remote, Equipment."}]},
 {t:"Snow that stays up",go(){},steps:[
  {say:"Under On air now, switch <b>Snow</b> on.",ring:"#l-snow",ok:(t,d)=>t==="layer"&&d.k==="snow"&&S.snow,show:[["click","#l-snow"]],why:"It falls over the camera at once, and it doesn\u2019t need a slide."},
  {say:"Put <b>Verse 1</b> up.",ring:at("s1"),ok:want("s1","Click Verse 1 of the opening song."),show:[["click",at("s1")]],why:"The words come up. The snow never stopped."},
  {say:"Now <b>F2</b>.",ring:"#c-slide",ok:(t)=>t==="f2"||(t==="f1"?"F1 takes the snow down. The next slide brings it back. Then try F2.":false),show:[["key","F2"]],why:"The words left, and the snow is still falling. You switch it off here, or with F1."}]},
 {t:"ProPresenter and Shows together",go(){ ACTS.air({id:"s1"}); },steps:[
  {say:"Below the app is a small ProPresenter. Click <b>Romans 8:28</b> there.",ring:"#pp "+at("pp1"),ok:want("pp1","Click Romans 8:28 in ProPresenter, at the foot of the page."),show:[["click","#pp "+at("pp1")]],why:"ProPresenter moved last, so its slide is on air. It went in your scripture plate, like your own verses."},
  {say:"Now click <b>John 3:16</b> in Shows.",ring:"#mid "+at("jn316"),ok:want("jn316","Click John 3:16 in Shows."),show:[["click","#mid "+at("jn316")]],why:"Shows moved last. You never have to clear one before you use the other, so ProPresenter is a safe spare."}]},
 {t:"Check before the service",go(){ S.issues=["obs","pic"]; S.bar="obs"; },steps:[
  {say:"It\u2019s half an hour before the service. Click <b>Check</b> in the toolbar.",ring:"#t-check",ok:(t)=>t==="check",show:[["click","#t-check"]],why:"It looked at everything, and changed nothing on air."},
  {say:"See to both things it found.",ring:"#fix-obs2,#fix-obs,#fix-pic",ok:(t)=>t==="fixed"&&!S.issues.length,show:[["click","#fix-obs"],["click","#fix-obs2"],["click","#fix-pic"]],why:"Each line goes away as soon as it is put right."},
  {say:"Press <b>Done</b>.",ring:"#chkDone",ok:(t)=>t==="checked",show:[["click","#chkDone"]],why:"Make this a habit. It takes a minute, and it finds what you would otherwise find out live."}]}
];
const QUIZ=[
 {q:"The pastor reads John 3:16, but Psalm 23 is up. What do you do?",go(){ ACTS.air({id:"ps23"}); },a:[["Click John 3:16",1,"The right one takes the place of the wrong one. No empty moment.",()=>act("air",{id:"jn316"})],["Press F1, then click John 3:16",0,"Everyone saw the frame and everything else disappear first.",()=>act("f1")],["Press F2, then look for it",0,"That leaves an empty moment. Click the right slide straight away.",()=>act("f2")]]},
 {q:"The pastor starts to pray. The verse should go, and the frame should stay.",go(){ S.snow=true; ACTS.air({id:"jn316"}); },a:[["F1",0,"That took the frame and the snow with it.",()=>act("f1")],["F2",1,"Only the words left.",()=>act("f2")],["Close the app",0,"What OBS shows would stay up, and you couldn\u2019t take it down.",null]]},
 {q:"The service is over. Nothing should be left on any screen.",go(){ S.snow=true; ACTS.air({id:"s2"}); },a:[["F2",0,"The frame and the snow are still up.",()=>act("f2")],["F1",1,"Everything is off, and ProPresenter is cleared with it.",()=>act("f1")],["Take the next slide",0,"That puts something new up.",()=>go(1)]]},
 {q:"You changed the plate to burgundy in Builder, but the stream still shows navy.",go(){ ACTS.air({id:"jn316"}); S.view="builder"; S.dr.c.verse=1; },a:[["Restart the app",0,"Nothing is broken. The change is waiting for you, and a restart would take the graphics off.",null],["Pick the color again",0,"Preview already has it. It is only waiting.",null],["Press TAKE TO AIR",1,"Preview is yours. Program is everybody\u2019s. Take moves it over.",()=>act("take")]]},
 {q:"You hit F1 by mistake. The frame is gone in the middle of the sermon.",go(){ S.refs=[]; S.down=true; },a:[["Click Church frame under On air now",1,"It is back at once. The button that pops up after F1 does the same.",()=>act("back")],["Build the look again in Builder",0,"It was never lost, only taken down.",null],["Restart the app",0,"Slower, and not needed.",null]]},
 {q:"The service has started, and a bar says a new version is ready.",go(){ S.bar="upd"; ACTS.air({id:"s1"}); },a:[["Press Restart now, it\u2019s quick",0,"What OBS shows stays, but you can\u2019t change it, and a projector, NDI and Syphon stop until the app is back.",null],["Leave it until after the service",1,"It never forces you. If you forget, it is there the next time the app opens.",()=>act("bar",{k:""})],["Close the app and open it later",0,"The same, only longer: nothing can be changed in between.",null]]},
 {q:"Slides change here, but no words show in OBS. The OBS light is amber.",go(){ S.issues=["obs"]; S.bar="obs"; ACTS.air({id:"s1"}); },a:[["Press TAKE TO AIR a few more times",0,"Program is right already. OBS isn\u2019t looking at it.",null],["Click the light and do what it says",1,"It knows whether the source is missing, or whether the scene on air is one without the graphics.",()=>act("check")],["Change the address in OBS",0,"The address never changes. It is always http://localhost:7777/output.",null]]},
 {q:"ProPresenter stops answering in the middle of a song.",go(){ S.ppDead=true; S.bar="pp"; ACTS.air({id:"s1"}); },a:[["Go on from Shows",1,"Shows doesn\u2019t need it. When there is a quiet moment: Settings, ProPresenter, Status.",()=>go(1)],["Press F1 and wait",0,"The screens would be empty for no reason.",()=>act("f1")],["Restart both programs",0,"Not in the middle of a song. What is on air stays up without ProPresenter.",null]]}
];
const coach=(()=>{
  let mode="learn", n=0, i=0, why="", bad=false, over=false, picked=-1, run=0, right=0; const done=new Set(store.get("done",[])), box=$("#coach");
  const L=()=>LESSONS[n], step=()=>mode==="learn"&&!over?L().steps[i]:null;
  function begin(k,m){ if(m) mode=m; n=k; store.set("at",{mode,n}); i=0; why=""; bad=false; over=false; picked=-1; run++; built=""; S=fresh(); closeUp(); if(dlg){ dlg.remove(); dlg=null; } toast(); (mode==="learn"?LESSONS:QUIZ)[n].go(); if(mode==="quiz"&&n===0) right=0; paint(); render(); reveal(); }
  // brings what the step is about into sight inside the app, without moving the page
  function reveal(){ const s=step(), m=$("#mid"), r=s&&sel(s.ring), t=r&&m&&$$(r,m)[0]; if(!t||m.scrollHeight<=m.clientHeight+4) return; const a=t.getBoundingClientRect(), b=m.getBoundingClientRect(); if(a.top<b.top+44||a.bottom>b.bottom-8) m.scrollTop+=a.top-b.top-90; }
  const sel=(r)=>typeof r==="function"?r():r;
  function ring(){ $$(".ring").forEach(e=>e.classList.remove("ring")); const s=step(), r=s&&sel(s.ring); if(r) $$(r).slice(0,3).forEach(e=>e.classList.add("ring")); }
  function saw(t,d){
    if(t==="restart"&&mode==="learn") return toast("In a service that would take the graphics down.");
    const s=step(); if(!s) return;
    const r=s.ok(t,d);
    if(r===true){ why=s.why; bad=false; i++; if(i>=L().steps.length){ over=true; done.add(n); store.set("done",[...done]); } paint(); ring(); setTimeout(reveal,60); }
    else if(typeof r==="string"){ why=r; bad=true; paint(); ring(); }
  }
  function paint(){
    const q=mode==="quiz", list=q?QUIZ:LESSONS, end=n===list.length-1;
    const seg=h("div",{class:"seg"},[["learn","Lessons"],["quiz","What would you press?"]].map(([k,t])=>h("button",{type:"button","aria-pressed":mode===k?"true":"false",onclick:()=>begin(0,k)},t)));
    const top=h("div",{class:"top"},seg,q?null:h("select",{"aria-label":"Choose a lesson",onchange:(e)=>begin(+e.target.value)},LESSONS.map((l,k)=>h("option",{value:k,selected:k===n},(done.has(k)?"\u2713 ":"")+l.t))),q?h("b",{style:"margin-left:auto;font-size:15px"},(n+1)+" of "+list.length):null);
    const W=why?h("div",{class:"why"+(bad?" bad":"")},why):null;
    if(q){
      const Q=QUIZ[n], ok=picked>=0&&Q.a[picked][1];
      fill(box,top,h("h2",{},Q.q),h("div",{class:"quiz"},Q.a.map((a,k)=>h("button",{type:"button",class:k===picked?(a[1]?"r":"x"):"",disabled:!!ok&&k!==picked,onclick:()=>{ if(ok) return; if(picked>=0) reset(); if(picked<0&&a[1]) right++; picked=k; why=a[2]; bad=!a[1]; if(a[3]) a[3](); paint(); }},a[0]))),W||"",
        h("div",{class:"foot"},picked>=0&&!ok?h("span",{},"Try another one."):null,ok&&!end?h("button",{type:"button",class:"btn lamp",onclick:()=>begin(n+1)},"Next question"):null,ok&&end?h("b",{},"You got "+right+" of "+QUIZ.length+" right the first time."):null,ok&&end?h("button",{type:"button",class:"btn lamp",onclick:()=>begin(0)},"Again from the start"):null));
      return;
    }
    const s=step();
    fill(box,top,W||"",s?h("p",{class:"say",html:s.say}):h("p",{class:"say"},end?"That was the last lesson. Try \u201cWhat would you press?\u201d next, then do the same with the samples in the real app.":"Done. You can keep trying things here, or go on."),
      h("div",{class:"foot"},s?h("button",{type:"button",class:"btn lamp",id:"showme",onclick:show},"Show me"):h("button",{type:"button",class:"btn lamp",id:"nextl",onclick:()=>end?begin(0,"quiz"):begin(n+1)},end?"What would you press?":"Next lesson"),h("button",{type:"button",class:"btn",onclick:()=>begin(n)},"Start again"),s?h("span",{style:"margin-left:auto;font-size:14px"},"Step "+(i+1)+" of "+L().steps.length):null));
  }
  function reset(){ const w=why; built=""; S=fresh(); toast(); if(dlg){ dlg.remove(); dlg=null; } QUIZ[n].go(); render(); why=w; }
  async function show(){
    const s=step(), my=run; if(!s||$(".ptr")) return;
    const p=h("div",{class:"ptr",html:ico(ICO.ptr)}); p.style.transform="translate("+innerWidth/2+"px,"+innerHeight/2+"px)"; D.body.append(p);
    const to=async(e)=>{ let r=e.getBoundingClientRect(); const ph=innerWidth<=760; if(r.top<(ph?140:64)||r.bottom>innerHeight-(ph?innerHeight*.45:8)){ e.scrollIntoView({block:"center",behavior:calm.matches?"auto":"smooth"}); await later(calm.matches?60:480); r=e.getBoundingClientRect(); } p.style.transform="translate("+(r.left+Math.min(r.width*.5,70))+"px,"+(r.top+r.height*.5)+"px)"; await later(calm.matches?80:720); p.classList.add("hit"); await later(170); p.classList.remove("hit"); };
    try{ for(const [k,a,b] of s.show){
      if(my!==run) break; let e=k==="key"?null:k==="menu"?$('.sl[data-id="'+a+'"] .more'):$(sel(a));
      if(k==="key"){ e=$({F1:"#c-all",F2:"#c-slide",c:at("s2")}[a]); if(e) await to(e); if(my===run) key(a); }
      else if(e){ await to(e); if(my!==run) break; if(k==="type"){ e.focus({preventScroll:true}); e.value=""; for(const c of b){ e.value+=c; await later(55); } await later(250); if(my===run) addRefs(e); } else e.click(); }
      await later(420);
    } }finally{ p.remove(); }
  }
  return {begin,ring,saw,paint,state:()=>({mode,n}),set:(m,k)=>begin(Math.min(k||0,(m==="quiz"?QUIZ:LESSONS).length-1),m==="quiz"?"quiz":"learn")};
})();

/* ---- keys */
function key(k){
  const m={F1:()=>act("f1"),F2:()=>act("f2"),F5:()=>act("f5"),F6:()=>act("f6"),F3:()=>act("none"),F4:()=>act("none"),F7:()=>act("none"),ArrowRight:()=>go(1),ArrowLeft:()=>go(-1)," ":()=>go(1)}[k];
  if(m){ m(); return true; }
  if(/^[a-z0-9]$/i.test(k)&&S.view==="shows"){ const x=slides().find(s=>s.key===k.toUpperCase()); if(x){ act("air",{id:x.id}); return true; } }
  return false;
}
/* F1, F2 and F5 belong to the app wherever they are pressed. While the Practice page is open in it and its window is in front,
   the app hands them on to this page and leaves the real screens alone. On the other pages they are the real keys: the list for
   the day of the service says "F1, so nothing is left on a screen". The app also says whether something is on air. */
let lastF={k:"",at:0}, airT=0; const again=(k)=>{ const t=Date.now(), y=lastF.k===k&&t-lastF.at<350; lastF={k,at:t}; return y; };
function airNote(on,k){
  const n=$("#note"); if(!n) return; if(on!=null) n.dataset.air=on?"1":""; clearTimeout(airT);
  const live=n.dataset.air==="1"; n.classList.toggle("live",live); n.classList.toggle("hit",!!(k&&live));
  const here=!APP||page==="practice";
  n.textContent=!here?(live?"Your real screens are on air. On this page F1 and F2 clear them.":""):k&&live?k+" went to the practice copy. To clear your real screens, close the tutorial first.":live?"Your real screens are on air. Nothing you do here touches them.":"A practice copy. Nothing here reaches your real screens.";
  if(k&&live) airT=setTimeout(()=>airNote(),6000);
}
if(APP) addEventListener("message",(e)=>{ const m=e.source===parent&&e.data; if(!m||m.lte!==1) return; if("air" in m) airNote(!!m.air);
  if(/^F[125]$/.test(m.key||"")){ if(!again(m.key)&&page==="practice"&&!dlg) key(m.key); airNote(null,m.key); } });
D.addEventListener("keydown",(e)=>{
  if(e.key==="Escape"){ if(up) return closeUp(); if(dlg){ closeDlg(); render(); } else tell({esc:1}); return; }
  if(APP&&/^F[125]$/.test(e.key)){ e.preventDefault(); if(e.repeat||again(e.key)) return; if(page!=="practice") return tell({key:e.key}); airNote(null,e.key); }
  if(dlg&&e.key==="Tab"){ const l=$$("button:not([hidden]),a,input",dlg).filter(x=>x.offsetParent), a=l[0], z=l[l.length-1]; if(e.shiftKey&&D.activeElement===a){ e.preventDefault(); z.focus(); } else if(!e.shiftKey&&D.activeElement===z){ e.preventDefault(); a.focus(); } return; }
  if($("#v-practice").hidden||dlg) return;
  const t=e.target, typing=t.matches&&t.matches("input[type=text],textarea,select"), fkey=/^F[1-7]$/.test(e.key);
  if((e.ctrlKey||e.metaKey)&&e.key==="Enter"){ if(S.view==="builder"||S.pv){ e.preventDefault(); act("take"); } return; }
  if(e.ctrlKey||e.metaKey||e.altKey) return;
  if(!fkey&&(typing||(t.matches&&t.matches("input"))||(e.key===" "&&t.matches&&t.matches("button,a")&&!t.matches(".go")))) return;
  if(up&&/^Arrow/.test(e.key)) return;
  if(key(e.key)) e.preventDefault();
});
