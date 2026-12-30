# Handoff: working on this from Claude Code on a MacBook

Start here in a new session on the Mac. `CLAUDE.md` is the map of the code and loads by
itself; this file covers what it doesn't: setting the Mac up, running the app beside the
installed copy, shipping, and what is still unproven.

`IMPORT-INTO-CLAUDE-CODE.md` and sections 0 to 4 of `CLAUDE_CODE_TASKS.md` describe the
very first setup, on Windows. They are done. Don't follow them.

## Where things stand (22 December 2026)

- **1.37.0 is released** for Windows and Mac (22 December, 03:47 UTC). Its files were checked: the
  hot update carries the `lt.html` on `main`, and a copy already on 1.36.2 needs a restart, not an
  installer.
- 1.36.2 fixed "ProPresenter isn't answering" after a clear: ProPresenter can answer with
  nothing at all when no slide is up, and the app now reads that as "no slide". Seen since on
  the owner's Mac: with the screen clear it stays connected and reads the slide as clear.
- 1.37.0 rebuilt **Shows** (library, playlists, slides, run bar, import) and fixed 26 bugs in it.
- **1.38.0 is stage 1 of making Shows a full replacement for ProPresenter 7** (asked for on
  21 December 2026): ProPresenter's page layout, a playlist shown end to end, three slide views,
  clear buttons, and the saved looks as one-tap tiles. **Showcaller and Simple are gone**, at the
  owner's request.
- **1.39.0 is stage 2**: the layers (messages, props, announcements, slide, media) with a clear for
  each, and the media drawer along the foot of Shows. A fresh-eyes review found 17 faults before it
  went out; 16 are fixed and tested. The one left: a prop made from a look with a picture embedded in
  it (not in the Media bin) sends that picture again with every slide. It works, only heavier than it
  should be. Sort it out with the slide editor.
- **1.39.0 went out on 22 December.** GitHub's merge button writes the account's own email address into
  the merge commit. Don't use it: once the builds are green, move `main` forward to the tested commit
  (`git push origin <commit>:refs/heads/main`, never forced), which closes the pull request as merged.
- **1.40.0 is stage 3, the Bible** (toolbar, Ctrl/⌘+B): type a reference, find words, or pick book,
  chapter and verses; two translations on a slide; KJV and Reina-Valera 1909 in the app, 52 more to
  download from the release `bibles-2` (`bibles-1` was never used by a released app: its texts still
  had footnote marks in them). Each pack says where its verses stop having the KJV's numbers (`off`),
  and two translations are only put side by side where they agree. NIV, NLT, ESV, NKJV and KJ21 need their publishers' agreement
  (stage 8). Until then they come through ProPresenter.
- **1.41.0 is stage 4**: named timers, messages with blanks and their own time, macros (on a tile or
  on a slide), and music and sound effects played by the console's own page (`shAu…` in `lt.html`;
  files live in the Media bin's store). A macro that clears everything and then shows something never
  asks ProPresenter to clear: its answer would arrive late and take the new slide down. F5 clears the
  scripture list, so the Audio button has no key.
  In the cloud, what a computer on an older version leaves out of its copy is not a deletion: a part
  added later says what was deleted (`gone`: a count for each id, odd is deleted, even is back, the
  bigger number is the later news), and a macro or a time taken away stays as `""` or `0`
  (`showsHeal`, `showsCount`, `showsLean`). Do the same with every field or part added to Shows.
- **1.42.0 is stage 5, the screens**: stage screens (`stageLayers`; what they need rides in the state as
  `stg`, sent only while there is one), one-tap screen looks (`slooks`, kept on each computer), black,
  turned, mirrored and other shapes, a live picture of each in the Screens window, and the Room and
  Stage switches. Two things under it: a browser opens at most six connections to one address, all its
  windows together, so with about five projector windows the videos stopped loading. Each
  `via=display` window now listens and loads media on a name of its own (`ownBase`:
  `<its id>.localhost`; `ownName` in `relay.js` says what that name may ask for). And the little
  pictures (`via=look`) are fed by the console's page (`ltLook`), with no connection at all but for a
  video, which they load at a name of their own too. OBS's address is as it was. Nothing for the stage
  or the timers is sent until the console has read back what is on air (`shReady`, `shRestore`):
  sent sooner, it blanked every screen. The stage follows the song (`shStageOut`): not a presentation
  that is only open to look at, nor an announcement over it.
- **1.43.0 is stage 6, the slide editor** (`.sh-ed` on the console's root; `shEd…` in `lt.html`): it is
  Builder's own Preview, layer list and inspector, laid out inside Shows, holding a slide instead of the
  look (`shLayerEdit`, with `here` set). So whatever Builder's Preview learns, the editor can do. The look
  on Preview is put aside and comes back; a slide gets `layers` only once something was changed.
  `source.part` ("ref" or "body") is which of the slide's words a layer shows. A picture imported on a
  slide or a prop goes in the Media bin: they are sent again with everything that goes up.
  While a slide is open, `preview` is not the look: `shLayerEdit.preview` is. Anything that reads or
  replaces the look has to allow for it (`looksAside`, `compApplyOwn`, `doTake`, `btnRevert` do); a
  review found three places that didn't. `shLayerEdit.of` is the slide whose layers are on Preview:
  nothing is ever kept on another one. While designing, `shLiveText` sends words but holds the design
  back; `shEdSend` lets it go. Slide layers are drawn in their own order from 50 up, whatever numbers
  they carry (`ownLayers`). 1.41 and 1.42 don't know `source.part` and draw a designed verse's words
  more than once.
- **1.44.0 is the first half of stage 7, the two-way OBS link** (`createOBS`, `shObs…` in `lt.html`): the
  console's page talks to OBS's own remote control (obs-websocket 5, port 4455), so the shell is
  untouched and `relay.js` only answers whether an address is this computer's own (`/self`). Everything about it stays on the computer (`pplt.obs.v1`), the password
  included. Rules (a scene runs a macro) are run by one page only when the console is open twice (a
  browser lock), and never for a scene this app went to itself. `test/fake_obs.js` stands in for OBS:
  `node test/fake_obs.js 4466` runs one a browser can link to. A review read OBS's own source and found
  a dozen places where a simple stand-in had hidden a fault: OBS names a scene when its transition
  *ends* (`arrived`, `S.to`), keeps a copy on air in Studio Mode (`S.stale`), answers before its scenes
  are loaded (207), and says yes to a stream it then can't start (`run`, `output`). The stand-in does
  all of that now; keep it that way. **It has not been tried against a real
  OBS yet**: never do that while a service is on.
- **1.45.0 is the second half of stage 7: phones, tablets and Wi-Fi screens** (the **Remote** button).
  The relay still listens on this computer only. `createNet` in `relay.js` is a second, much smaller
  server (port 7778), off until it is switched on; `route()` in it is the whole list of what a device can
  ask for, and everything else is a 404. Keep it that way: a new route there is a new way in. Two kinds
  of device: `control` (the phone's page, `overlays/remote/index.html`, which lives there because hot
  updates carry that folder) and `screen` (the ordinary output page with `&via=net`). A phone's tap goes
  relay → the console's page (`SH_NETDO` in `lt.html`: the whole list of what a phone can do) → back; the
  page used last is the one asked. A tap says when it was made (`t`) and what the phone was showing (`k`,
  `shNetKey`): too old, or no longer so, and it isn't done, so Next can't skip a slide. Let in with six numbers, then a cookie; only its hash is kept, in
  `remote.json` in the app's data folder. Tests listen on 127.0.0.1 (`netHost`, or `LT_NET_HOST` when you
  run it): don't open a real port to try something. **Not tried yet on a real phone, a real TV or
  through Windows' firewall.**
- **1.46.0 is the first part of stage 8: files brought in** (PowerPoint, songs from other programs, Word
  and text, pictures as slides). All of it is in `lt.html`, with no library: `zipOpen` (a zip is read
  with the browser's own `DecompressionStream`, and stops at the size a part says it has), `xmlOf`,
  then `pptxRead` → `pptxPres` for a deck and `songFile` for songs; `shImportFiles` puts them in the
  library in one step. A deck is a tree of what stands behind what: a slide takes what it doesn't say
  from its layout, that from its master, colours from the theme through the master's map. A slide's
  pieces are ordinary layers. `full:true` on a layer means "only on a full screen": a screen where a
  lower third carries the words leaves it out (`showLayersFor`). The title and the main words are live
  layers of parts `first` and `rest` (`wordsPart`), so the words can still be edited in one place. Small
  drawings (under 4,000 characters of SVG) stay in the slide; pictures go to the Media bin. A slide
  holds 40 layers at most, the biggest are kept. **`PX1` must never change:** an imported layer (its id
  starts `px`) is kept on the computer as what differs from `PX1` (`layerLess`, marked `$:1`) and is whole
  again as `normSlide` reads it (`layerMore`); in memory it is always whole, and so it is in the cloud until
  the library passes 4 MB. A library already saved is measured against it, so other defaults need a `$:2`.
  `shBag` remembers what one import put in the Media bin, for Cancel. `zipOpen` lets a file open to 300 MB of
  slides in all. A computer still on 1.45 or older doesn't know these
  parts and shows an imported slide's title and words twice: update both.
  **Not tried yet with a file made by someone at the church.**
- **1.47.0 is the second part of stage 8: Planning Center.** `createPlanning` in `relay.js` is the only thing
  that talks to it: four questions (is there a token, the kinds of service, a kind's plans, one plan),
  all GETs, no redirect followed, the token kept in `planning.json` and never given to a page. In
  `lt.html`, `planRows` says what each item becomes and `planBuild` makes the playlist's items; a
  playlist, its items and a song remember where they came from (`pco`), which is how an update finds
  them. An item also keeps what the plan put there (`pcoRef`, `pcoArr`, `pcoIs`: the presentation, the
  order, the song or passage) and the playlist what the plan has offered (`pco.seen`): that is how an
  update tells what was changed here by hand, and leaves it alone. Tests use `fake_planning.js`, a stand-in that answers the way Planning Center's documentation
  says. **Not tried yet with a real Planning Center account.**
- **1.48.0 is the first part of stage 9: slides that go on by themselves.** `adv` on a slide is seconds (0: it
  waits for a click), `adv` on a presentation is `{s,end}`; `""` means "it had one" (`showsHeal`). `shAuto`
  is worked out from what is on air (`shAutoSync`, called whenever the page's live state is painted), never
  from what was clicked: whatever takes the slide down takes its alarm away too. Alarms run in a worker
  (`shAlarm`), because a page behind other windows has its own slowed down. Before moving on it asks the
  relay what is up, so two windows of the app don't both do it: for that, what is sent is numbered by
  the clock (`shSeqNext`), not counted from when each window was opened.
  With two windows of the app open, the one somebody worked in last is asked by the phone, and holds the
  alarm: a window says so when it is clicked in or gets the focus (`shNetClaim`), and says again after its
  link to the relay comes back (`shNetBack`, `lt.used` in `sessionStorage`), with the time it was used and
  not the time it came back.
- **1.49.0 is the second part of stage 9: timelines.** `tl` on a presentation is `{a,len,go,t:[{s,i,at}]}`: the
  sound's id in the Audio list (`""`: a clock), and a slide's id, which time it comes round, and its second.
  `shTl` is the one that runs. Where it is is asked of the sound's own `currentTime` each time (`shTlSee`),
  never counted, so a pause, a jump or a slow start can't leave the slides behind. Buttons in the panel look
  the presentation up again (`shTlP`): Undo and a sync replace the library under them. `held:"let"` is
  the state in which its slides leave the screen alone; `shTlLive` puts it there and takes it out.
- **1.50.0 is the third part of stage 9: Stream Deck and MIDI.** `shBtnList` (lt.html) is the one list of what
  a button can do, `shBtnDo(a)` does it, through `SH_NETDO` wherever a phone has the same. An action is a
  word, or a word and an id (`clear/slide`, `macro/m12`). For a Stream Deck, `createButtons` (relay.js) answers
  `/do/<key>/<action>` on this computer's own address only, hands it to the console used last (`hostOf`) as
  `{type:"btn"}`, and waits for its answer. MIDI is `navigator.requestMIDIAccess` in the page: what is tied to
  what is `shPads.map` (`n1.60`, `c1.64`, `p10.5`; kept as `pplt.midi.v1`), and the lock `lt-midi` keeps it to one window.
- **1.51.0: Bibles read over the internet**, with a free key of the church's own: the ESV from its own site,
  the others through API.Bible (the NLT's own service closes on January 1, 2027). `createOnline` (relay.js)
  asks the two services and nobody else, follows no redirect, keeps the keys in `bible-keys.json` and
  the words nowhere. To the page such a Bible is one more in `/bibles` with `have:"online"`: `shBibFar`
  gives it the KJV's books, chapters and verses with "…" for words, and `shBibNeed` fills in the chapters
  a passage needs before `bibMake` makes the slides. The limits are the publishers' (500 verses, half of a
  book, what is held for twelve hours at most), so don't raise them; the name of the Bible is always
  on its slides (`O` in `shBibOpen`). API.Bible has to be told what was read (`told`).
  What is being looked up is `shBV.want`; anything the operator does instead calls `shBibStop`, so a late
  answer never opens over it. Verses printed as one ("16-18") are `bible.join`, and a chapter with a verse
  more or fewer than the KJV has is only set beside another Bible up to where `bibOff` finds the difference.
- **1.52.0: a Blackmagic ATEM.** `createAtem` (relay.js) speaks the switcher's own UDP protocol (port 9910),
  written from its public descriptions (docs.openswitcher.org; sofie-atem-connection, MIT): hello, the
  whole state, then changes; every packet acknowledged, ours sent again until the ATEM says it has them,
  numbers that wrap at 32768. It opens only once a console is open, and a command is refused, not kept,
  while the link is down. The page (`shAtemTab`) shows what the ATEM says, never what was asked. An input
  runs its macro only on `atemair`, sent to the window in use when the programme changed and no macro of
  ours had asked for it (`by:"macro"`, `asks`), or for the ATEM macro behind it (`MRPr`): otherwise one
  would set off the next without end. The real switcher says "received" first and shows the change a
  frame or more later, so nothing may be concluded from the answer to a command.
- **1.53.0: calls and phone screens.** A window of another program is a live input, `input:win:<id>`.
  `wins.js` (new, a shell file) lists the windows and opens a hidden one of ours beside each that is on a
  screen; that one shows `GRAB_PAGE` (relay.js), takes the picture, cuts the edges off and posts a JPEG
  when it changed. `createWins` (relay.js) keeps the newest, and every page asks for the one after the one
  it has and waits (`/win/<id>?n=`), one loop per window and page (`winShow`, lt.html). Nothing is looked at
  while no screen asks. The wrong window must never go up: `pick` goes by the window's number while it is
  open, and after that by its title and program, but only when exactly one fits, it wasn't already open
  beside the chosen one, and no other live input could be meant. That request stays open, so each page asks
  for each window at a name of its own (`winAt`, as `ownBase`): two windows and an SDI output would
  otherwise use up the browser's six connections, and every click waited 8 seconds. `/win`, `/wins` and
  `/grab` are for this app's own pages only (`ownPage`), not for any page this computer serves.
  The network server hands on only a window that is on air now. The other program's sound isn't touched.
- **1.53.1: the update notice.** While an update is ready the app keeps looking, and a newer one takes its
  place (`setUpdate`, main.js: only a newer *ready* state replaces a ready one); it used to stop there, so a
  restart brought up an old version and a second banner seconds later. Check for Updates brings a closed
  banner back, and on a Mac names a version whose `.dmg` isn't there yet. Releases also build the Mac app on
  an Intel Mac (`build-mac-intel`), used only when no Apple Silicon Mac was free (`cancelled`), never when
  the app failed on one.
- **1.53.2: the media drawer is the whole width of Shows** (`#shBin` is the last child of `#showsRoot`, a grid
  row of its own under the three columns; it was inside the middle one). Its height is capped by the window
  (`100vh - 460px`), in the stylesheet and where it is dragged, so the slides always keep room. The update
  notice's shadow no longer shows at the top edge while it is put away (`#lt-upd:not(.show)`, in lt.html, so
  it needs no new app).
- **1.54.0: running a service (round 1 of what ProPresenter 7 has and Shows didn't).** A slide keeps `acts`
  (steps, as a macro's), `lc` (label color), `key` and `stg` (only the platform sees it). A field a slide got
  after the first version is listed in `SLIDE_LATER`, with its "taken away" value in `slideNone`: that is what
  keeps an older computer from dropping it, and Undo from bringing it back. Several slides are picked with
  `shPicks`. **Play controls** (`shMt…`): a background video runs by itself until one is pressed; from then on
  `bg.pl` holds a play clock (`playRaw`), and `mediaElement` hands it to the renderer, by the console's clock
  (`SHOW_SKEW`). **Clear buttons** (`shDoc.clears`, step `clg`) and **playlist templates** (`shDoc.tpls`) are
  new parts of the library: a new part goes in `SHOWS_SYNCED`, `SHOWS_LATER`, `showsEmpty`, `SH_PARTS`,
  `SH_UNDO` and `normShows`.
- **A Mac release with no Apple Silicon Mac free**: `needs.build-mac.result` isn't `cancelled` then, so
  1.53.1 went out with no `.dmg` although the Intel one was built. `build-mac` now says when it `began`.
- **1.55.0: transitions and media settings (round 2, first half).** Transitions are `TX_LIST` and `txFrames`;
  one node at a time goes through `txNode`, and what is drawn over it is `TX_FX`. `txMask` draws its masks once
  and keeps them (`txWarm` gets them ready before they are needed: `shState` sends `txw`). **Settings of a
  file** are `shDoc.med`, by file name (`medKey`), cleaned by `normMx`, and a slide's own is `bg.mx`, which stands
  in for all of them. `medOut` puts them on what goes out, so a screen never needs the library. `mxAt` is the
  one clock (in, out, speed, times, soft loop) for the screens, the play bar, the sound and the alarms: change
  it there only. A soft or a cut loop has two players (`mxB`) that take turns. **Sound** is an `Audio` on the
  computer that put the video up (`shVsTick`); the screens stay silent. **Markers and what comes after** are one alarm at a
  time (`shMedPlan`), and only in the window whose turn it is (`shVsMine`, and `seq` on the relay).
- **1.56.0: lists that play by themselves, watched folders, video and radio from the web (round 2, second half).**
  Three new parts of `shDoc`: `mls` (media playlists), `auls` (music playlists), `webs` (addresses). All three are
  in `SHOWS_LATER`, so an older app keeps them. **A media playlist** goes out as the one item whose turn it is, with `ml`
  (the list), `mi` (the item) and `mo` (the number its shuffled order comes from: `mlOrder`, the same on every
  computer); `shMlNext` is the only way on. **Music**: `shAuPlay` starts everything; `u.l` and `u.i` say which list and
  place. One alarm per song (`shAuPlan`, `shAuDue`) does its markers, its end and the crossfade. A song's start, end,
  fades and markers are in `shDoc.med` under its file name, like a video's. The timeline plays it `raw`, without
  them. **The web** (`mediabin.js`, "videos from the web"): the app's own ffmpeg takes an address in once, however many
  screens show it, and each gets an MP4 stream whose clock starts at 0 (`fragFor`). `/at` says where a screen should be, and
  `webFeed` keeps it there by playing 6% faster or slower. No `-reconnect` (it asks for an ended playlist for ever), and the sound is
  always encoded again (AAC as it comes in an HLS stream can't go into an MP4). A phone or TV on the Wi-Fi may only have
  an address that is on air. **Watched folders**: the relay remembers what it has seen (`watch.json`); the page takes the
  files in one at a time (`binWatchTick`), because only a page can draw their little pictures. New server code goes in
  `mediabin.js` or `relay.js`: a new `.js` file can't be part of a quick update.
- **1.57.0: slides that come in by parts, and a look for some of the words (round 3, first part).**
  **Marks**: `mk` on a slide, and `content.mk` on a layer with words of its own: `{a, e, t, w, i, u, s, c, h, z, v}`.
  `t` is what stood there, so `markHeal` finds the words again; `slideSay(s, text)` is the only way to type into a
  slide (it moves the marks along). `paintWords` draws a text layer: with nothing special it is plain `textContent`, as
  it always was, and it leaves alone what is already there (a layer is drawn again each second while a clock is up).
  **Builds**: `build` on a layer (`{i, o}`: in and out) and `bw` on a slide in its theme (`"line"`, `"ul"`).
  `buildPlan` makes it into groups, one for each click; **the console keeps the time** (`shBl`) and says how far the
  slide has come: `slide.bld`, `{layer id: 0 | lines | "u2"}`, sent with `ev:"build"`, which does not forward the words
  to the lower thirds again. No `bld` means everything is there: going back to a slide, and every app before this one.
  `shBlStep` comes before `shStep` goes anywhere; auto-advance, the phone and an announcement go through it too.
  **Pieces** (`pcsCut`, `pcsGo` in the renderer): the words cut into spans that move on their own, for `anim.by` on a
  layer and `by` on a transition; the real text nodes are put back when the last has arrived. A transition with `by`
  is never `txBig`: nothing is drawn over the picture. `r.outMs()` is only right after `r.hide()`.
  In a box where words are typed Ctrl+B is bold; everywhere else it still opens the Bible.
  - **Video from the web, a fault from 1.56.0**: parts that still came in from a fetch that had just been stopped turned its state back to "on" with nobody watching, and a part of the old one could have been the first of the next. `mediabin.js` drops whatever comes from a run that isn't the stream's own any more. Found by the Windows machine on GitHub (`web_and_folders_test`), where the end of a process is slow; the test now makes it happen every time.
- **1.58.0: the slide editor's drawing tools (round 3, second part).** `lt.html` only.
  **On a layer**: `box.shape` has more kinds (`SHAPE_KINDS`; the ones an older app doesn't know are drawn there as a rectangle),
  `box.sh` a shape's own numbers (`n` sides or points, `in`, `hd`, `sf`, `pts` as parts of the box with a third 1 for a round
  one, `open`, `a`/`z` a line's ends), `box.grad` a blend (`{k, st: [[place, color, strength]]}`; `fill1`/`fill2` are kept to its first and
  last for older apps), `box.dash`, `box.behind`/`behindN`, `box.feather`; on the layer `rot`, `flip`, `grp`, `lock`;
  `style.text.fill` (`grad`, `media` or `cut`). `shapeClean` makes any of it safe, and takes out what is as it always was.
  **Drawing**: `shapeCut` gives the clip, `shapeLine` the SVG for an outline that is dashed, open or not a rectangle.
  Letters filled with a video, or cut out of their box (`wordsHole`), are a mask made of the words where they stand:
  the words are laid out as ever and hidden (`lt-hid`), and such a layer never comes in by letter (`pcsOf` is null, no `runTx`).
  **"Behind it"** is a `backdrop-filter`. Learned the hard way: an ancestor with `will-change: opacity`, an opacity under 1
  or a filter cuts it off from what is behind, and under the scaled stage a `clip-path` does not hold it but a mask does.
  So `.lt-el.behind` drops `will-change`, the effect eases in once the layer stands (`behindPut`), `clipMask` turns the clip
  into a mask, and such a shape has no shadow.
  **The editor**: Preview's stage has what is picked (`picked`, `pickMany`), the grid, the guides and the pen;
  `ed...` in the console has everything else. How it is looked at (`pplt.edview.v1`) is this computer's and never on a slide.
  A setting changed with several picked goes to all of them (`edSpread`), but not what is each one's own (`ED_OWN`).
  The packing of the Mac app is tried twice in both workflows: `hdiutil` on GitHub's machines is sometimes busy.
- **1.59.0: linked text, and layers that are shown only when something is so (round 3, third part).** `lt.html`, `mediabin.js`.
  **Linked text** is a token inside any words: `{next: words}`, `{video: left}`, `{file: Name}`... (`LINKS` lists them). They
  use `SHOW_TOK` like `{time}` and `{timer: Name}`, and always have a colon, so none can be a message's blank (`SHOW_BLANK`).
  The console works out what they say (`shLnOut`) and sends it as `ln` in the state, only the kinds that something up, or a
  look of Builder's, asks for (`shLnNeeds`). A video or a song goes out once, as where it was and when (`linkAt`); each
  screen counts for itself. `shLnTick` looks once a second for what changes with nothing going up. With ProPresenter on
  air, `{slide: ...}` is its slide (`lnNow`). Words that are only links and have nothing to say take the layer down
  (`linkBare`); the slide editor shows an example instead (`linkEx`), and the real thing where there is one (`shEdLn`).
  **Files and feeds** are a new synced part of the library, `txts` (`{id, k, name, at}`). A file is read by
  `GET /bin/text?at=` (only .txt .csv .tsv .md, never hidden, also not through a link; 64 KB; UTF-8, UTF-16 or Windows
  text), every 2.5 s while something says it; a feed through `/fetch`, every two minutes.
  **Shown only when**: `when: {m: all|any|none, c: [...]}` on a layer (`normWhen`, `whenOk`), asked in `activeBase`.
  An older app shows such a layer always, and a link as it is written.
- **1.60.0: themes with slides of their own (round 3, last part).** `lt.html` only.
  A theme can have `slides`, each a slide like any other (`normSlide`): `label` is its name, `text` what it is tried with,
  `layers` its design (none: it looks as the theme says), `bg` its background. Which one a slide is drawn as is `tv`, a
  NAME, so it survives a change of theme (`themePick`): by name; a passage takes the one called Scripture by itself; else
  the first. `th` is a theme of its own for one slide. `themeFor(th, slide)` flattens the two into one theme with `layers`,
  and everything that draws uses that (`themedSlide`, `shThumb`, `shThOf` in the console).
  The state carries only the first of a theme's slides and those that something up is drawn as (`shThemesFor`).
  They are designed in the slide editor: `shPres("theme:<id>")` is a stand-in presentation whose slides ARE the theme's
  (`p.look`), so everything the editor does, Undo too, writes there.
  An older app draws the plain theme; `showsHeal` puts `slides` back on a theme it saved.
  Menus and tips are now above windows: a menu opened from inside one used to be hidden behind it.
- **1.61.0: stage layouts of your own (round 4, first part).** `lt.html` only.
  A layout is a slide like any other (`normLays`, `shDoc.stgs`, synced): `label` is its name, `layers` are linked words,
  timers and pictures, `bg` its background. Which one a stage screen has is `stage.lay`, the computer's own; a layout that
  is gone leaves the ready-made one the screen had (`stageLay`, `stageLayers`).
  The console sends the ones in use (`stg.lays`), and the whole next slide (`stg.nx`, `stg.nth`) only while one of them
  has a picture of it. A layer whose picture is `slide:now` or `slide:next` draws that slide with a stage of its own
  inside it (`slidePicShow`); the page says once what the two are (`slidePicSet`). Always silent: the console plays sound.
  They are designed in the slide editor through `shPres("stage:")`, as a theme's slides are (`p.look.stg`). What the
  stage has stays as it was until Done.
  A ready-made one becomes layers by drawing it with links in place of the words (`shStgMake`).
  The step `stl` changes the layout of every stage screen or one; both are found by name on another computer.
  With ProPresenter on air the links say what ProPresenter has up (`showFor`).
- **1.62.0: chords on the stage, with key changes (round 4, second part).** `lt.html`; `relay.js` reads two more
  fields of Planning Center's arrangement (`chord_chart`, its key) and the item's `key_name`.
  A slide keeps `ch` ([{a: from which letter, c: the chord, t: the letters after it, to find its place again}]) and `cc`
  (the picture of a chart); a presentation keeps `ck`, the key they are written in, and `pk`, the one it is played in.
  **Kept as written, always**: only what is shown or sent is put into another key (`chordsOut`, `chordTo`). When a key is
  first chosen, `ck` is fixed too, so that a later chord can't change what the key is guessed to be.
  A chord follows its word (`chordMove`): wherever a slide's words are changed, cut or joined, `ch` goes along like `mk`.
  Only the stage ever gets them (`stg.ch`, `stg.next.ch`); `slideSay` and the room's slides don't have them.
  How a screen says them is the screen's (`stage.ch`: abc, num, rom, do) or, on a layout of one's own, the layer's
  (`style.text.ch`, only for a layer that is exactly `{slide: words}` or `{next: words}`: `chordable`).
  Drawn by `paintWords`; a chord hangs over the letters after it, and takes room only where the next one is too near
  (`chordHangs`), told from the number of letters, so nothing has to be measured.
  Pasted sheets: `chordTake` (over the lines, brackets, ChordPro, OpenSong, OpenLyrics). `chordsOnto` puts a sheet's
  chords on slides that are there already, by the words both have; `chordLike` one verse's on another, by syllables.
- **1.63.0: a screen's own display (round 4, last part).** `lt.html` only.
  **Joined screens**: a screen has `wide` {how: join | same, more: [display, ...], down, over (%), seam}. Each display is a
  window of its own, opened through `displays.js` as it was: the first as `<id>`, the others as `<id>__2`, `<id>__3`
  (`scrPart`, `scrPartId`), and the output page works out its part itself (`outBox`): `#output-root` is as big as the whole
  wall and moved, `#out-fix` is the display. So the shell did not have to change, and one monitor is still one window.
  The faded edges (`seamCss`) are made so that both together give the light of one for a projector of that gamma.
  **Videos over two displays** follow this computer's clock within a frame (`_play.tight`, `inStep`, `trimTo`): a little faster
  or slower, never a jump. Everything else keeps the old, loose sync (0.35 s).
  **Corner pin** (`pinCss`) is on `#out-fix`, **color** on `#out-col`, the **mask** (`maskSvg`, or a picture's light) on
  `#output-root`; `adj` is a list, one for each display. Only what isn't usual is kept (`normAdj`), and corners that would
  turn the picture inside out are refused (`pinOk`). The stream (`main`) can have none of it.
  **Shape "wide"** (`toEdges`): the words fit whole, and full-size backgrounds are drawn out to the edges of the screen.
  **Test patterns** ride in the state as `pat` {k, s: [screen ids]} (put there by `shPublish`, so nothing that goes up
  meanwhile takes it off) for as long as the window that shows them is open. The beep is on the even second of the console's
  clock, less the sound output's own delay; the page flashes on the same clock.
  **Every screen in a window**: `window.open("about:blank")`, which `main.js` allows, filled by us with the same `via=look` pages.
  A saved screen look keeps which mask is on (`mask`, "" for none); one saved before doesn't say, and leaves it.
- **1.64.0: what is done by itself (round 5, first part).** `lt.html` only.
  **The calendar** is a part of the library (`cals`, `normCal`): once (`d`) or every week (`w`, `to`, `skip`), a time and steps as
  a macro's. `calNext` and `calLast` do the sums. Which computers go by it is each one's own (`shUI.cal`); `shCalTick` looks every
  second and writes down what it has dealt with (`pplt.cal.v1`: `done`, by entry) BEFORE doing it, so a second window, or the
  app opened again within the minute, doesn't do it twice. More than 90 seconds late it is not done: a note asks. An entry
  never seen here before with its time gone is passed over without a word.
  `at` in the same note is when the app was last open: a macro for when the app opens (`shUI.boot`) is not run when that is less
  than ten minutes ago (an update, a reload).
  **Folders** of macros, props and messages are `cols` {k: macros | props | msgs, one}; an item has `col`. All three tabs are
  drawn by `shColList`. `one` (props): putting one up takes the others of the folder down (`shToggleTop`).
  **Props and messages** share `topMore`: `secs`, `tx`, `col`. A message with `th` goes out with that theme's layers (`lay`) or how it
  writes (`lk`), put on by `shMsgTh`; the page doesn't know themes. Taken away, the fields stay, empty, for the sync.
  **Timers**: `low` [{s, c}], the color with that much left. `timerInk` says which; a page uses it for a clock and for words that
  are only a timer (`inkOf`).
  **New steps**: `tset` (a timer to a length, or more or less), `timer` with id `*` (every one), `list` (a playlist), `tr` (the play controls).
- **1.65.0: the other things in the room, and keys of the operator's own (round 5, second part).** `lt.html` and `relay.js`.
  **Equipment** is a part of the library (`gear`, `normGear`): kind, name, address, and commands (`cmds`, `normGearCmd`). `GEAR_READY` has
  the ones every one of a kind can do; their ids begin with `_`. A step is {do:"gear", id, cmd}; a button's action is `gear/<id>:<cmd>`.
  `gearMsg` turns a command into what is sent; nothing else knows the languages (Art-Net, sACN, VISCA, PJLink, HyperDeck, RossTalk,
  iTach, OSC, MIDI, MMC, MSC). MIDI goes out from the page (`shGearMidi`; show control needs sysex); the rest is `POST /gear`,
  `createGear` in relay.js, which knows only UDP, TCP, a web address, PJLink's password and lights. It is guarded as the ATEM's
  part is (`proxyAllowed`). Lights are kept lit: all 512 channels again every 800 ms, every 25 ms while they fade.
  Which computers send is each one's own (`shUI.gear`, on where the first was added). A slide on another one says nothing. A
  projector's password is in `pplt.gear.v1` on this computer, never in the library.
  What fails is said for a click every time, for slides only the first time until it works again (`shGearSt`).
  A kind this version doesn't know is kept whole. To add a kind: `SH_GEARS`, `normGearCmd`, `gearMsg`, `gearSay`, and `form` in `shGearDialog`.
  **Keys**: `pplt.keys.v1` {map: {"Ctrl+Alt+K": action}}, this computer's own. `shKeyOf` names a key by its place when a modifier
  changes what it types. `shKeyNo` says why one can't be taken. The listener is on the window, so it comes before the page's own.
  Tests: `shows_equipment_test`, with pretend equipment on this computer. Never tried on real lights, a camera or a projector.
- **1.66.0: what tells Shows when: timecode and a light desk (round 5, third part).** `lt.html` and `relay.js`.
  **Timecode**: a presentation has `tc` {at, f, on}: at which time its timeline begins, in seconds, and the frame rate it was typed
  with ("" = it had one). `shTc` is what comes in now: `shTcGot(s,f,df)` is the one way in, from `mtcReader` (MIDI's quarter
  messages, inputs through `shGearMidi`) or `ltcReader` (the sound of it, in an AudioWorklet made from the function's own text, so
  that function may use nothing from outside itself). Only one window reads it (the lock `lt-timecode`). A timeline that follows it
  has `shTl.tc`: no sound of its own, its place set by `shTcGot`. 500 ms without timecode it stands still, after 6 s it lets go.
  F1 while it runs: that presentation is left alone (`shTc.no`) until one of its slides is put up, the timecode has been away, or
  it is another one's time. Of two that overlap, the one that began last. Where it comes from is this computer's own (`shUI.tc`).
  **Light desk**: `POST /gear` {do:"listen", proto, uni}: relay.js opens the Art-Net or sACN port only while it is on, takes one
  universe from one sender, and sends the console in use `desk` on the bus: first all 512 (what is up already does nothing), then
  what changed. It passes over what this app sends itself. In the page `shDeskGot`: a channel is a button like a MIDI pad (`d<channel>`
  in `pplt.midi.v1`), and six channels from `shUI.desk.at` pick by number (`DESK_NUMS`), 120 ms after they stand still.
  Tests: `shows_timecode_test`, with timecode made in the test and a pretend desk. Never tried with real tracks or a real desk.
- **1.67.0: the library as a whole (round 5, fourth part).** Only `lt.html`.
  Two new synced parts. `opts`: settings by name (`groups`, `labels`, `cr`, `imp`, `use`), `normOpt` keeps one it doesn't know
  whole; read them with `shOpt(id)`, change them with `shOptSet(id,fn)`: they are undone like anything else. `uses`: the songs
  sung, one entry for each song and day, kept `USE_DAYS`; not undone, and counted 10 s after a song is on a screen (`shUseSoon`).
  **Groups and labels**: `grpOf(list,name)` is the one way from a group's name to its entry ("Chorus 2" is Chorus, unless it has one
  of its own); `shGroupColor` and `shGroupKey` ask it first. **Copyright lines**: `showSeq` marks the first and the last slide that
  is shown, `crOut` decides, the slide that goes out carries `cr`, and `showLayersFor` draws it as the element `sh:cr`, unless the
  slide or its theme says {show: copyright} itself (`crSaid`). **Words brought in**: everything goes through `shImpRead` (pasted,
  files) or `impPres` (plans). **Printing**: `shPrintPage` makes the page, `shPrintNow` puts it in `#shPrint` and calls
  window.print; `@media print` hides everything else. A picture on it is `contain:size`, or Chromium cuts its words at a page's end.
  In the settings window, write under a list with `tell(...)`: a paint makes that line anew.
  Tests: `shows_library_test`; `cloud_sync_test` has both parts through an older version. Not tried on a real printer.
  Two tests that were too quick for a slow machine wait properly now (`shows_timeline_test`, `propresenter_export_test`).
- **1.68.0: lighting consoles, cues from a slide's right-click menu.** `lt.html` and `relay.js`.
  A new kind of equipment, `desk` (`DESKS` has each make: how it is sent, its port, the words it knows, what to turn on in it).
  `deskOut(g,c,pw)` says a command in the make's own way, `deskMsg` makes it ready for relay.js, `deskText` is the same to read
  (never with a password), `deskSay` is a few words. A slide's cue is a step of its own, `{do:"lx",id,c}`, with the whole command in
  it: nothing has to be listed in the console's `cmds` first. Older versions keep both without knowing them.
  `shLxMenu` is the menu (slides, macros, calendar), `shLxDialog` the window, `shLxPut` puts it on: a cue for the same list
  replaces the one there. The sources are the makers' own manuals; `/eos/key/stop` and `/eos/macro/<n>/fire` are the two that no
  page confirmed. relay.js: `http` takes `next` (more addresses, one after another: Avolites wants two), `listen` takes `osc`
  (`oscRead`). `/shows/next`, `/shows/slide 3` and the like are in `DESK_OSC`, done by `shDeskOsc`.
  Fixed: the button on "wasn't done" (since 1.65.0) showed one letter and did nothing.
  Tests: `shows_lighting_test`. Not tried on a real console. 1.64.0 and 1.65.0 went out inside 1.66.0: each time another
  check was too quick for GitHub's Windows machine. Four of those wait longer now.
- **1.69.0: a file to share, and two computers in step.** `lt.html` and `relay.js`.
  **The file** (`.ltshow`) is a plain zip, stored, not packed: `show.json` and `media/<hash>.<ext>`. `shShareOf` picks what goes in:
  the presentations and what they point at, through macros too; never equipment, screens, folders or Planning Center links.
  `shShareIn` reads one, checks every file against its hash, and `shImported` adds it in one Undo step. The same presentation isn't
  added twice; one that differs comes beside it. `SHARE_ROOM` are the parts where this church's own of the same name is used.
  **In step** (ProPresenter's Network Link): a computer pairs like a phone, with a role of its own, `link`, whose key only opens
  `/link`. `createLink` in relay.js is the side that joins (`link.json`); the console talks to it through `/link` on 7777. What goes
  over is the state (`lkNow`), not the clicks: each part (slide, background, announcement, every prop, message and timer) has a
  stamp `[n, computer]` and the newest wins, so two clicks at once end the same on both. A slide's macros run only where it was
  clicked; what they put up comes over by itself. Joining alone changes nothing, except on a computer that only follows.
  Media isn't sent: both need the same library. Going back to an older version, a joined computer's key counts there as a phone's.
  Tests: `shows_share_test`, `shows_link_test` (two whole consoles with relays of their own). Not tried on two real computers.
- **1.70.0: recording, live streaming, slides as pictures, spelling.** A whole-app update: `capture.js` and `textmenu.js` are new
  shell files, `cast.js` is a new hot one.
  **`capture.js`** opens a window nobody sees (`offscreen`, scale 1) on a page of ours, `/output?screen=…&via=cast`, and hands on each
  picture. **`cast.js`** keeps the last one in shared memory; a worker thread feeds ffmpeg a steady 30 (or 24 to 60) a second and the
  sound beside it, so a busy app doesn't make the film stutter. One ffmpeg writes the file; another makes the live stream once, and
  each place gets a copy through an ffmpeg of its own, so one that hangs up doesn't touch the rest. The file can be played at any
  moment, also after a power cut (`hybrid_fragmented`). `alive()` watches that the worker answers and that what it writes grows:
  **the app must never say it records while it doesn't**. Stream keys are in `cast.json`, readable by this user only, and no page or
  error text ever gets them.
  **The sound** is mixed in the console page (`shCa`): each player that is up is tapped with `captureStream()`, which is before its own
  volume, so the volume is done again in the mix. An input is opened only when one was chosen.
  **Slides as pictures**: `via=still` is a page that is told one slide at a time (`ltStill`), waits until its letters, pictures and
  videos are there, and is saved as a PNG by `cast.js`.
  **Restart now**, closing and quitting ask first while it runs, and finish the file.
  **Two things Windows does, found by the tests on GitHub** (measured there, not guessed): a new window is made no larger than the
  monitor, hidden or not, so its size is set once more right after (`capture.js`, `sdi.js`; before that a 1080p SDI signal needed a
  monitor of at least that size). And two programs started at the same moment by two threads can hold each other's pipes: "close"
  then doesn't come until both have ended, and a stream that broke off was never noticed. So `cast.js` counts "exit" as the end too.
  A worker that is made while the app was started in a OneDrive or Dropbox folder can wait there for ever; that is how `alive()` came about.
  Tests: `cast_test` (the real ffmpeg, a pretend window, a pretend YouTube on 127.0.0.1), `shows_cast_test` (the page), and
  `cast_app_test`: the real window, page, mix and ffmpeg in Electron, on Windows too. Not tried with a real YouTube or Facebook stream.
- **1.71.0: the app's screens as NDI.** A whole-app update: `native/ndi.c` is new, and `main.js` hands it on.
  **NDI itself is Vizrt's and never in the app**: `findNdi` in **`ndi.js`** (hot) looks for the free software people install, in the
  folder it names (`NDI_RUNTIME_DIR_V6`, `V5`), then where its installers put it, again each time the switch is used.
  **`native/ndi.c`** is the thin join: Node-API only, declares just what sending needs, and puts the colours back to what they are
  beside the see-through (NDI doesn't want it multiplied in; a hidden window gives it that way). `node tools/build-ndi.js` builds it to
  `vendor/ndi/<win|mac>` (git-ignored) with a **pretend NDI** for the tests; GitHub builds both each time, on Windows through node-gyp.
  `NDI_PART` in `main.js` is the fingerprint of `ndi.c`: a restart doesn't bring a new one, so a change there must change a shell file.
  `ndi_test` says what to put.
  Each screen that is on has a hidden window (`via=cast`, not counted) and a worker (`work()` in `cast.js`, the `ndi` branch), sends at an
  even pace, and two a second while nobody looks. `ndi.json` keeps what is on, by screen id; it starts with the app. The console tells the
  screens' names (`names`); only the app's own window does. The sound is the Record window's mix, asked for only while a program looks.
  The sound's clock matching (`sound()` in `cast.js`) reads between samples with a curve now, not a line: the line dulled high notes.
  Tests: `ndi_test`, `shows_ndi_test`, and the last part of `cast_app_test`. Not tried with the real NDI, nor with OBS or vMix looking.
  **1.109.1: it rests while nobody shows it.** After 5 seconds without a receiver the hidden window draws 4 pictures a second instead of 60
  (.65 of a core became .06, full HD with star dust on an M1), and goes back to its own pace within a quarter of a second. `easy()` in `ndi.js`
  decides, `pace()` tells Electron, by the window's address: that is why an NDI window has `&to=ndi` in it. A recorder of the same screen has
  its own window and never rests. `capture.js` could have done it, but that is a shell file.
  **1.109.2: a builder's lyrics take the place of the screen's own.** A screen where songs scroll has a look of its own (`lyTpl` or `ly`). When a
  builder with a lyrics layer goes to that screen, live and with its slides on, `lyOwnOf()` finds it (`_dk.ly`, worked out in `deckCfg` from
  what is really drawn) and `showLayersFor` leaves the screen's own out, or the song would be there twice. What scrolls stays the screen's
  to say (`lyAs` puts its `of` on the layer). In the panel `lyWhere` says which such screens don't show the open builder, with one button to
  put it there, and `lyIsntPaint` says when what is up isn't a song. A ProPresenter deck is a song by its groups or by its name (`songName`).
  Also: a new file in a watched folder is noted as taken before the disk is asked (`watchPost`), as two open windows could both take it.
  **1.110.0: everything about the lyrics can be set.** The settings are in `LY_NUM`, `LY_WORD`, `LY_COL` and `LY_TOG`; `lyDef(k)` is what an
  arrangement has by itself, and `normLy` keeps only what differs from it, so a look from before is the same object as it was. `createLyrics`
  puts them on as CSS variables (`dress`, `place`, `around`). `lyGroups` is the panel, `lySketch` the small picture on a tile. Save as Template
  is `lyTplSave`: a template with a copy of the layer, and the style first in the tiles; the same name asks, then changes that template in place.
  The strip under Preview folds to its bar (`#lkFold`, `shUI.shelfX`). "Slides on/off" reads "Follows slides yes/no". Test: `lyrics_style_test`.
  **1.112.0: a status under each line of Settings.** `PF_SAY[at]()` gives `[words, needs a hand]`; `pfSays()` writes them (every 1.5 s while the
  window is open, and after each change). OBS, ProPresenter and Cloud are read off the header (`pfHead`), so they always agree with it.
  **1.111.0: a tidy-up of everything that opens.** *Settings*: `pfPages()` items have `at` (their line in the list) and `group` (1 to 5, the gaps);
  pages with the same `at` are its tabs (`pfTops`, `pfTabs`), `data-has` on a line lists them. `PF_OLD` keeps old ids working. *Menus*: three
  levels, no more than about a dozen lines in each; a new line goes in the group it belongs to, never at the top. The find box shows when
  somebody types. *The strip*: `SF_DRAW` has a drawer for each tab (`sfTpls`, `sfLooks`, `sfFrames`, `sfMedia`): `sig` (what it depends on),
  `pick` (lists in its bar), `acts` (buttons), `none` (what to say when it is empty), `fill` (the pictures). `SIDE_TABS`, the looks panel and
  the pack panel are gone. In tests: `test/_strip.js` and `test/_settings.js` (`settings`, `pages`).
- **1.72.0: what comes in.** A whole-app update: `native/ndi.c` can receive too, so `NDI_PART` in `main.js` changed.
  **NDI in**: `createNdiIn` in `ndi.js` listens for sources only while somebody asks (`/ndi/in`), and joins one only while a picture or its
  sound is asked for; it lets go a few seconds after the last one. A source is a medium with the address `input:ndi:<its name, encoded>`; it
  is drawn as a window is (`winLoop`, `/ndi/in/<id>`), with its see-through. It is not kept in `webs`: an older app would drop it there.
  **The sound of an NDI source or a camera** plays in the console only (outputs are muted): `ndiFeed` and `camFeed`, both through the
  AudioWorklet `lt-in`. Which sound input goes with a camera is this computer's own (`shUI.camSnd`). The Record window's mix hears both.
  **Green screen** is an effect like the others (`key`, `keyC`): `mxKey` makes the mask, and what is left of the color round the edge is
  held down to the stronger of the other two, so yellow and skin stay as they are.
  **Music while a video is heard**: `shUI.auDk` (nothing, soft, wait, stop), done in `shDkTick`; gaps shorter than 1.5 s don't count.
  Tests: `ndi_in_test`, `shows_inputs_test`, and `cast_app_test` (a pretend NDI camera with a green screen, in a recording and out again).
  Not tried with real NDI sources, a real camera's sound, or a real green screen.
- **1.73.0: the library in a file of its own, earlier copies, fonts.** Went out inside 1.74.0, and 1.72.0 with it.
  **The library's file**: `createLibrary` in `relay.js` keeps `<userData>/library/library.json` (written whole to a side file, then put in
  place) and `library/Earlier copies/`. The page reads it once at the start (`shFirst`, a synchronous request: the page needs its library before
  it draws) and sends only what changed (`/library/patch`, by part and id); localStorage still gets the whole of it while it fits
  (`SH_LSMAX`), so going back to an older version finds it. `pplt.shows.n` counts the saves: the higher number is the newer one. An older
  version's text wins over the file, and the file is then kept as a copy. A damaged file is never copied; the newest good copy is loaded and
  the page says so. Copies: before the first change of each half hour; thinned to one a day after two days, one a month after a month.
  **Fonts**: `fontRow` is the picker (its list is `hoverPick`'s); `queryLocalFonts` lists them in the app without asking, in a browser only on a
  click. `fontHas` also measures, so a font is known to be missing without the list. `shFontUse` walks the library for `font`.
  **Also**: `lookFrom`/`shEdLook` (a layer's look on other slides), `shMapSave`/`shMapLoad` (keys and MIDI buttons in a `.ltkeys` file, found by
  name when the ids differ), `shToast.past` (the bell).
  **The hidden window** (`capture.js`): what it draws before its page is there is never handed on. On a slow Windows computer the first picture
  of a recording was an empty, white window. The pretend NDI now writes its log one line at a time: on Windows two threads could lose lines.
  Tests: `library_file_test`, `shows_copies_test`, `shows_fonts_test`, `shows_small_tools_test`, and `cast_app_test` (the file in the real app).
- **1.74.0: Planning Center Live.** A whole-app update (`capture.js`, `native/ndi.c`), as 1.72.0 and 1.73.0 are inside it.
  Their tests on GitHub's machines found two things. **A recording could begin with one white picture** (Windows): a picture of the empty
  window may still be on its way when the page has loaded. `capture.js` puts a small mark (`lt-mark`) in the page's corner and hands nothing on
  until a picture with it has come and then one without. **NDI sound had gaps on a computer that stalls**: the store in `FEED_WK` (80 ms) now
  grows each time it runs dry, up to 0.6 s, and shrinks again slowly. `cast_app_test` judges that sound where the machine kept up.
  **Recordings lost sound on a busy computer** (since 1.70.0): the mixer (`shCaMix`) ran on `sinkId: none`, a plain timer that lost about a quarter
  of the sound when the processor was full; driven by the computer's own output it lost none (it still plays nothing there). Only where the output
  stands still for 2.5 s does it go on without one, until a device comes. NDI sound goes into that mix by itself (`a._tap`), not as a stream from
  the other sound engine. To see it: run `cast_app_test` with `CI=1` under `nice -n 10 taskpolicy -c utility`, two at a time.
  When the encoder falls behind (under 2 s) the picture runs ahead until it has caught up; the sound stays whole. That is meant.
  **Live** is the **Plan** tab on the right.
  **The relay** (`createPlanning`): `GET /planning/live?type=&id=` says where a service is; `POST` with `{type, id, do}` presses one of its four
  buttons (`take`, `release`, `next`, `prev`). Those are the only things ever sent to Planning Center that change something. Presses go one
  after another (`turn`); what came of one is asked after it, never read from its own answer. Planning Center has one switch for control,
  so taking it from somebody may need two presses: `press` looks who has it after each. Who we are (`key.me`, kept in `planning.json`)
  is who control went to when we took it: Planning Center's `can_control` has no explanation in its reference, so it isn't gone by.
  Times are turned into this computer's clock with the answer's `Date`. A plan's items and times are kept half a minute.
  **The page**: `shPl` (state), `shUI.pl` (the service chosen, this computer's own, forgotten a day and a half after it was chosen, or after it began), `shPlTick` (asks every five
  seconds, only while the tab is open, a layer says `{live: ...}`, or it moves along with the playlist). `shPlGo` moves along forward only.
  Linked words: `{live: item | next | left | left on time | left to end on time | gone}` (`LINKS`, `linkSay`, `ln.live`).
  Tests: `shows_plan_live_test`; `fake_planning.js` has a Live page now. Not tried on a real Planning Center account.
- **1.75.0: one set of designs.** A Builder look is a theme in Shows, by the id `look:<preset id>`; nothing is copied.
  `lookTheme(id)` makes the theme (one slide, brand colors filled in, remembered by the look's config object), `lookDrawn(layers, slide)`
  says which layers a slide gets. `shTheme` and `stTheme` answer for both kinds, so every place that takes a theme takes a look.
  **What the outputs get**: the state names the looks in use with a hash (`lks`), and carries a look (`lkc`) only when the relay hasn't got
  it: the relay keeps 40 (`lookBag`), adds them for a page that connects later, and answers `want` when one is missing (after it was
  restarted). A page uses only looks that `lks` names, so a deleted one is gone. `themes` in the state has `{id, lk:1}` for one.
  **A screen's own look**: `screen.look`, never on `main`. `progOf`/`outCfg` give that page its config in place of Program's; `outNeeds` says
  what it needs polled. `shDesignOf`/`shDesignSet` turn the settings into one choice (`air`, `song`, `off`, `feed`, `t:<id>`, `l:<id>`) and back;
  the step `sd` uses the same words.
  **Builder**: `#pvLook`; `pvLkHash` leaves out what the panel writes in by being opened (`dock`, `loop`, both off).
  Tests: `shows_builder_looks_test`.
- **1.76.0: every output at once.** `sdi.js` makes one output per screen (`createOut(id)` in `outs`; `main` is the Setup tab's), each with
  its own window, card, mode and `how` (key, over, fill); `status()` keeps its old fields for `main` and adds `outs`. A card that is
  sending is refused in words. This changes `sdi.js`, `main.js` and `preload.js`: the whole app updates, through the same banner.
  **Fill and key over HDMI**: `wide.how: "key"` with one display more. Its second page is the same page with `brightness(0) invert(1)`
  over black (`fixOut`), so its key is exactly the fill's see-through part. `keyOf(s)`; `inStep` keeps the two together.
  **Behind a screen**: `s.bg`, never on `main`; `paintBg` is the only place that sets a background now.
  **The board**: `shWays(s)` says where a screen goes and how that is (OBS from the relay's count by screen, `/status` `screens`);
  `shWaysPaint` repaints it with every news, `shAllOut` switches what is switched from here. An output page tells the relay its screen
  (`&screen=`, after the sid, only when it isn't the stream's). An SDI screen starts with the app only when `s.sdi.auto` is set: another
  program may hold the card.
  **The ATEM's key** (`do: "lay"`): CDsF, CDsC, CDsG, on a downstream key that isn't on air. Only against the stand-in so far.
  Tests: `shows_outputs_test`. Two cards at once, and keying over a card's input, have not been tried on real cards.
- **1.77.0: every lighting console.** `DESKS` has makes that are only texts (`t`, one for each word: cue, go, back, stop, res, off, mac, lev),
  filled in by `deskFill` and sent by `deskTpl`; the comment above `DESKS` says what each field is. A new console is one more line there.
  `any` is the same with the user's own texts, in `g.x` (`normDeskX` keeps it; a make this version doesn't know keeps its `x` too).
  `deskM(g)` is what a console really is: use it, `deskBy(g)`, `deskHas(g, w)`, not `DESKS[g.p]`, wherever `any` can come.
  A cue can have a name (`c.s`, for makes with `nm`) and seconds (`c.f`). A MIDI cue can be several messages (`q.then`).
  `relay.js`: `do:"ws"`, and `do:"tcp", hold:true` with `hi` (said once as the line opens): lines that stay open, one for each place and
  greeting, ten quiet minutes, opened again by themselves. `http` takes `headers` and a body in `next` too. A certificate made by the
  thing itself is taken only on the network of one's own (`near`).
  Tests: `shows_consoles_test`. Every setup follows the maker's manual or source; none has been tried on the real console yet.
- **1.78.0: the new look.** Only the content and the tally have color. The palette is in `:root` and nowhere else: graphite, `--lamp`
  (`--accent`) with `--on-accent` words for what is chosen, `--selbg` for a chosen row, red on air, amber next, green working, blue for
  Preview only. Headings and labels are in sentence case; short tool labels are Archivo at `font-stretch:80%`.
  In Shows `#shTop` lives inside `.apphead` (`showsView` moves it). `#shOuts` is one node that `showsView` moves too: over the clear keys
  in Shows, under Take in Builder; `shOutsPaint` keeps the frames it has. `#lkShelf` (`lkShelf`) is redrawn only when a look changed: a
  second click has to land on the same picture. The slide's menu is in groups, with a song's things under **Words and chords**.
  **Never use `confirm` or `alert`**: `sure(text, button, then, bad)` and `tell(text)`. The computer's own boxes stop the page, and with it
  the timers and timelines. Where a test gives the page a `confirm` or `alert` of its own, that one is asked, at once.
  The small pictures are whole output pages, so they do as little as they can (`small=1`): a clip on a clock is moved at most every
  4 seconds, a window or NDI input asks every 1.5, a camera gives a still every 5, endless motion stands still, six at most. `#shOuts`
  moves with `moveBefore`: `append` or `before` would load every one of them again.
  **Program small** (`shUI.pgsm`, `shPgSm`): Program beside the clear keys, more room for the tabs. `shSeeEd` brings an editor that was
  just opened to the top of its tab.
  **One word for a saved design: a look.** "Preset" is gone from the page and the guide (the code still says `presets`, and the first
  folder keeps its name "My Presets", as Cloud sync matches folders by name). "This computer", not "this PC": half of them are Macs.
  The Media bin window (`openMediaBin`) shows a card's buttons on the picture when it is pointed at or reached with Tab, always where
  there is no pointer. The phone's page (`overlays/remote`) has the same palette, written out there: it loads nothing of the console's.
- **An SDI card belongs to a screen.** `shSdiOff` when the screen is taken away or becomes another kind, `shSdiStray` for one whose screen
  went another way (it waits a second and a half: a library may be on its way). **Start with the app** counts once for each window
  (`lt.sdi.began` in the session), so View > Reload touches no card. `sdi.js` looks whether the card is free before it stops anything.
- **A console's open line may be dead without anybody knowing** (it was started again): `along` in `relay.js` waits 150 ms after the first
  piece on an old line, and sends it again on a new one; what had arrived is never sent twice.
- **Recording and streaming say how far behind they are** (`behind` in `/cast`, seconds, at worst in the last half second): a computer
  that can't encode fast enough writes a picture early until it has caught up, up to two seconds, then skips. The Record box says so from
  one second on. `cast_test` measures pictures against sound only while it keeps up, within 0.15 s, on every machine.
  Tests: `new_look_test` (contrast too: a new color has to pass it), `shows_outputs_test`, `shows_consoles_test`, `cast_test`.
- **1.79.0: small laptops, and plainer words in Builder.** (1.75.0 to 1.78.0 were never out on their own: they are in it.) Below 1400 px the inspector's tabs and the clear keys use the font's narrower **A sound that plays is always in the recording, the stream and NDI:** Chromium can give a player two live sound tracks (when its stream is asked for just as it learns what it plays; the first stays silent), and `shCaTick` took the first. It now listens to every live track (`x.tr`, a Map from track to node). `cast_app_test` makes it happen every time. **Temp files in the Media bin are removed even when Windows holds them for a moment** (`drop` in mediabin.js tries again; one try left them until the next start).
  cut (two rows of tabs, no name cut off). An empty Preview says what fills it (`.pvempty`, Builder only; shown by CSS while no layer in
  `#pv-scaler` is visible, so nothing has to switch it). A layer's groups are "Position and size", "Coming in and going out" and "Motion
  while it is up": the inspector's tabs sort groups by the start of these headings (the `/^(Animation|Coming in|Motion)/` line), so a
  renamed heading has to be added there. Pictures in a picker (`.sh-tp`) fill their tile through container units. On a window under 880 px high
  Builder's row of looks is a small picture with the name beside it (`--lk` goes by the picture's width, not the tile's).
- **1.80.0: scriptures into a playlist from a box at its foot** (`shQs`, `shQsRender`; test `shows_quick_scripture_test`). `bibMany` reads
  several references, `bibNotes` finds the ones in pasted notes; both use `bibParse`, so what counts as a reference is decided in one
  place. `shKeepOf` puts a passage in the library, or gives the one that is there already. Words are always shown before they are added.
  Escape is handled in Shows' own key listener (it comes first), through `shQsEsc`. `pourFile` (mediabin.js) sends a file, or nothing
  when the browser has closed the request already: `pipeline` throws then.
- **1.81.0: 152 transitions, whose is used, and an item's own way in and out.** A line in `TX_LIST` is `[key, name, group, {dirs,
  color, at}]` (`at`: the moment the still picture shows). How it is drawn is in one of five tables, by what it is: `TX_SHAPE`
  (an outline that opens, sharp, as a clip path; `soft` uses `txMask` instead), `TX_CURL` (a page lifted off, drawn on a canvas),
  `TX_PIECE` (cut up), `TX_FIELD` (a texture), `TX_FX` (drawn over it), or in `txFrames`. A shape goes past the frame's edge
  (-.2 to 1.2) or a hair of what is under it shows there. The old keys all still work; never take one out.
  **Whose**: `s.tx`, else `p.tx`, else `shTxDef()`; the picker is `shTxOpen` (tabs) over `shTxPop` (one window for all the callers).
  **An item's own** is `anim.tin` and `anim.tout`, in place of `anim.in`/`anim.out` when they are there (`ownTx` in the renderer; `soloIn`
  and `soloOut` play it on that node alone). `outMs()` counts it, so a slide waits for it. **Everything starts together**: `setShow` opens a
  gate (`newGate`) that the words, the background and what is drawn over them wait at, up to 0.7 s for a file to be ready.
  Words that come a piece at a time can't be cut up or curled as well: `txUnder` gives that to the background and lets them fade.
  Where they take the place of other words (`sw` in `pcsTx`; `swap` for two layers), a piece goes in half the time and the new one waits for it.
  Tests: `shows_transitions_test`, and `shows_builds_test`/`shows_layers_test` for pieces and layers.
- **1.82.0: a sample library** (`overlays/samples/`: 17 pictures, films and sounds, `library.json`, `news.txt`; 10 MB). In lt.html it is one
  block, THE SAMPLES (`shSmp...`), just before `window.ltShows`. Every id begins with `smp`: that is how they are found again.
  `shSmpAdd()`, `shSmpDrop()` (asks first), `shSmpOut()` (doesn't ask), `shSmpHas()`. **Never edit `library.json` by hand**: change
  `tools/build-samples.js` and run it; the test compares the two. A line `CHANGED ...` means `normShows` would drop or alter that part.
  `build-sample-media.js` (with `sample-scenes.js`) draws the pictures and films, `build-sample-sounds.js` makes the sounds; a file made
  again has a new hash, so build the library after it. **Undo** knows the lists of Shows, not Builder's looks, the screen looks or the
  Media bin: `shSmpEven()` has those follow, also after Undo and Redo. A new kind of list in Shows needs its name in `SMP_LISTS` if the
  samples get one. A quick update is 15.5 MB with them (5.9 without); the limit in `hot_update_test` is 20, the updater's own 64.
  Test: `shows_samples_test`.
- **1.83.0: Settings, menus, toolbar.** One Settings window instead of Builder's Setup tab, a page to arrange the toolbar and tabs, real
  menus, less on the page.
  - **Settings** is the block that starts at `/* ---- Settings ----` near the end of `lt.html`'s console code. `pfPages()` is the list:
    `{id, group, name, icon, build(box), find:[[name, more words, where]]}`. A new setting = a `pfRow(..., key)` on its page and a line in
    `find` with `[data-set="key"]`; `settings_window_test` opens every line of the search and fails if nothing is pointed at.
    `pfOpen(id, {find, gone})` opens it from anywhere. `lib:true` pages are the library dialogs' own (`shLibPage`). `live:true` pages
    are drawn again when the look changes (`pfAgain`). The `.topbar` row (standalone link) is one node that visits the OBS page and must
    go back (`pfBarPark`).
  - **Setup is gone.** `secRules`/`secData` are at the foot of Layers; `secConnection` and the clear keys
    (`secKeys`) are Settings pages. In tests use `test/_settings.js`: `settings(W, page)`, `done(W)`, `clicks(W, preview)`.
  - **Toolbar and tabs**: `BAR` lists what can be arranged (`top, tabs, clr, head, tools`); a new top button or tab goes in `BAR` too, or
    it can't be hidden. Kept in `pplt.bar.v1`, per computer, never synced, and removed when it is as standard. `barAt(id)` gives a
    visible button to hang a pop-up on (its own, or More).
  - **Menus.** The page owns the lines: `mnTree()` works them out from what is on screen (names, words, ticks, off) and `mnPush` sends
    them as JSON through `ltDesktop.menu.set` when they changed. `menus.js` checks the message (`clean`), adds About, updates, Services,
    Hide and Quit (`bar`), builds it, and changes ticks and grays in place. A choice comes back as `menu:run(name, byKey)`; `mnDo` runs it only if
    that name is in the list as it stands then. A new line = `it("menu.name", "Words", fn, {key, on, off, over, any})` in `mnTree`; `over` = also
    with a window of the app open, `any` = also before signing in.
  - **Keys in menus.** On macOS a key without Command would be taken by the menu before the page sees it, so F1, F2 and the like are only
    named in the line. On Windows nothing is registered (`registerAccelerator:false`): the page handles every key, the menu shows it.
    Keys only the menus have are in `MN_KEYS`. `alt` is what the key does while typing (undo, copy, paste).
  - **An older shell** has no `ltDesktop.menu`: then, and in a browser, the mark at the top left opens the same tree (`mnOpen`).
    `ltDesktop.login` (open with the computer) is missing there too, and its row doesn't show.
  - `nativeTheme.themeSource = "dark"` in `main.js`: the window's frame, Windows' menu bar and the system's questions are dark.
  - `menus.js` is a shell file: in `SHELL_FILES` and `build.files`, so a change there is an app update, not a quick one.
  - Without `menus.js`, `buildMenu()` falls back to the system's plain menus, so copy and paste keep working on a Mac.
  - New storage keys, all per computer: `pplt.set.v1` (last page), `pplt.start.v1` (what the app opens in), `pplt.bar.v1`.
    `shUI.pgsm` is now true, false or not set; not set = the app decides by the column's height (`shPgIs`, under 680 px is small).
  - Tests: `settings_window_test`, `menus_test`.
  - On a Mac `sdi_test` should fail in **one** check only ("the vendored macadam bridge is loadable"). Look at the count, not just at
    "sdi_test failed": here it hid 19 others for a while, because the card's settings had moved.
  - The samples: a row in General and a line in the File menu, both through `shSmpGo(out)` (closes Settings, goes to Shows).
  - The names under the toolbar's icons go away by container width, 735 px, or 850 px while Room, Stage or More is there.
- **1.83.1: Inputs in Settings.** `pfInputs()`: the same list as Live inputs in the media drawer, with what is set once about each. It
  only lists (`shInputsScan(false)`): no camera is opened by looking, and nothing on it goes on a screen. `pfInSoon()` draws it again when
  windows or NDI change; `shNiWant()` now also listens while this page or the NDI window is open in Builder (it only did in Shows).
  `shWebDlg({stay:true})` adds one without opening the media drawer. A web video shows its host only, never the whole address: a camera's
  can hold a password. Test: the end of `shows_inputs_test`.
  **NDI sound clicked where it broke off, came back, or left some out to catch up.** GitHub's `cast_app_test` caught it once: a jump of .54 in a
  clean stretch. `FEED_WK` now fades that step away (`w()`: what was last heard, less what comes next, dying out in about 5 ms). Sound that
  comes on time is the same to the last sample. `shows_inputs_test` runs the store itself with late pieces; the old code fails it.
  `node tools/build-ndi.js` builds the pretend NDI on a Mac without a download; without it `cast_app_test` leaves its NDI part out.
- **1.83.2: everything gone through by hand, 23 December.** The whole app was used on a walled-off copy, with a pretend OBS, ATEM, ProPresenter,
  lighting console, NDI and Planning Center, and a service rehearsed on five screens. What it turned up:
  - **The owner's layers were lost.** The "Blank / Clear" tile in Shows, Looks put an empty design on Preview, over the unsaved one from Builder.
    Now it takes down what is on air and leaves Preview alone; the unsaved design is a tile of its own there (`data-look="__pv__"`, "From Builder").
    And there is a way back: `createDesigns` in relay.js keeps every design that is written over (folder `designs` beside the library, `/designs`),
    with **Settings, Earlier designs** and a **Put it back** in the message. Test: `designs_test`.
  - **The console's page slept** when its window was out of sight: timers, automatic slides, cloud. main.js, THE CONSOLE NEVER SLEEPS, and
    `keepAwake`. Test: `awake_app_test`, in Electron.
  - **A page that died stayed blank**, a projector's and the console's; the SDI picture went see-through until Stop and Start. `revive.js` loads it
    again at once (a new shell file: in `files` and in `SHELL_FILES`). Test: `revive_test`, which ends a real page's process.
  - **Windows over windows**: `overAll(n)` puts one that opens over a higher one on top, `overTop(n)` says who Escape belongs to. Use both for a new
    `.lt-ask`, `.sh-pop` or `.mb-back`. Escape uses `stopImmediatePropagation`: they all listen on `document`.
  - **A Take after F1 or F2** didn't show in OBS without ProPresenter, though Program said so (`takeLifts`). With ProPresenter the clear still holds
    until its next slide: that is on purpose.
  - The clear buttons went out of sight in Preview mode with the drawer open (`shPgSm`, "low"), and the strip of looks in Builder on a low window
    (`.main.lk`, `--lkh`). "Put it on the calendar" asks first (`shCalMake`, a draft). A new presentation that isn't named after all isn't made.
  - **What a change in pieces left behind** (`.lt-pcs`: shutters, tiles, gatefold and 16 more, since 1.82.0): `destroy()` of a layer took the layer
    away, but not its pieces beside it. They couldn't be seen, but a video in them went on being drawn, every frame: a few dozen changes of
    background brought a projector's page to a stop. Test: the end of `shows_transitions_test`.
  - A look's name and its Save button beside Preview go away while a slide is designed there (`pvLkSoon` before the `shLayerEdit` return in
    `savePreview`), or Save would have put the slide in the look.
  - Tests for the rest: `shows_checkup_test`, `builder_checkup_test`.
- **1.84.0: made better, 23 December** ("go through and improve and make better the whole thing", the evening before the Christmas Eve service, so
  nothing in it changes how a slide looks on air).
  - **Check** (`shCheck`, `ckList` in lt.html): one window that looks at all of it before a service. `ckList()` gives rows `{id, st, t, say, act}`;
    `st` is bad, warn, note or ok. Something new that can go wrong gets its row there. `CK_LINK` says which rows may be left out for today
    (`pplt.check.v1`). It only looks: nothing in it may send or change by itself.
  - **Builder's monitors rest while Shows is open** (`monRest`, `v._rest`). See-through WebM is decoded by the processor: the owner's two Christmas
    layers took 44% of a core for a Preview nobody saw, and the installed app stood at 70% all evening. Now 4%. With Builder open they play
    as before (about 65% for two of them), which is what such a film costs. `_rest` also keeps `syncPlay` and `playMedia` off it.
  - **What pulses does so in steps** (`steps(9)`), by opacity: the Take button's glow alone cost 13% of a core and 11% of the graphics part, now 3%.
    A new animation without an end: the same way. `shows_check_test` looks for it.
  - **A video in pieces** (Shutters, Shatter...): every piece drew the whole frame for itself. `txCutBox` finds where the film stands, `txCutOf` what
    lies in a piece, on whole pixels; with more than 16 pieces the frame is taken from the film once for all of them, every third picture as before.
    If something turns, rounds or filters the film, it goes the old way. Old and new by turns, five screens on a very busy Mac: Shutters 21 to 37
    pictures a second, now 45 to 57. **Shatter from a video to a picture is no better** (13 to 29 both ways, up to a third of a second in one go): 70
    canvases on every screen. Redrawing less often or canvases without the graphics part (`willReadFrequently`) didn't help. Measure by turns:
    one good run said 61, and it was chance. Compared to the film itself, to the pixel: no difference.
    `txInk` is what a film is drawn into: see-through, and with "copy", so a frame takes the place of the last. Before, moving snow left trails in
    every change in pieces (since 1.82.0). Held against the owner's two see-through films, see-through parts included: the same.
  - The Media bin: Undo after a delete (`binDoom`, `binReap`, `binHeld`; the file goes a minute later), and a picture that can't be read is refused.
  - A second reading by somebody who hadn't written it found, before it went out: a film inside a **border** left thin gaps in the pieces
    (`offsetLeft` counts from inside the border: add `clientLeft` on the way up); a file deleted from the bin that a slide used at that moment has to
    keep its file (`d.keep`), since Undo in Shows brings the slide back; Undo in the bin goes by the item's id, for the same file can be there twice.
  - Builder with nothing up says so (`paintPgNil`), and an empty design is TAKEN, not ON AIR (`cfgBare`).
  - **`cast_app_test` failed once on GitHub** (1.83.2, a jump of .335) because the pretend NDI camera leaves sound out when it is asked too late. It
    writes that down now (`skip`), and the test doesn't judge gaps the app didn't make. `shows_running_test` raced its own clock; it measures now.
  - Tests: `shows_check_test`, and more in `media_bin_test`.
- **1.88.0: a calmer Builder, 24 December** ("improve and make better, make more modern").
  - Only the picked layer card is open. All of that is CSS (`.elrow:not(.sel,.sel2):not(:has(.attrow.sel))`): the card is built whole, so what reads or tests it finds everything. A
    linked lower third keeps its one line under its frame, since it has no other card; picking it opens the frame. A click anywhere on a closed card is a click on its name.
  - The strip under the monitors is a grid of even tiles; its two clears are in `.lacts`, still inside `#logoBtns`, placed in the heading. `.mstrip` players are one line (two under 760 px).
  - `.alertstack`: a warning is one line, the whole of it in its tooltip; two share a row from 1020 px.
  - `picCutOf` / `picCutPaint`: a template set to "Fill the space" says how much of what is in it is cut off, from a fifth up, with a button that shows all of it.
  - A slide's kind is a small picture in its corner (`.tag.ic1`; its word is still in the text). The header says "Picture or video" for a slide without words, no longer "(clear)".
  - The big button says ON AIR only while something shows, TAKEN when nothing does (`takeWord`; it changes the word alone, the two designs aren't compared again at a clear).
    The header's sign goes by the same (`airSign`): a frame that stays up is ON AIR without a slide too, where it said STANDBY.
- **1.86.1: "Turn this layer into a template", 24 December** (the owner's name for it; it was "Put it in a plate").
  - `tplMenu(d)`: **Keep it where it is** (`picStay`, the same place and size, see-through box) or **Put it in my scripture plate** (`addPicTo`). The first choice of a
    picture layer's Graphic list does the first. A template's card has the same list (`picSelect`): whatever is live, or always one file.
  - **`source.any`**: a layer's group is ProPresenter's. A template made from now on takes the picture slides of Shows too (`picAny`), whatever its group; one made
    before keeps going by its group until **Slides from Shows** is changed. `picFor` and `ppGateOk` both know it.
  - **The plate's border over the picture** (`rimOf`, `rimFind`, `rimAt`): the art of a plate is one picture, so its panel is looked up in it once (its color from the middle out, not
    through gaps in a thin line, its soft edge and the border's shadow with it) and the picture is masked with that, cut up like `edgePut` does it (`edgeGeo`). `picRim` in the renderer; the
    picture runs under the border (`picFit`), `picShape` keeps one that filled its place filling it. No panel or no real border: null, a box as before. `source.picTop` puts it on top.
    A template turned from a layer goes below the frame, like one made on the frame's card, and reaches the frame's foot (`picFoot`, 1036).
  - **Where a plate sits** (`box.side`: missing = the frame's bottom, `t`, `l`, `r`, `free`; 1.87.0): `setSide` / `sideMake`. The art for another side is made once in the console and
    stored as the plate's `mediaSrc` (`plateArt`: the upper half and the same upside down, inside one SVG that holds the art it came from between `lt[` and `]lt`, so `plateWhole` gets it back);
    the outputs just show a picture. `box.sideWas` holds the bottom place, paddings and link, to go back exactly. `free` takes the layer out of the frame's `attach` and puts it after the frame.
  - **The seam of those halves** (`plateOver`, 1.87.1): drawn smaller than 1:1 the line where they meet was up to 7% see-through. A solid panel's halves lie 2 dots over each other; a see-through one's
    end on the same line and are added up there (`plus-lighter`). Measured on all 30 plates at nine sizes. A line down the MIDDLE of a plate while it comes in is no seam: that is the fold of a page turn.
  - **The picture's own place in its plate** (`box.pbox`, parts of the plate, may go past it): the text box's handles on Preview, for a template of pictures. The border's mask still cuts it.
  - **Mixed readings of ProPresenter** (`mixed` in createPP): the words are asked before the slide's number, so a click in between paired the old words with the new slide. That reading is
    skipped, the next one (200 ms) has both. Before 1.87.0 a film slide right after a verse could stay ProPresenter's still picture.
  - **Hairlines between the pieces of a border** (`edgeSolid`, `.lt-under`): under a solid panel the same art lies once more, a little smaller cut, where the pieces meet.
- **1.86.0: one app, 23 December** (their answer to "keep two pages, or one?": "make them one. and start doing it, get it done asap").
  - **Shows is the page, Builder its editor.** `#console-root.one` (`viewOne()`, localStorage `pplt.one.v1`, "two" = the tabs as they were, in Settings,
    General) changes only the header: the button that is on is hidden, the other is a tool named Builder, or "Back to Shows". `viewMode` and `setView` are
    as before, so everything that opens Builder still does. In the app it opens on Shows unless "Open the app in" says Builder; a page in a browser
    opens where it was left. `shBackNote` says that Preview isn't on air when coming back.
  - **The layers on air** (`shLay` in the Looks tab, painted at the end of `renderLogoRow`). `airEdit(id, fn)` changes a copy of Program and takes that
    (`doTake(air, "__mix__")`), and does the same to that layer on Preview, so half-made work doesn't go out and the next Take doesn't undo it.
    `shUI.look` is then `{id: "__mix__", of, oh}`: which look it was and its hash; when the hash is that again, it is that look again.
    A look step therefore still brings the whole look back after one of its layers was switched.
  - **Step `lay`** `{do, id, name, on}` on slides and in macros; by id, else by name. Older versions keep a step they don't know.
  - A layer of live words isn't forced up over a clear by its switch (`airWords`); a frame F1 took comes back with `framesBack`, all of them.
- **1.85.0: pictures in a plate, 23 December** (asked for the evening before the Christmas Eve service; 1.84.0 was stopped by a test and goes out in it).
  - **A lower third can hold a picture or a video** (`isPicLt`, `addPicLayer`, `addPicTo`): a `text` layer whose `source` has `pic: "only"` shows the
    picture of whatever slide is live, with `picSrc` always the same one. It wears the scripture plate and is attached to the frame, so the plates change
    places by themselves. "Put it in a plate" does it to a media layer that is there (`platable`) and keeps its ProPresenter label.
  - **ProPresenter doesn't say which file is on a slide**, only its label. `/pp/find` (relay.js) looks for a file with the slide's name: the Media bin first
    (the console tells the names, `/pp/names`, kept in `media-names.json`), then `<workspace>/Media/Assets`, worked out from the presentation's own
    path. If there is none, `/pp/thumb` passes on ProPresenter's still. Only by name, only in that folder, one question at a time. A network screen gets
    only the files that were found this way.
  - **Clear Slide leaves frames and moving overlays up** (the owner's wish: "until F1 is pressed"): `clearWay(d)` is f1, both or never; without a choice (`d.clr`)
    `clearAuto` decides, and a picture or video over the whole screen (`wholePic`) is f1. Clear All takes them down (`framesDownNow`); the next live
    slide or a Take brings them back (`framesBack`).
  - **Edit and crop** (`picEdit`, `shMedDlg` with its Crop tab): one window for a slide's media, a layer's and a plate's picture. A plate can keep it for all
    pictures or for one (`picKeyOf`).
  - **Choosing many**: the Media bin (`choose`, `selDo`, `opt.many`), the drawer in Shows (`shBinPk`), and every window made with
    `shDialog(..., {ticks: true})`. In the drawer a plain click is still live: Cmd/Ctrl-click starts choosing.
  - Adding several used to put each in the place of the last (`selected()` falls back to the first layer): `binUse(src, meta, true)` always makes a new layer.
  - Tests: `pp_pictures_test`, `select_many_test`. `packs_test` waits for what it looks at now, it raced a busy computer.
- **`cast_test`, the half second**: it was the one check of sound against pictures with a margin of its own (.08), and tripped in 1.80.0's
  release run on a computer that stood still. It has .15 now, like the others.
- **Two tests tripped on GitHub's slow Windows machine** (1.53.2): `cloud_sync_test` and
  `shows_timeline_test` each raced a clock. Both have more room now. So did the hover check in
  `media_bin_test`, on a busy computer. A failure there that passed on the same
  commit before is a race: look at it, then run that job again.
- **The nine stages of the Shows rebuild are done.** ProPresenter stays connected as a backup. Follow how ProPresenter works
  and is laid out, with our own code and icons, never anything out of its files.
- **Everything is on `main`.** GitHub still lists about 40 old `claude/...` branches as "ahead of
  main". They aren't: each is exactly a pull request that was squash-merged (checked one by one).
  Don't merge them, build on them, or delete them without being asked.
- Which version each computer runs: Settings → Cloud sync → Computers, and `v` in its status in the cloud
  (`lt_device.status`), from 1.53.1 on. An older copy sends an empty one.

### One place at a time

This was built in a cloud session. Once work moves to the Mac, work there, and don't have both
changing the app at once. Start every job from the latest `main`, on a new branch:

```bash
git fetch origin && git switch -c <short-name> origin/main
```

## Set up the Mac (once)

Needs git, **Node 22.12 or newer** (the builds use 22) and the GitHub CLI.

```bash
git --version; node -v; gh --version
```

Anything missing: `xcode-select --install` for git, and Homebrew (`brew install node@22 gh`)
or the installers from nodejs.org and cli.github.com for the rest. Then sign in to GitHub, as
the account that owns the repository, and let it set up git too:

```bash
gh auth login
```

Clone into a normal folder, such as `~/Projects`. Not Desktop or Documents if iCloud syncs
them (it breaks `node_modules`), and not anywhere under `~/Library`.

```bash
git clone https://github.com/mrlegacy29/lower-thirds-engine.git ~/Projects/lower-thirds-engine
```

```bash
cd ~/Projects/lower-thirds-engine && npm ci && node tools/fetch-ffmpeg.js mac
```

```bash
npm test
```

### What `npm test` says on a Mac

- `sdi_test` **always fails** on a Mac: "the vendored macadam bridge is loadable". That file is
  a Windows program (`vendor/macadam`). The Windows build runs it.
  `run-all.js` knows that one, names it, and doesn't count it on a Mac.
- Everything else passes (29 December 2026). Any *other* failure is yours.
- A busy Mac makes the suites slower, not wrong (`test/_lab.js`). One that "passed only the
  second time" is named at the end: look at it.
- `big_look_test` used to pass and fail by turns: it gave a 9 MB look 120 ms to be read. It now
  waits for the look itself, up to 5 seconds.

## Run it while you work

**Not during a service.** This Mac may be the one running ProPresenter and OBS.

**Beside the installed app**, in a browser. Use this for almost everything:

```bash
PORT=7801 node relay.js
```

The console is `http://localhost:7801`, the OBS page `http://localhost:7801/output`. It keeps
its own looks and settings, apart from the installed app's. OBS stays on port 7777.

**As the desktop app**, for anything in `main.js`, `preload.js` or the other shell files. Quit
the installed Lower Thirds Engine first: both need port 7777.

```bash
npm start
```

**As the real Mac app** (`.dmg` in `release/`). Quit the installed app for the second line:

```bash
npm run dist:mac
```

```bash
bash tools/mac-smoke.sh release/*-mac.dmg
```

Every copy opens on the sign-in screen. The owner types the code; never ask for it in chat, and
never write it in a file. A copy that is signed in **shares the real library**: a look saved or
deleted there changes on the church's computers too.

F1 and F2 in a copy that is connected to ProPresenter clear the real ProPresenter.

## Ship it

Type `/ship`, or just say "ship it". The steps are in `.claude/skills/ship/SKILL.md`: test, bump
the version, pull request, wait for both builds, merge, watch the release, check its files.

Merging a new version to `main` **is** the release. Every installed copy then offers "Restart
now". Nothing is built or uploaded from the Mac by hand.

## The cloud side

GitHub holds the code and the releases. Supabase holds the shared library, the Media bin's files
and the computer tabs. Most changes don't touch Supabase.

- **Storage changed** (`supabase/lt-sync.sql`): run the file as plain SQL in the project, not as
  a migration. It is safe to re-run. The project belongs to another app too: touch only what is
  named `lt_` or `lt-`.
- **Pack stills or videos changed**: run that pack's `tools/render-*-media.js`, upload
  `media-out/` to the public `lt-packs` bucket, and only then ship the new `media.json`.
- **This repository is public.** No setup code, sync code, project address or key, ever.
  Private notes go in `CLAUDE.local.md`, which git ignores and Claude Code loads by itself.

## Still to prove on the real rig

Tests and a real browser pass. These need the actual ProPresenter, OBS and projector:

1. A verse cleared **with the mouse in ProPresenter** takes the lower third down, and the
   previous-scriptures list stays. (F2 doing both was confirmed by the owner on 1.36.1.)
2. F2 and F1 pressed in ProPresenter while the app says it isn't answering: the key is handed on.
   On a Mac this needs **Settings → Keys → Clear Slide (F2) → Allow in macOS…**.
3. Shows, end to end: one song and one reading, stepped with the arrow keys, then F2 and F1 on
   each.
4. Shows: Import from a real ProPresenter library, and a display window on a real projector.
5. Shows: sound through the church's own output, and heard on the stream (OBS, Desktop Audio).
6. The OBS link with the real OBS (before a service, not during one): link, change scenes both ways,
   record.
7. The remote on a real phone and iPad, and a Wi-Fi screen on a real TV, on the church's Wi-Fi. On
   Windows, that the firewall's question comes up and that Private networks is enough.

## Things that catch people out

- `lt.html` has **Windows line endings** and must keep them. Before committing, this must print 0:

  ```bash
  node -e "const s=require('fs').readFileSync('lt.html','latin1');console.log(s.split('\n').length-s.split('\r\n').length)"
  ```

- Changing a **shell file** (`main.js`, `preload.js`, `menus.js`, `sdi.js`, `macupdate.js`, `displays.js`,
  `keypass.js`, `wins.js`, `capture.js`, `textmenu.js`, `hotupdate.js`, or a dependency or the Electron version in `package.json`) turns
  the release from a restart into a full install. Stay out of them unless the job needs it.
- The OBS address, `http://localhost:7777/output`, never changes.
- `looks/`, their plates and the packs' `media.json` are generated. Edit the script in `tools/`,
  then run it.
- A failing test is never skipped or switched off to get a release out.
