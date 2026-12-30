const {JSDOM}=require('jsdom');
const { settings, done: setDone, clicks } = require('./_settings');
const html=require('fs').readFileSync(require('path').join(__dirname,'..','lt.html'),'utf8');
const errors=[];
let slideText="",slideActive=true;
const dom=new JSDOM(html,{url:'http://localhost:7777/',runScripts:"dangerously",pretendToBeVisual:true,
  beforeParse(w){
    w.ResizeObserver=class{observe(){}};
    w.EventSource=class{constructor(){setTimeout(()=>this.onopen&&this.onopen(),5);}close(){}};
    w.requestAnimationFrame=(c)=>setTimeout(c,0); w.confirm=()=>true; w.prompt=()=>"Test Look"; w.alert=()=>{};
    w.fetch=(u)=>{const url=String(u);
      if(/layers/.test(url))return Promise.resolve({ok:true,json:()=>Promise.resolve({slide:slideActive})});
      if(/slide/.test(url))return Promise.resolve({ok:true,json:()=>Promise.resolve({current:{text:slideText}})});
      return Promise.resolve({ok:true,json:()=>Promise.resolve({})});};
    w.console.error=(...a)=>errors.push('ERR:'+a.join(' '));
    w.Element.prototype.animate=function(){return {cancel(){},finished:Promise.resolve()};};
  }});
const W=dom.window,D=W.document;
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const click=(n)=>n&&n.dispatchEvent(new W.MouseEvent('click',{bubbles:true}));
const root=()=>D.getElementById('console-root');
const vbtn=(v)=>[...D.querySelectorAll('#viewSwitch button')].find(b=>b.dataset.view===v);
const tiles=()=>[...D.querySelectorAll('#shLooks .sh-look')];
const tileByName=(nm)=>tiles().find(t=>t.querySelector('.nm')&&t.querySelector('.nm').textContent===nm);
// Shows, with its Looks tab open; clicks there only load a look, Take sends it
const looksTab=async()=>{ click(vbtn('shows')); await sleep(20); if(!D.getElementById('shLooks')){ click(D.getElementById('shLooksBtn')); await sleep(20); } };
const clickTo=async(re)=>{ clicks(W,re.test('Preview')); await sleep(20); };
const btnByText=(re)=>[...D.querySelectorAll('#panels button')].find(b=>re.test(b.textContent));
let pass=0,fail=0; const ok=(n,c)=>{console.log((c?'PASS':'**FAIL**')+'  '+n);c?pass++:fail++;};

(async()=>{
  await sleep(360);

  /* ---- the view switch sits top left, right after the name, the same in every view ---- */
  { const kids=[...D.querySelector('.apphead').children];
    ok('the view switch is first in the header after the name', kids[0].classList.contains('brand')&&kids[1].id==='viewSwitch');
    ok('...and only once', D.querySelectorAll('#viewSwitch').length===1&&[...D.querySelectorAll('#viewSwitch button')].map(b=>b.dataset.view).join()==='builder,shows'); }

  /* ---- view switching toggles the right classes ---- */
  click(vbtn('shows')); await sleep(20);
  ok('Shows opens over the builder', root().classList.contains('shows-v')&&!!D.querySelector('#shTop'));
  click(vbtn('builder')); await sleep(20);
  ok('Builder puts it away again', !root().classList.contains('shows-v'));
  ok('the removed views leave nothing behind', !root().classList.contains('op')&&!D.querySelector('#opLooks,#opLookGrid,[data-view="showcaller"],[data-view="simple"]'));

  /* ---- empty state + persistent Blank tile ---- */
  await looksTab(); await clickTo(/^Preview$/);
  ok('Blank/Clear tile always present', !!tileByName('Blank / Clear'));
  ok('empty-state hint shows when no saved looks', /No saved looks yet/.test((D.querySelector('#shLooks .sh-empty')||{}).textContent||''));
  click([...D.querySelectorAll('#shLooks .sh-empty button')].find(b=>/Ready-made frames/.test(b.textContent))); await sleep(60);
  ok('...and its button goes to them in Builder', !root().classList.contains('shows-v')&&!!D.querySelector('#lkFr[aria-selected="true"]'));

  /* ---- save a look in Builder, see it as a tile in Shows ---- */
  click(vbtn('builder')); await sleep(10);
  click(D.getElementById('lkLooks')); await sleep(10); const saveBtn=D.getElementById('lkSave');
  ok('found "Save Preview as a look" button', !!saveBtn);
  click(saveBtn); await sleep(20);
  // in-page naming dialog (Electron has no window.prompt)
  {
    const ask=D.querySelector('.lt-ask');
    ok('naming dialog opened', !!ask);
    if(ask){ const i=ask.querySelector('input');
      if(i){ i.value='Test Look'; i.dispatchEvent(new W.Event('input',{bubbles:true})); }
      const okb=ask.querySelector('[data-ask="ok"]'); if(okb)click(okb); }
  }
  for(let i=0;i<60&&!D.querySelector('#lkShelf .sh-look');i++) await sleep(50);      // Builder's row of looks is drawn a moment after a save
  await looksTab();
  ok('saved look appears as a tile in Shows', !!tileByName('Test Look'));

  /* ---- tapping a look loads it into Preview (tile selected) ---- */
  const b0=errors.length, prog0=W.localStorage.getItem('pplt.program.v2');
  click(tileByName('Test Look')); await sleep(20);
  ok('tapped look is marked as the one on Preview', tileByName('Test Look').classList.contains('on')&&/On Preview/.test(tileByName('Test Look').textContent));
  ok('...and is not on air yet: clicks go to Preview', W.localStorage.getItem('pplt.program.v2')===prog0&&!tileByName('Test Look').classList.contains('live'));
  const pvCount=D.querySelectorAll('#pv-scaler .lt-el').length;
  ok('preview shows the look\'s elements', pvCount>0);

  /* ---- TAKE sends preview to program ---- */
  const before=W.localStorage.getItem('pplt.program.v2');
  click(D.getElementById('btnTrans')); await sleep(20);
  // `|| pvCount>0` used to be here, but pvCount>0 is ASSERTED TRUE five lines above, so the
  // whole condition was unconditionally true. This is the only assertion in the repo covering
  // TAKE persistence — and if the program is never written to localStorage, an OBS browser
  // source that reloads after a TAKE boots to the PREVIOUS look (lt.html reads LS_PROGRAM at
  // startup). That is lost-graphics-on-air, so it has to be able to fail.
  ok('TAKE updates program (persisted)', W.localStorage.getItem('pplt.program.v2')!==before);
  ok('no errors loading/taking a look', errors.length===b0);
  await sleep(120);
  ok('the look taken is marked On air', tileByName('Test Look').classList.contains('live')&&/On air/.test(tileByName('Test Look').textContent));

  /* ---- Blank tile clears the screen ---- */
  click(tileByName('Blank / Clear')); await sleep(20);
  ok('Blank tile empties the preview', D.querySelectorAll('#pv-scaler .lt-el').length===0);
  ok('Blank tile is marked as on Preview, and the look still up stays marked On air', tileByName('Blank / Clear').classList.contains('on')&&tileByName('Test Look').classList.contains('live'));
  /* ---- with clicks set to On air, one tap is the whole job ---- */
  await clickTo(/^On air$/); { const p=W.localStorage.getItem('pplt.program.v2');
    click(tileByName('Blank / Clear')); await sleep(150);
    ok('one tap puts a look on air', W.localStorage.getItem('pplt.program.v2')!==p&&/Taken, empty/.test(tileByName('Blank / Clear').textContent)&&!tileByName('Blank / Clear').classList.contains('live')&&!tileByName('Test Look').classList.contains('live'),tileByName('Blank / Clear').textContent);
    click(tileByName('Test Look')); await sleep(150);
    ok('...and the next tap puts the next one up', tileByName('Test Look').classList.contains('live')&&D.querySelectorAll('#shLooks .sh-look.live').length===1);      // (Builder's own row of looks marks the same one, once it has been drawn)
    ok('...in Builder\'s row of looks too, if it is there', [...D.querySelectorAll('#lkShelf .sh-look')].every(b=>b.classList.contains('live')===(b.querySelector('.nm').textContent==='Test Look'))); }
  await clickTo(/^Preview$/); click(tileByName('Blank / Clear')); await sleep(20);

  /* ---- ON AIR status reflects the live PROGRAM slide (real PP feed) ---- */
  settings(W,'pp'); const ip=D.querySelector('input[placeholder="192.168.1.100"]');
  ip.value='127.0.0.1'; ip.dispatchEvent(new W.Event('input',{bubbles:true}));
  click([...D.querySelectorAll('#pfPage button')].find(b=>/Connect/.test(b.textContent))); setDone(W);
  slideText="John 3:16"; slideActive=true; await sleep(420);
  const air=D.getElementById('opAir');
  ok('ON AIR lights when a verse is live on program', air.classList.contains('live') && D.getElementById('opAirTxt').textContent==='ON AIR');
  ok('slide text mirrored into the header', /John 3:16/.test(D.getElementById('opSlideTxt').textContent||''));
  slideText=""; slideActive=false; await sleep(420);
  // the sign says what Program says (1.88.0): a cleared slide leaves the list of scriptures up, and that is on air
  ok('the slide is cleared, the scripture list is still up: ON AIR', air.classList.contains('live') && /\(clear\)/.test(D.getElementById('opSlideTxt').textContent));
  click([...D.querySelectorAll('#logoBtns button')].find(b=>/Clear scripture list/.test(b.textContent))); await sleep(120);
  ok('returns to STANDBY once that is cleared too, its tile with it', ![...D.querySelectorAll('#logoBtns .ltile')].some(n=>/ON AIR/.test(n.textContent)) && !air.classList.contains('live') && D.getElementById('opAirTxt').textContent==='STANDBY');

  /* ---- clock is ticking ---- */
  ok('clock renders HH:MM:SS', /^\d\d:\d\d:\d\d$/.test(D.getElementById('opClock').textContent||''));

  /* ---------- the Preview-feed sample buttons must actually DO something ----------
     Reported from the app: "I used the sample names and clear button and it didn't do
     anything." Both were real:
       - SAMPLEN carried only body/rawText, but a Name element reads data.name/data.title
         (nameFor/titleFor), so "Sample name" fed data nothing could render — dead button.
       - SAMPLE1 was John 3:16, which is ALSO the Scripture element's factory placeholder,
         so on a fresh look "Sample verse" replaced the text with itself.
     final_check2 already clicked all five of these, but only asserted nothing THREW —
     "clicked without an error" is not "did something". These assert the effect. */
  {
    const pvTxt = () => [...D.querySelectorAll('#pv-scaler .lt-el')]
      .filter(e => e.style.opacity !== '0').map(e => e.textContent).join(' ');

    // The Blank tile was loaded above ("Blank tile empties the preview"), so there is
    // nothing on stage to render into. Put a real look back first, or these assert against
    // an intentionally empty preview and fail for the wrong reason.
    click(tileByName('Test Look')); await sleep(60);
    ok('a look is loaded before the sample-feed checks',
       D.querySelectorAll('#pv-scaler .lt-el').length > 0);

    click(D.getElementById('simV1')); await sleep(60);
    ok('Sample verse visibly changes the preview', /Psalm 23:1/.test(pvTxt()));
    // Scoped to the VERSE elements, excluding the scripture reference list. The list is a
    // running record and legitimately still holds "John 3:16" as a chip from the live feed
    // earlier in this suite — it survives clears it cannot attribute to Clear All, which is
    // the whole point of isListClear. Reading the entire stage made this assertion depend on
    // the list having been wiped, so it started failing the moment the list stopped being
    // thrown away on an ambiguous clear. What it MEANS is "the sample verse replaced the
    // factory placeholder in the scripture element".
    const verseTxt = () => [...D.querySelectorAll('#pv-scaler .lt-el')]
      .filter(e => e.style.opacity !== '0' && !e.querySelector('.h-items'))
      .map(e => e.textContent).join(' ');
    ok('...and is NOT the factory placeholder verse', !/John 3:16/.test(verseTxt()));

    click(D.getElementById('simV2')); await sleep(60);
    ok('Verse 2 swaps the live verse', /Romans 8:28/.test(pvTxt()));

    click(D.getElementById('simClear')); await sleep(60);
    ok('Clear removes the live verse', !/Romans 8:28/.test(pvTxt()));

    // No Name element in this look, so the button must say so rather than sit silent.
    click(D.getElementById('simName')); await sleep(40);
    ok('Sample name reports when no Name element can show it',
       /Add a Name element/i.test(D.getElementById('simName').textContent || ''));
    await sleep(1400);   // let flash() restore the label before later assertions

    // ...and with a Name element present it must actually RENDER the sample. Asserting on
    // "Pastor Mike Reynolds" would be worthless here — that is the element's own factory
    // placeholder, so it shows up whether or not the sample data works. SAMPLEN uses a
    // distinct name precisely so this assertion can tell the difference.
    // Adding a layer is a BUILDER action — this suite has been driving Shows,
    // where the Layers panel is not the surface being rendered. Switch back first, or the
    // element is added to a preview nothing is showing.
    const vs = D.getElementById('viewSwitch');
    const bBtn = vs && [...vs.querySelectorAll('button')].find(b => b.dataset.view === 'builder');
    if (bBtn) { click(bBtn); await sleep(150); }
    ok('switched to builder view for the layer test',
       !D.getElementById('console-root').classList.contains('shows-v'));

    const addName = [...D.querySelectorAll('button')].find(b => /name\s*\/\s*title/i.test(b.textContent));
    ok('builder offers a Name/title element', !!addName);
    if (addName) {
      click(addName); await sleep(150);

      // A new element defaults to source=manual, and a manual element IGNORES live data by
      // design (manualContent returns its own content). So the button correctly declines
      // here — assert that, then flip it to Live and assert the sample actually lands.
      click(D.getElementById('simName')); await sleep(40);
      ok('Sample name says the Name element is on Manual',
         /Set Name source to Live/i.test(D.getElementById('simName').textContent || ''));
      await sleep(1400);

      const liveSeg = [...D.querySelectorAll('button')]
        .find(b => /^Live\b/i.test((b.textContent || '').trim()) && !/ProPresenter feed/i.test(b.textContent));
      ok('the Name element has a Live source option', !!liveSeg);
      if (liveSeg) {
        click(liveSeg); await sleep(150);
        click(D.getElementById('simName')); await sleep(150);
        // Scope to the Name element's OWN nodes. Matching against the whole preview would
        // also match SAMPLEN.body, which carries the same words — the assertion would then
        // pass even with name/title stripped, i.e. with the original bug still present.
        const nm = D.querySelector('#pv-scaler .n-name');
        const ti = D.querySelector('#pv-scaler .n-title');
        ok('Sample name renders into the LIVE Name element itself',
           !!nm && /Dr\. Sarah Whitfield/.test(nm.textContent || ''));
        ok('...including the role title', !!ti && /Guest Speaker/.test(ti.textContent || ''));
        await sleep(1400);
      }
    }
  }

  // (the no-host latch and flash()-stickiness checks live in console_controls_test.js —
  // they need a FRESH boot, and by this point this suite has already added a live Name
  // element and configured a host, so both would assert against the wrong state)

  /* ---- pack looks: the tile doesn't repeat the folder name ---- */
  // "Christmas - Framed - Candlelight" in a folder named "Christmas" reads "Framed - Candlelight",
  // under the heading "Christmas" and with the full name on hover. A look whose name only happens to
  // contain a dash, or starts with another word, keeps its whole name.
  {
    const cfg={elements:[]};
    const d2=new JSDOM(html,{url:'http://localhost:7777/',runScripts:"dangerously",pretendToBeVisual:true,
      beforeParse(w){
        w.ResizeObserver=class{observe(){}};
        w.EventSource=class{constructor(){}close(){}};
        w.requestAnimationFrame=(c)=>setTimeout(c,0); w.confirm=()=>true; w.alert=()=>{};
        w.fetch=()=>Promise.resolve({ok:true,json:()=>Promise.resolve({})});
        w.console.error=(...a)=>errors.push('ERR(packs):'+a.join(' '));
        w.Element.prototype.animate=function(){return {cancel(){},finished:Promise.resolve()};};
        w.localStorage.setItem('pplt.presets.v2',JSON.stringify({folders:[
          {id:'f1',name:'Christmas',items:[
            {id:'a',name:'Christmas - Framed - Candlelight (Christmas Eve)',config:cfg},
            {id:'b',name:'Christmas Eve - Welcome',config:cfg},
            {id:'c',name:'Christmas',config:cfg}]},
          {id:'f2',name:'Sunday',items:[{id:'d',name:'Pastor - Name only',config:cfg}]}]}));
      }});
    await sleep(360);
    const D2=d2.window.document;
    click([...D2.querySelectorAll('#viewSwitch button')].find(b=>b.dataset.view==='shows')); await sleep(30);
    click(D2.getElementById('shLooksBtn')); await sleep(30);
    const t2=[...D2.querySelectorAll('#shLooks .sh-look:not(.blank)')];
    const nm=(t)=>t.querySelector('.nm').textContent, sub=(t)=>t.closest('.lg').previousElementSibling.querySelector('.nm').textContent;
    ok('pack look tile drops the repeated folder name', !!t2[0] && nm(t2[0])==='Framed - Candlelight (Christmas Eve)' && sub(t2[0])==='Christmas');
    ok('...and keeps the full name on hover', !!t2[0] && t2[0].title.split('\n')[0]==='Christmas - Framed - Candlelight (Christmas Eve)');
    ok('a name that only starts with a longer word keeps its whole name', !!t2[1] && nm(t2[1])==='Christmas Eve - Welcome');
    ok('a name that is just the folder name stays', !!t2[2] && nm(t2[2])==='Christmas');
    ok('another folder\'s names are untouched', !!t2[3] && nm(t2[3])==='Pastor - Name only' && sub(t2[3])==='Sunday');
    d2.window.close();
  }

  ok('no runtime errors during the looks workflow', errors.length===0);
  console.log('\nOPERATOR RESULT  pass='+pass+'  fail='+fail+'  ERRORS='+(errors.length?errors.slice(0,5).join(' | '):'NONE'));
  process.exit(fail||errors.length?1:0);
})();
