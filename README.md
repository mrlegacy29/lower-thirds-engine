# Lower Thirds Engine

A desktop app that turns **ProPresenter 7** into broadcast graphics for **OBS**
and **ATEM** — scripture + reference, names/titles, sermon bullets, auto/manual
event lists, and media overlays — with a Preview/Program switcher and an OBS
output that auto-syncs so its URL never changes.

It's a single-file graphics engine (`lt.html`) wrapped in Electron, with a small
in-app relay and GitHub-Releases auto-update.

---

## For operators (using the app)

1. Install it from the [Releases](../../releases) page.
   **Windows:** run **Lower Thirds Engine Setup.exe**. (First launch shows a Windows
   "unrecognized app" notice → **More info → Run anyway**; that's expected for an
   unsigned build.) **Mac:** see [Installing on a Mac](#installing-on-a-mac).
2. Open the app. The operator console loads.
3. In ProPresenter: **Settings → Network → enable**, note the IP + port (ProPresenter on
   the same computer: the IP shown there works, and so does `localhost`); enter
   them in the console under **Settings → ProPresenter** and Connect. A new
   install starts with the church's setup already filled in: **127.0.0.1** (ProPresenter
   on this same computer) on port **51242**. Each computer keeps its own address (Cloud
   sync doesn't carry it), and the port is whatever that computer's ProPresenter shows
   under Settings → Network. If the header says ProPresenter isn't answering, **Settings → ProPresenter → Status** says
   why and what to do (see [When ProPresenter won't connect](#when-propresenter-wont-connect)). (With no address at all the header reads **ProPresenter: not set up**; click
   it to go straight there.)
4. In OBS: add a **Browser Source**, URL **`http://localhost:7777/output`**,
   1920×1080, and turn **off** "Shutdown source when not visible." The console walks
   you through it: **Settings → Screens and OBS → OBS** has the address with a **Copy** button and
   the six steps (they fold away once OBS is connected). (Menu **File → Copy OBS
   Address** copies it too.) The header's **OBS** light says **OBS: connected** once
   OBS itself is listening; until then it reads **OBS: not connected** and a bar under
   the monitors says what to do.
5. Build your look in **Preview**, hit **Take** to send it live to **Program**
   (and OBS). The Take key, under the Program monitor, lights up red and reads
   **TAKE TO AIR** when you have changes to push; when Program already matches
   Preview it goes dark and reads **ON AIR**. **Ctrl+Enter** (**⌘+Enter** on a Mac)
   presses it from anywhere in the console.

**F2 (Clear slide)** takes the slide and its lower thirds off air. The running lists
(the Scripture reference list and the Event list) keep their title and their entries, and
**frames and moving overlays stay up**: a picture or a video over the whole screen, like the
Christmas frame or the snow, stays until **F1**. That's the state you sit in between sermon points. **F1 (Clear everything)** ends the
session: everything goes, lists, logo and all. Both are transient — the next
live slide brings every element back with nothing to re-arm. If one element
should do something else (a countdown, a watermark), choose it under **When cleared** in its
*Display & layering* panel, or with a right-click on it: *F1 or F2 takes it down*, *Stays up
until F1*, or *Never comes down*. ProPresenter
can only tell the two clears apart when something besides the slide is on
screen (a background counts), so pick the detection rule under **Settings → ProPresenter
→ Clear keys pressed in ProPresenter** and watch the live layer readout while you test.

### Installing on a Mac

1. From the [Releases](../../releases) page, download
   **Lower-Thirds-Engine-&lt;version&gt;-mac.dmg**. It's one file for every Mac (Apple
   Silicon or Intel), macOS 12 or later.
2. Open it and drag **Lower Thirds Engine** onto **Applications**.
3. Open it from Applications. **The first time**, macOS says it "could not verify"
   the app: it's signed, but not registered with Apple (that needs a paid Apple
   developer account). Click **Done**, open **System Settings → Privacy & Security**,
   scroll down and click **Open Anyway**, then enter your password. On macOS 14 or
   earlier you can instead right-click the app → **Open** → **Open**. Or do it in
   Terminal:
   ```bash
   xattr -dr com.apple.quarantine "/Applications/Lower Thirds Engine.app"
   ```
   After that it opens like any other app.
4. When macOS asks whether it may find devices on your local network, click
   **Allow**. That's how it reaches ProPresenter.

Closing the window leaves the app running in the Dock, so OBS keeps its output;
quit with **⌘Q**.

**Updates on a Mac** download by themselves, then the app shows **Update ready →
Restart now**, and restarting is the whole update (see
[Updates: a restart, not a reinstall](#updates-a-restart-not-a-reinstall)). Only if
the app can't replace itself (it's still running from the installer window, or it sits
in a folder your account can't change) does it fall back to the old way: **Install**
opens the installer, and you drag Lower Thirds Engine onto **Applications** and choose
**Replace**. Either way the app downloaded the update itself, so it opens straight away,
without the Open Anyway step.

### Same looks on every computer (Cloud sync)

Type the same **sync code** into each PC (say the stream PC at church and the
laptop at home). Your saved looks then stay the same everywhere: save, change,
rename or delete a look on one PC and the others have it within about 15 seconds.
The look tiles in Shows update by themselves. There's no account and
no password: the sync code is the key.

- **Each PC:** open **Settings → Cloud sync**, type the **Sync code** (a word or a few;
  capitals and extra spaces don't matter), give the PC a name ("Church PC", "Mac") so
  the other computers can show where a change came from, and click **Connect & sync**. The
  long setup code (one line starting `lt-sync:`) works in the same box.
- **Another computer later:** on a computer that's already syncing, **Copy sync code** gives you
  what to type on the new one. Looks that already existed on both PCs are matched
  by name, not doubled. If the same name has different content, both copies are
  kept and this computer's copy is named after it.
- **Keep the sync code private**, like a password: anyone who has it can change
  these looks. If it gets out, make a new one (below); every computer then stops
  syncing, keeps its looks, and picks up where it left off once the new code is
  entered.
- **What syncs:** folders, saved looks (imported images travel inside them),
  and the ProPresenter label list. So at home you can bind a look to a label you
  only saw at church.
- **What stays on each PC:** Preview, Program, the ProPresenter connection, SDI and
  the hotkeys. An image or video *linked* from a file on the PC doesn't travel, so
  the other computer needs that file too. To see and work another computer's Preview and Program,
  use its tab over the monitors (next section).
- **No internet?** Nothing changes on air. The console keeps working from its own
  copy, and anything you changed goes up when the connection is back. The pill
  under the app name shows **Cloud: synced** / **offline** / **problem**.
- **Both PCs changed things?** Each look is merged on its own. Changes to different
  looks on the two PCs are both kept. A look deleted on one PC and edited on the
  other is kept. If both PCs edited the *same* look, the edit that syncs last wins.
- **Stop syncing** (in the panel) only forgets the code on that PC. Its looks stay,
  and nothing changes anywhere else.
- **Undo a bad change:** the database keeps the last 40 versions of the library
  (`lt_library_history`).

Setting up a database: any Supabase project works, including one that already runs
something else. [`supabase/lt-sync.sql`](supabase/lt-sync.sql) adds only its own
five `lt_` tables, `lt_` functions, two Storage buckets (`lt-media` for the Media bin,
private, and `lt-packs` for the ready-made packs' pictures and videos, public) and two
`lt_` Storage policies. It changes nothing else (no logins, no other tables or buckets,
no migration history). Run it once in the project's SQL editor, then:

```sql
select public.lt_library_key('Lower thirds', 'https://<ref>.supabase.co', '<publishable key>');
```

It returns the setup code. Run the same line again to replace the code.

A **short sync code** stands in for that long setup code. The app carries the library's
setup code *encrypted* with the short code (`CLOUD_CODES` in `lt.html`: AES-GCM, with a key
stretched from the short code by 600,000 rounds of PBKDF2), so typing the right word unlocks
it on that PC and nothing readable is in the app or this repository. To make one:

```bash
LT_WORD='<the short code>' LT_SETUP='lt-sync:...' node tools/cloud-code.js
```

and put the entry it prints in `CLOUD_CODES` (then release, so every computer has it). Never commit
the short code or the setup code themselves. The app is public, so a short code is only as
private as it is hard to guess: pick a few unrelated words, not one common word. To retire
one, replace the setup code (above) and make a new entry. The public
key can't read or write the tables at all: every call goes through a function that
needs the sync code, and the database stores only a hash of it. The same goes for the
bin's files: Storage lets a PC read or add a file only inside its own library's folder,
and only when the request carries that library's sync code. Files are never changed or
deleted through the app, so a leaked code can't destroy them.

### Working another computer from this one (computer tabs)

With Cloud sync on, every computer on the same sync code gets a **tab over the
monitors**, named after it (the name in **Settings → Cloud sync**). Say the Mac runs the
stream and the Windows PC is at the back of the room: either one can work the other.

- **Click the other computer's tab.** Its Preview and Program fill the two monitors,
  outlined in violet, and the titles say whose they are ("Preview · Mac"). Everything
  you do on Preview here happens to *its* Preview: drag, restyle, add or delete layers,
  load a look, Undo. Its operator sees the change within a couple of seconds.
- **TAKE** reads **TAKE ON MAC** and asks that computer to take: it sends its own
  Preview to its own OBS, exactly as if someone pressed TAKE there. **Clear slide (F2)**,
  **Clear everything (F1)** and **Clear scripture list** are done by that computer too. Your own
  OBS is never touched from another computer's tab, and the global clear keys (pressed
  with ProPresenter in front) always act on the computer they were pressed on. What is
  on Preview when TAKE is pressed is what goes on air: what you type right after waits
  until the other computer has answered. While somebody over there is in the middle of
  typing in that same Preview, it isn't taken and the line under TAKE says so, so half a
  name never goes on air: press it again when they pause. Leave the tab, or close the app,
  a moment after a change and it still gets there (after a close, at the next start).
- **Back to your own tab** puts your own Preview, Program and Undo back exactly as you
  left them.
- **Both editing at once?** Each layer is merged on its own, and inside a layer each
  setting: one moves a layer while the other recolours it, and both stay. If both change
  the very same setting, the computer it's on wins. A change coming in waits while you
  are dragging, in a menu or a dialog, or typing.
- **Copy and paste a layer between computers:** select it, **Ctrl/⌘+C** (or right-click →
  **Copy layer**), open the other tab, **Ctrl/⌘+V** (or right-click → **Paste**). A link to
  a layer the other computer doesn't have is let go.
- **Copy all layers to …** (beside the tabs) makes another computer's Preview the same
  as the one on screen. Its Program and its ProPresenter address stay its own, and one
  Undo there puts its Preview back.
- **Copy settings to …** hands over the clear keys, the clear rules and the seasonal
  pack choices.
- With [more than one builder](#more-than-one-builder), another computer's tab opens with its Builder 1. The row over the
  monitors shows [all its builders](#the-builders-of-every-computer), live or not: click one and it is on the monitors, with its
  own Undo. Edits, **TAKE** and **Live** are for that one, on that computer.
- A grey tab is a computer that hasn't been seen for half a minute: its Preview can still
  be edited (it picks the change up when it's back), but it can't take. Right-click a tab
  to **Rename** or **Hide** it; **Settings → Cloud sync → Computers** shows them all, with
  **Show tab** and **Forget**.

The ProPresenter address and the safe-area guides are always this computer's own, on
every tab. The OBS output page never takes part: only the computer it belongs to ever
sends it a Program.

### Media bin: your pictures and videos, in folders

**Media bin** in the side panel (**Open Media bin**) is one place for the show's
pictures and videos: logos, backgrounds, worship loops, sermon graphics.

- **Add files:** click **Import**, or drag pictures and videos from Explorer / Finder
  onto the window. PNG, JPG, GIF, WebP, AVIF, SVG, MP4, M4V, WebM and MOV, up to 4 GB
  each. A picture that is damaged isn't added, and the app says which one. The bin keeps its own copy, so moving or deleting the original later doesn't
  break anything. The same file added twice is stored once.
- **Drop files or a whole folder** on Builder, on the Media bin or on the media strip in Shows. A folder becomes a folder of the same name, in the
  order of the file names. **Undo** takes it out again. More than 100 files are asked about first. On Preview, a single picture also goes on Preview.
- **Paste a picture** with Ctrl+V (⌘V). In Builder it is in the bin and on Preview; in Shows and in the Media bin it is only in the bin.
  What you copied last is what is pasted: a picture from another program, or a layer or slide you copied in the app.
- **The same file again** is not added twice: the app shows the one that is there. iPhone photos (HEIC) and PDFs can't be shown as they are; the app
  says how to save them as pictures.
- **Choose many:** click the cards you want; **Shift** takes all in between, **Ctrl/⌘+A** takes everything
  shown. **Enter** does the first button at the foot: **Add to Preview** (a layer for each), **Make slides** (a
  presentation with a slide for each) or, in a pack, **Keep copies in your media**. **Add to playlist…** is beside it. It is the same wherever pictures are
  chosen: for a playlist, a media playlist, props, the slide editor and motion overlays, and in the **Media** drawer of Shows, where a
  plain click still puts one up and Ctrl/⌘-click starts choosing. The lists for songs and for the ProPresenter import take Ctrl/⌘+A, Shift and Enter as well,
  and **Import** for looks takes several files.
- **It keeps itself in order:** what you import is filed by what it is: **Motion overlays** (snow, rain, haze, see-through videos), **Motion backgrounds**,
  **Countdowns**, **Videos**, **Frames**, **Lower thirds**, **Logos**, **Backgrounds** and **Pictures**. Pictures numbered one after the other (a sermon's slides) get a
  folder of their own under **Slides**, and a file with the name of one of your folders in it goes in that folder. The foot of the window says where things went, with
  **Undo**. Something dropped on a folder stays in that folder. **Organize…** at the top files what is still loose, and sorts a pack that was dropped in one folder into
  its kinds (**Christmas / Edge frames**); the same menu turns **File new imports by themselves** off. The first start with this does it once for the bin you have. Nothing is renamed or deleted.
- **Folders of your own:** **New folder**, then drag cards onto a folder in the sidebar, or select
  several and use **Move to…**. Right-click a folder to rename
  or delete it. A deleted folder's files move up to the top level and are not deleted.
  Star a card to mark it a favorite. **Favorites** lists them all.
- **Move to…** and **Delete** can be undone, with **Undo** at the bottom or Ctrl+Z (⌘Z). The Delete key deletes what is chosen, after a question that
  says which looks and presentations use it.
- **Another file in its place** (right-click in Shows) changes the slides. If saved looks or Preview still use the old picture, it says so: **Change them
  too** changes them, **Undo** brings all of it back.
- **Missing** on a picture or video means its file isn't on this computer any more: import it again, or choose another. With Cloud sync on it says
  **Coming from the cloud** while it is on its way.
- **Yours, and what comes with the app:** the sidebar has two parts. **Yours**: all your media, **Favorites**, **Recently used** and
  your folders. **Comes with the app**: the ready-made packs, the church's own first. A pack for another season (Christmas in July) is
  under **Other seasons** at the bottom until its time comes: Christmas from November 1 to January 6, New Year's from December 1 to
  January 15.
- **Nothing twice:** a file of a pack that also lies in your folders is listed once, under its pack. "185 copies of pack files put
  away. **Show**" in the sidebar brings them back. Nothing is deleted. One you renamed or made a favorite, or a copy you ask for from now on, stays in sight.
- **Find:** the box at the top looks through everything, yours and the packs (try "navy crest" or "santa"); show **All / Motion graphics / Stills**; sort by newest, name,
  size, or kind. Under **All**, the motion graphics come first and the stills under them. Each card shows the size, the length of a video,
  and a checkerboard behind a picture that has transparency.
- **See a video move:** point at a video's card (or Tab to it) and it plays, muted and
  looping, with a thin bar showing where it is. Move away and the still comes back. A pack
  video that isn't on this computer yet plays straight from the cloud (with Cloud sync set up),
  without downloading it. A layer's **Graphic** list does the same on Preview while you
  point at a video in it.
- **Use one:** **Use** puts it in Preview: on the selected Image / Media layer, or as a
  new layer (full-frame if it's a 16:9 picture or video). Out of a ready-made pack, a frame
  takes the place of the chosen frame and a plate that of the chosen plate. Anything else (a
  countdown, snow, gold dust) is a layer of its own, so the frame stays up. An Image / Media layer's
  inspector also has **Choose from the Media bin…**. A look that uses a bin file
  works in OBS like any other look, at any size, with no 5 MB limit.
- **Delete:** a deleted item can come back for a minute: **Undo** at the foot of the window. After that its file goes from this
  computer too, unless a look or a slide still uses it.
- **Download:** every card has **Download**, which saves the original under its
  name. **Download (.zip)** saves the selected cards, and **Download all (.zip)**
  saves everything in the current view, folders included.
- **Download for ProPresenter:** a WebM video (the transparent frames, plates and
  snowfall) offers **Download (.webm)** or **Download for ProPresenter (.mov)**.
  ProPresenter can't play WebM, and keeps transparency only in a few formats, so the
  app converts it on this computer to **HAP Alpha**, which ProPresenter plays with the
  transparency intact. It takes a few seconds (the status line shows how far along it
  is), and the file is big: about 300 MB for 30 seconds of 1080p. The last few
  conversions are kept, so asking again is instant. MP4s and pictures don't need
  converting: ProPresenter takes them as they are. The .mov's transparency is
  *straight* (not premultiplied): if soft edges look dark or haloed in ProPresenter,
  check the video's alpha setting. This is a desktop-app feature (the app
  ships its own copy of ffmpeg, a free GPL v3 program; its licence and where to get
  its source are in the app's `resources/ffmpeg` folder).
- **Storage:** the footer shows how much the bin uses on this computer. **Free … unused
  files** deletes copies that no bin item, saved look or pack uses any more. The files are kept in
  the app's data folder (`%APPDATA%\Lower Thirds Engine\media-bin` on Windows,
  `~/Library/Application Support/Lower Thirds Engine/media-bin` on a Mac).
- **On every computer (Cloud sync):** with Cloud sync connected, the bin's folders, names
  and favorites sync like looks, and the files follow. A file added at home
  uploads from that PC and downloads to the church PC by itself, and big videos go up
  in pieces. The footer shows what's still to upload or download, and **Sync files
  now** checks straight away. A file waits until the PC that added it is online
  again. Deleting a card on one PC removes it everywhere, but a PC keeps its copy
  while one of its saved looks still uses it. The files are stored privately with the
  library: only PCs with the sync code can see or download them.

**The packs that come with the app** appear in the same window, under **Comes with the app** in the
sidebar (or **Their pictures and videos…** under the three dots of the **Frames** tab under Preview). Each design is one card,
with its colors as dots: click a dot to see it in that color, click **Use** to use it. The row at the top says which kind of
thing is on the page: **Frames**, **Plates**, **Camera frames**, **Motion overlays**, **Backgrounds**, **Countdowns**, **Slates**,
**Medallion**, the same kinds in the same order for every pack. Under it are the choices for that kind: which
version of the church's frames (name and medallion, name only, medallion only, blank), what a plate is
for (scripture, song, picture, name), the shape of a camera frame, and Classic or Refined.

The long lists in Builder and Shows are the same: one line for each design with its colors as dots, in the same folders, and what you **recently
used** at the top. On a line, ← and → go through its colors.

The Christmas pack has every frame style, scripture plate, slate, snowfall and medallion
as a transparent PNG and as a video (looping WebM with transparency for the frames,
plates and snow; MP4 for the slates and the 5-minute countdown). It also has all 28
look files. Each item has **Download** and **Use**, a look has **Load**. **Download these…** at the top
is for everything on the page, in every color: **Have them ready on this computer** (so they work without the internet, with nothing
added to your media), **Download (.zip)**, or **Keep copies in your media**. The pictures and videos aren't inside the app (they're
big). Each one downloads the first time you use or save it, then stays on that computer.
They download through Cloud sync, so enter the sync code first. The looks work without
it.

### Routing by ProPresenter group (or slide label)

Name a position in ProPresenter — "Top Lower 3rds", "Bot Lower 3rds", whatever
you like — then bind an element to it with the dropdown beside its name in
**Layers** (or the same setting in the inspector). That element only goes on air
while a slide filed under that name is live, so one verse lands top, the next
lands bottom, and you never touch the app during a service.

**Use Groups.** ProPresenter publishes its whole **Settings → Groups** library
over its API, so a custom group you create there appears in the dropdown the
moment the app connects — before you have opened a single presentation. Slide
labels work identically, but ProPresenter does **not** publish its Slide Labels
library, so a label only appears here once the app has seen a deck carrying it.

The dropdown fills itself: the Groups library on connect, plus the groups and
labels of whatever deck ProPresenter has open — it does not have to be on screen,
so you can set up next Sunday's deck without presenting it. Anything it has ever
seen is remembered. If something is still missing, pick **Type a label…** at the
bottom of the list and type it; matching ignores case and stray spaces.

Bound elements stay visible in the **Preview** so you can still position them;
the **Program** monitor and OBS obey the binding.

In the dropdown, **L·** marks a slide label and **G·** marks a group — the two
can share a name and route differently, so the kind is always in the text. The
**● On the live slide** entries at the top bind to whatever ProPresenter has up
right now, without you having to remember how the slide was filed.

The same dropdown also answers the rest of "when does this layer show?":
**● Always live / on** keeps the layer up through Clear slide, Clear everything and
every slide change — perfect for the logo — and **○ Never show** hides it (same
as the eye). Picking a label or *Any slide* afterwards brings it back to normal
routing.

### Background image / video — three ways in

Every element's *Background image / video* panel takes media three ways, same
idea as OBS's media sources:

- **Import** embeds the file into the show file itself. Portable — an exported
  look carries it to another computer — but everything on a Take has to fit one 5 MB
  message, so this is for logos and stills, not loops.
- **Web URL** links to hosted media. Costs the look nothing.
- **Local file** links to a file on this computer — `C:\Videos\loop.mp4` or a
  `file:///…` URL (pasting either into the URL field works too). No size limit,
  so this is the way to run a big worship loop. The desktop app / relay serves
  the file to OBS, so it must be running and the file must stay at that path;
  a look exported to another computer needs the same file there.

A full-screen picture that is not see-through goes behind the rest. A see-through one stays in front.

### Motion graphics and motion backgrounds

A video layer (a snow or confetti loop, a moving background, a countdown clip) has its own
player, shown in three places: the layer's card, the **Playback** group in its inspector
(Content tab), and the **Motion** strip under the **On air now** tiles.

- **Play** (green) runs the clip in Preview; it turns amber and becomes **Pause** while it
  plays. **Play** after a Pause carries on from where it stopped. **Stop** takes the clip off
  Preview and back to the start, and **Play** after a Stop starts it again from the top.
- The **bar** shows how long the clip is, where it is now and how much is left. Click it to
  jump; with the bar selected, **← / →** jump 5 seconds and **Home / End** go to the start
  or the end.
- **At the end** says what happens when the clip runs out: **Loop** (the default), **Hold the
  last frame**, **Fade out**, **Fade to black** or **Cut off**. Fade out and Fade to black
  have a **Fade length** (0.2 to 5 seconds) in the inspector.

**Several motions at once.** Sway, pulse, glow and the others can run together on one layer: point at one in the list to see it on Preview, click to add it, click it again to take
it out. Each has its own speed and strength. **Comes in with** and **Goes out with** work the same way: a layer can fade, slide and zoom in at once.

**The player only changes Preview**, like every other edit. Play, Pause, Stop, a jump on the
bar and At the end all wait for **Take**; the player's status says where things stand:
*Playing · not taken yet*, *Paused · Take to send* or *Playing · on air*. Take sends the clip
playing (or paused) exactly where Preview has it, and the console's Program monitor, OBS
and the SDI output all keep to the same clock, so they stay in step. A clip that's playing
on air carries on through a Take that didn't touch it, and a Stop then a Take takes it off
air. The **On air now** tiles under Preview work the same way: switching a tile off
stops the clip in Preview, and the Take takes it off air.

To add one, use **Add a layer → Motion background** (full screen, behind everything) or
**Motion overlay** (full screen, in front of everything) and pick a video from the Media
bin, or press **Use** on a video in the bin: an opaque full-screen video goes in at the back,
a see-through one (snow, confetti) or one whose size the browser couldn't read goes in at
the front. One out of a ready-made pack goes behind the words and plates, and over a background that fills the screen. Motion layers stay up through **F2**, so the snow keeps falling while the lyrics clear.
**F1** takes them down with everything else; the next live slide or a Take brings them back. A layer
set to **Never comes down** (*When cleared*) stays through both.

**A video that won't play.** OBS's browser can't play some files, ProRes and HEVC `.mov`
files above all. The player then says so, and for a file in the Media bin offers **Make a
copy that plays**: the desktop app
converts the clip (H.264 MP4, or VP9 WebM when the clip is see-through, so the
transparency is kept), adds the copy to the bin as "*name* (plays in OBS)" and swaps the
layer onto it. A 30-second 1080p clip takes under a minute. It needs the desktop app
(which brings ffmpeg); in a plain browser the button says so.

**Counting down to midnight.** A countdown's *Count down to* takes **24:00** for midnight
at the end of today, for a watch night service. **12:00 AM** and **9:30 PM** can be typed too. After midnight it stays at zero, or at the words you chose for it.

### Your own colors and shapes

Every graphic can be made over: a frame, a plate, a camera frame, a moving one, a picture of yours. What you change is a new version; the one it was made from stays as it was.

- **Its colors.** Right-click it, **Colors and shape**, **Change its colors…** (or **Colors and shape…** on its card). Click a color, in the row or on the picture itself, and choose what it turns into: the color wheel, a number such as
  `#1d4ed8`, one of the colors beside it, or **Pick from the screen**. All shades of that color go along, so snow, folds and gilding stay as they were painted.
- **Its shape.** On the page **Shape**, drag a side of the frame on the picture to pull or push it, drag a round grip to bend a side, and round the corners inside and outside. Each has a slider and a box for a number too.
- **Its edges.** **Raised**, **Sunken** or **Ridge** gives it a bevel: how wide, how strong, and where the light comes from. **A line round it** draws an outline.
- **Its plates go along.** The lower thirds that belong to a frame get the same colors and edges. A plate you link to it later does too. **Change its plates too** turns that off, and **Leave the medallion as it is** keeps the colors of the medallion.
- **A moving frame** shows the new look at once as a still. The moving one is made in the background, which can take some minutes, and takes the still's place by itself. The card says how far it is.
- **Done** keeps it in the Media bin, in the folder **My versions** (its plates in **Plates** inside it), named by its colors: "Santa frame (blue and green)". Open it again whenever you like: it remembers what was changed.
  **Put everything back** is the first one again, and Undo takes the whole change back in one step.

The plates of the older Christmas and New Year's Eve frames are drawings, so for those there are colors only.

**Turn it.** Drag the round handle above a layer; with Shift it goes in steps of 15°. Or right-click, **Rotate and flip**: a quarter turn, half round, a small tilt, an angle you type, or flipped. **Straighten** puts it back.
**Pull its corners…**, in the same menu, moves one corner at a time, for a picture that lies on something or seems to lean back. Double-click a corner to put it back. In Builder both are also under **Layout**, **Turn and flip**.

**Every color box** in the app opens the same wheel.

From the **Media bin** and in the drawer of Shows, **Change its colors or shape…** makes a new version of a file without putting it on a layer.

### Matching layers to each other

Styling four positions to look identical used to mean setting the same ~30
controls four times. Open the source layer, hit **Copy this layer's look**
(bottom of the inspector), tick the layers that should receive it — per layer,
with an *All layers* shortcut — and paste. Background, media, animation, motion
and text styling transfer; content, position, size and ProPresenter bindings
never do, so each layer keeps its own job. Between different element types the
text styles map by role (main text → main text, secondary line → secondary
line). The paste is confirmed first, and nothing reaches air until you press
**Take**.

### Logo / slogan layer

Add a **Logo / Slogan** layer for a church logo, ministry name or strapline. It
rides above the lower thirds and carries text, a slogan line, and an image or
MP4 (drop a PNG in *Background image / video* and leave the text blank for a
plain logo bug).

Like everything else, **F1 / Clear everything takes it down** — and the next live slide
brings it straight back, still armed. Clicking its button on while the screen is
cleared forces the logo up anyway — for the post-service ident — and the next
live slide hands control back to ProPresenter. Choose **Never comes down** under
**When cleared** (or pick **● Always live** in its Layers dropdown) if it should ignore F1/F2 entirely.

### Templates: how a slide goes up, made once in Builder

A template is a layout made in Builder: your scripture plate, a plate for pictures, large song words, a name. In Shows you link slides to templates, and from then on a click
puts the slide up that way. The frame and the snow that are up stay up.

**Make one.** In Builder, the strip at the bottom has two tabs, **Templates** and **Looks**. **Hide**, at its right end, folds it to that one bar and gives the room to Preview; **Show** opens it again. Press **New template** and choose what it is for: **Scripture**, **Picture or video**,
**Song lyrics**, **Scrolling lyrics**, **Name and title**, **Points** or **Blank**. The first two start from the plates your look has. **From a layer on Preview** copies a layer you have already designed,
and **Turn this layer into a template** (right-click a picture or video layer) moves it out of the look. The template opens on Preview with the frame that is on air behind it. Change it as you
would a look; it is kept as you go. The bar above it has:

- its name and what it is for;
- **Goes to:** for each screen and output, the template, the slide as it looks, or nothing. Unless you say so, it goes to the stream and to every screen that shows your look, and a
  full-screen projector gets the slide as it looks;
- **ProPresenter:** ProPresenter's slides can go in it too: every scripture, every picture, every song, or only certain groups or slide labels;
- **…:** whether the frame is behind it or in front of it, and whether the slide's own background shows as well;
- **With:** the slide you see it with. The arrows go through the slides that are linked to it;
- **Done:** the look that was on Preview comes back.

In a small window, **ProPresenter** and **What it is for** are in the **…** menu.

A template that is on air stays there as it was until you press **TAKE TO AIR**.

**From a slide.** Draw a frame or a lower third on a slide in Shows (a **Blank slide** is the easiest start), then right-click it, **Look**, **Use it as a template in
Builder…**. In the editor it is under **Save as**. The window shows every part of the slide and what it does when another slide goes in the template: it stays, takes the slide's words, or takes its picture. It opens in Builder.

**Link slides.** In Shows, right-click a slide, then **Template**. Pick one, or two: a verse in the scripture template and its picture in the picture template go up with one click.
The same menu is on several slides at once, a group, a whole presentation (also the button over its slides), a picture in a playlist, a file in the media drawer, and in the Bible panel.
Everything in a playlist or a library folder at once: right-click its name, **Link to a template**.
A slide follows its presentation unless it has a choice of its own. Linked slides have a small mark.

**A slide with no template** goes out as it looks in Shows, full screen. Looks, themes and macros work on it as before. For a screen that should take its slides through the look's own
lower thirds instead, choose **The look on air in Builder** under **Screens**.
On the stream a song with no template comes up large, unless the look on air has a place for it. **Screens** says so on the stream's card, and
**Choose a template…** there links the song that is open.

**The first start with templates** does this once: the scripture plate and the picture plate of your look become templates, and every slide that went in them is linked to them, so it looks the same.

**Samples.** Seven sample templates come with the app, beside the ones you made: a slideshow, two pictures, pictures in a row, a verse with a picture, song words, scrolling lyrics, and a name and title.
No slide is linked to them until you do it. Open one to see how it is made, change it, or delete it. **New template**, then **Add the samples**, brings back what is missing.

### Several pictures and videos on one slide

One slide can hold up to 60 pictures and videos. To make one:

- **+**, then **Slideshow from the Media bin…**, and pick as many as you like;
- or right-click a slide, then **Words and pictures**, **Pictures**, **Add pictures…**;
- or drop several files, or several from the media drawer, on a slide. Dropping one on a slide that already has one replaces it, and the message offers **Keep both**;
- or select slides that are a picture each, then **Put their pictures on one slide**. **One slide for each**, in the slide's **Pictures** menu, does the opposite.

The **Slide** tab shows them as a strip: drag to change the order, × takes one out, and a click opens that picture's own settings. Under it is how they show:

- **One after the other:** each stays for the seconds you choose, and a video plays to its end. **Start again after the last** can be turned off;
- **When I press Next:** Next, the arrow keys and the clicker bring the next picture, and after the last one the next slide. Previous goes back;
- **Side by side:** all at once. **In a row** and **Space between** set the grid.

**Between them** is the transition from one to the next. A slide with no words takes its pictures with it when it leaves. Behind words they are a background, and stay until another takes their place.

**In a template.** Click the plate in Builder; under **Content** it has the same choices, for every slide that is linked to it. A slide can still have its own. **From a slide with several** gives a
plate only the first picture, or the second, and so on, and **Another plate for the next picture** adds that plate for you. **Which pictures** can also be set to always the same ones, for a
slideshow that belongs to the template.

### A name, typed in

**Add a name**, at the foot of Shows: the name, the title and the city, and how it looks. It becomes a slide in the presentation
**Names** (also put in the open playlist, if you like), and goes up with a click like any other. **Put it up now** adds it and puts it on air in one press (**Put it on Preview**,
when a click goes to Preview). Nothing is changed in the ready-made design: a name typed on the design itself, in Builder, is only an example and isn't kept in it. A ready-made design that
was changed can go back: right-click it, **Put it back as it came**.

### Frames

**Frames…**, over the strip in Builder and first under **Add a layer**, opens every frame, pack by pack. The one you click goes on
Preview, over the whole screen. If a frame is there already, the new one takes its place; plates and pictures stay. **Take** sends it.

### A picture or video in a lower third

A lower third can hold a picture or a video instead of words, in the plate of your scripture lower third: pages of a book the
pastor reads, a title film, photos. For slides of Shows, make it a template (above). In a look, for ProPresenter's slides:

1. On the frame's card in Builder, press **+ Picture or video**, then **Whatever picture or video is live**. If you had already put a picture on as a layer, press
   **Turn this layer into a template**, **Leave it in this look** on that layer instead (or choose **Whatever slide is live** in its **Graphic** list). It keeps the ProPresenter group it goes by.
2. Under **Shows on**, choose the slides that bring it up, for example the group **Images/Videos**. Under **Which pictures**, leave
   **Whatever is live**: it shows the picture or video of the slide that is up in ProPresenter (and in Shows, on a screen that takes its slides through the look). **Always the same one…** keeps one.
3. Press **TAKE TO AIR**.

A verse brings up the scripture plate and the picture's plate leaves, and the other way round. **F2** takes the plate down and leaves the frame and the snow.

- **Size:** pull its corners on Preview, to any shape: the picture fills it the whole time. Hold **Shift** to keep the shape it has. **Fit its shape to the picture** makes
  it the shape of the picture that is in it.
- **How the picture fits:** click the template and a bar comes up beside it on Preview (its page and the right-click menu have the same). **Smart** fills every edge, unless that would
  cut off more than a quarter of the picture; then all of it shows, over a blurred copy of itself. **Fill** fills every edge and cuts off what doesn't fit. **Stretch** pulls the picture
  to the plate's shape. **Blur** shows all of it, with the blurred copy out to the edges. **Whole** shows all of it and nothing beside it. The bar also has **Zoom**, **Edit…** and
  **Put it back**. An ordinary picture or video layer has the same bar. **Settings, Media and fonts, Pictures in a template** is what a new template starts with.
- **Space around the picture:** none, unless you ask for it: the picture goes right up to the border (or to the plate's edge, when it has no border). The slider under the fits keeps some free on every side;
  **Each side on its own** gives left, right, top and bottom each their own. The words have the same under **Style** (**Space around the words**), and a plate you make larger or smaller
  takes that space along.
- **The border:** the plate's border lies over the picture's edges, along its own shape (snow, leaves, a gold line). Under **The plate's border** (also on the right-click menu) you can
  put the picture on top of it instead.
- **Move or resize the picture behind the border:** click the template on Preview, then click the picture in it. Drag it, pull a corner, or use two fingers (the wheel) over
  it. What goes past the border is hidden behind it. The template's page has the same as **Picture zoom**, **Left / right**, **Up / down** and **Border size**, and **Put it back**.
- **Where the plate sits:** **Sits on**, on the layer's card (also on the right-click menu as **Where the plate sits**), puts any plate on **The frame's bottom**, **The frame's
  top**, **The frame's left side** or **The frame's right side**. There it stays against that side and slides along it when you drag it. **Off the frame: anywhere, any size** gives it a
  border all round and lets go of it: drag it anywhere, pull a corner, or right-click it for a small picture in a corner.
  Going back to **The frame's bottom** puts it exactly where it was. It works for the scripture and name plates too.
- **Slides from Shows:** on such a screen, one that goes by a ProPresenter group also takes every picture and video slide of Shows. Under **Slides from Shows** you can keep it
  to the group's own name.
- **Edit and crop:** right-click it, **Picture → Edit…** or **Crop…**. Brightness, contrast, colors, ready-made looks and effects, and a frame you drag over the
  part to keep. For a plate that shows whatever is live, choose **Every picture in it** or **Only this one**. Any picture or video layer has the same window. It opens beside Preview, and
  Preview shows each change at once, on a real picture from your bin when nothing is live. **Shown with** picks which one; it is only for looking.
- **Where it looks for the file:** ProPresenter tells which slide is up, not which file is on it. So the app looks for a file with the slide's name, in the
  Media bin first and then in ProPresenter's own media folder on this computer. If there is none, it shows ProPresenter's still picture of the slide: a video
  doesn't move then. Import the video into the Media bin under the same name, and it plays.

### Clearing: F1, F2 and F5

| Key | What happens |
|---|---|
| **F1** | Everything off air: frames, snow, the scripture list and its title included. The app owns this key and clears ProPresenter itself. |
| **F2** | The slide and its lower thirds. Frames and moving overlays stay up, and so do the scripture reference list and the event list, with their entries and title. The app owns this key too and clears ProPresenter's slide. |
| **F5** | Clears the scripture list and its title on demand, from anywhere. |

On screen they are **Clear everything** and **Clear slide**: the two big ones under what is on air, at the right in Shows and in
Builder. **Clear everything** is lit whenever something is up that it can take down. While no slide is up but a frame or the
scripture list still is, the foot of Shows says so ("On air: Scripture list"), as the red **ON AIR** at the top does.

**Pressed Clear everything by mistake?** For ten seconds a note offers **Put it back**. It brings back the slide with the parts it had, its background,
props, messages, the announcement, the scripture list and the frames. No macro or action runs again, and the sound stays off. The button goes as soon
as anything new goes up. F2 and macros don't have it.

A layer that you put up over a cleared screen comes down with the next **Clear everything**, whichever way you clear: the key, the red button, a phone, a
macro or ProPresenter's own Clear All. F2 leaves it up. **Never comes down** stays up. If a clear still holds the screen when you press Take, the line over
the key says which layer is held down. **Put it up now** shows it at once; otherwise it comes with the next slide.

The first slide of a song after a verse says that the scripture list is still up, with **Take the list down**. It is said once for each list. Nothing
comes down by itself.

In the desktop app, **F1** and **F2** work the same wherever you press them, in ProPresenter
or in Lower Thirds Engine: the graphics come down at once, and ProPresenter clears its own
screen too. Normally the app asks ProPresenter to clear over its network link. While
ProPresenter **isn't answering** that link, the app hands the key press itself on to
ProPresenter instead, so one press still clears both.

On a Mac that needs one permission: **Settings → Keys and buttons → Clear Slide (F2) →
Allow in macOS…**, then turn on Lower Thirds Engine under **Privacy & Security →
Accessibility** (the newest macOS calls that page **Device Control and Data Access**). Until then, press the key twice while ProPresenter isn't answering: the
second press reaches ProPresenter. macOS may ask again after a full update of the app.

The app sees a clear made with the mouse in ProPresenter too, but only while ProPresenter is
answering.

**Why the app owns F1.** Measured against a live ProPresenter 21.2: triggering
Clear Slide and Clear All produces *byte-identical* status — all seven layer
booleans false and the presentation absent for both. Nothing in the API reports
which clear was pressed, so no app can tell them apart by watching. Instead the
app takes F1 and does the work: it empties the list here and tells ProPresenter
to clear every layer (its documented  call), so ProPresenter, this
engine and OBS all end up in the same state.

Both keys are configurable, or can be handed back to ProPresenter, under
**Settings → Keys and buttons**.

### More than one builder

Builder can hold up to eight builders, each with its own layers, its own Preview and its own **Take**. Use one for the
scripture and names, another for the frame and the snow, a third for a lobby TV, or keep one ready for later.

- **Add a builder** (the **+** over the monitors) makes a new, empty one. It starts as **Not live**, so nothing of it is sent
  until you say so.
- **Live / Not live**, beside each name, is the switch. **Not live** takes that builder off every output and leaves its layers as they
  are. Take still works there: it gets the builder ready, and **Live** sends it.
- The builders stay on one line. When there are more than fit, turn the wheel over them to see the rest.
- **On the same output they show together.** The tab on the right is in front. Drag a tab to change that.
- **Goes to** chooses the outputs: the stream, any of your screens, or several at once. **New NDI output for it** and **New OBS
  output for it** make an output with only that builder on it, see-through around it.
- **Follows slides yes / no** decides whether the slide that is up (from Shows or ProPresenter) shows in that builder's layers. **No** hides the
  layers that go by the slide (scriptures, songs, names, the slide's pictures) and leaves its frames, pictures, clocks and own words. The
  line under the buttons names the layers that are hidden by it.
- **In front of slides yes / no** decides what it does with the slides of Shows. **No** keeps its layers behind a slide's words and in
  front of its background, as always. **Yes** puts them over the whole slide, words and all: a frame, a logo, a name or a camera that
  has to stay in sight. Announcements, props and messages are in front of both.
- A **room screen** that shows only slides has nothing of Builder 1 until you choose it under **Goes to**. Any builder can go to one.
- **F1** and **F2** always count for all of them, on every output.
- Right-click a tab to rename, duplicate, move or delete it. A layer can be dragged onto another tab, or sent there from its
  right-click menu.
- **Copy to another computer…**, under **Where it goes** and in a tab's right-click menu, puts a builder on your other computers.
  Otherwise each computer has its own set.

#### The builders of every computer

Every computer on the same [Cloud sync](#cloud-sync) code shows which builders the others have, live or not, also while they are
switched off.

- **On the tabs over the monitors:** each computer says how many of its builders are live ("2 of 3 live"). Hold the mouse over it for
  their names.
- **On another computer's tab:** the row under it shows *its* builders with **Live** or **Not live**, also while it is off.
  - **Click a name** and that builder is on the monitors: its layers, what it has on air, its own Undo. What you change goes into it there
    within a second or two. Changes made on both computers at once both stay; where both changed the same setting, the computer it is on wins.
  - **TAKE** takes that builder there. What is open on that computer stays open. If the builder isn't live, Take gets it ready and **Live**
    sends it.
  - **Live / Not live** beside a name switches it on that computer. While the computer is off it only says how it was.
  - **While that computer is off** a builder can still be opened and changed. The changes wait in your library and go in when the app there is
    opened. **All builders** shows what waits, and **Take them back** drops it.
  - A builder can only be opened like this once the app on **both** computers has 1.135. With 1.134 there, a click opens **All builders**, where it can
    be copied. With an older version the row shows its Builder 1 and says why the others aren't there.
- **All builders**, beside the tabs, opens a window with every computer and a small picture of each builder, where it goes and how many
  layers it has.

Any of them can be copied from any computer to any other, this one or two others:

- **Copy**, then **Paste** at the computer it should go to, as often as you like. What is pasted is the builder as it was when you pressed
  Copy. **Ctrl/⌘+C**, **Ctrl/⌘+V** and **Ctrl/⌘+D** do the same for the one that is picked in the window.
- **Duplicate** makes one more like it on the same computer.
- **Copy to…** sends it straight to a computer. Pulling it onto another computer in the window does that too.
- The same is in the right-click menus of the builders and of the computers' tabs.

It is always added as a new one, **Not live**, so nothing on air changes anywhere. For a computer that is off it waits, and arrives when the
app there is opened. A computer shows its builders once the app there has 1.134 and has been open: before that only its Builder 1 is known.

#### Copy a builder to another computer

For several at once, or to put new layers in a builder that is there already. **From**, at the top, says which computer they come from.

Tick the builders, tick the computers, press **Copy**. The computers are the ones on the same [Cloud sync](#cloud-sync) code.

- **It is open there:** the builder is there within seconds, as one more tab.
- **It is switched off, or the app is closed there:** the copy waits in Cloud sync and arrives by itself when the app there is opened. Your
  own computer doesn't have to be on for that, and without a connection here it goes out when that is back. **On its way**, in the same window, lists what is still waiting, and **Take it back** stops it.
  A builder that is copied again before it arrived takes the place of the one that waits.
- **It always arrives Not live.** Nothing that is on air there changes.
- **If it has a builder of that name already:** **Keep both** adds it as a new one. **Replace its layers** puts yours on that builder's
  Preview: what is on air there stays until somebody presses **Take**, and **Undo** there brings the old layers back. The window
  remembers which of the two you used last.
- It goes to the output of the same name there, if there is one, and otherwise to the main output. **Goes to** changes that.
- Pictures and videos from the Media bin follow with Cloud sync. A file that is only on this computer, or a camera, has to be chosen
  there again: the window says so before you copy.
- An older version there gets it once it is updated. Up to eight builders fit on a computer: with eight there already it waits until
  one is deleted, or says so.

### Builders and Shows together

- **On and off, always at hand.** In Shows every builder has a switch under the clear keys, on every tab. A red dot means it is on. Click
  to turn it on or off; right-click for the rest: in front of the slides, where it goes, a look in it. The **...** beside them has all of
  them on or all of them off. **Program** in Shows is always what the output really shows: with Builder 1 off, the slide, the background
  and the other builders are still on it.
- **On a slide.** Right-click a slide, **Builders**, and pick one (or **All of them**): **Turn on**, **Turn off** or **Show a look**, done
  as that slide goes up. **Only while this slide is up** puts it back the way it was with the next slide, or with a clear. The same is
  in the **Slide** tab, and for several slides at once. A builder that you switch by hand stays as you left it.
- **In a macro** (or the calendar): **Add a step**, **Builder**. **All of them, as they are now** writes a step for each, so one press
  brings the whole set back.
- **A look in a builder** is one of your saved looks. What you are making on that builder's Preview stays there.
- On another computer a slide's builder is found by its name. One that isn't there is said once, and the slide goes up all the same.

The looks in the **Looks** tab, templates and single layers in a macro work with **Builder 1**. Every output's card in **Screens** says
which builders are on it.

### The console at a glance

The app itself is graphite, and what you have chosen is a light key with dark words on it. Colour is kept for what it means,
like the tally lights on a switcher, and for your own things (slides, groups, macros):

- **Red** is on air: the Program monitor, the lit Take key, LIVE layers and the header's
  **ON AIR** sign (lit while anything shows: a slide, a frame, a motion overlay or a background).
- **Nothing showing** on Program: a design has been taken, but none of its layers is up right now, as after F1
  or before the first slide. The big button then says **TAKEN** in place of ON AIR.
- **TAKE** in gray: before the first Take, or with nothing in the design.
- **Amber** is ready or waiting: READY layers, and Program's border when Preview has
  changes you haven't taken.
- **Blue** is Preview, and the handles of what you are moving.
- **Green** is a link that works (ProPresenter, OBS, Cloud sync).

One bar runs across the top in every view. In **Shows** it holds the tools too, so there is a single row over your slides.
Under Program, in both tabs, is a row of **small live pictures, one for each screen**: the projector, the platform, the lobby,
fill and key. The dot under each is green when it is going out. Click one for its settings; right-click it to black it out, to
turn a way out on or off, or to see it large. At the right of Program's name are the ways the stream itself goes out (OBS, SDI, NDI,
recording, live). **Live pictures** in that menu turns the row into names only, for a slow computer. The little arrow at the end of
Program's name makes Program small, beside the clear buttons, and gives the tabs below it the room.

In Builder, your saved looks are pictures along the foot: one click puts a look on Preview, two take it to air, and a
right-click has the rest. A layer's card is one line until you select it.

**Earlier designs** (**Settings → Backups and updates → Builder designs**, or the button in an empty Builder) has what stood on Preview before: the app keeps the design every
ten minutes while you work on it, before something else takes its place, when it goes on air, and a saved look before it is deleted or
saved over. Pick one to see it, then put it back on Preview. When something takes the place of a design you hadn't saved, the message says
so, with **Put it back**. Each computer has its own, from 1.83.2 on.

**Clicked the wrong look?** **Put it back** brings your design back on Preview, and puts what was on air before on air again. With clicks to Preview first,
nothing on air changes.

If the console's page or a projector's ever stops, it opens again by itself, and what is on air stays there.

Questions and messages come up inside the app. Timers, timelines and slides that go by themselves carry on behind them.

The bar at the top is the same on every page: **Shows** and **Builder** side by side at the left, then the tools (Edit, Bible, Themes,
Media, Screens and so on), and at the right a timer, the ON AIR sign, the ProPresenter link, the **OBS** light, Cloud sync and the clock. The OBS light is the real answer to "is OBS listening?": the app's server counts
the outputs connected to it, and each output page says what is showing it (OBS, a browser
tab, or the app's SDI output), so the light means OBS itself:

- **OBS: connected** (green): an OBS Browser source is listening.
- **OBS: not connected** (amber, with a red bar under the tools): nothing is listening.
- **OBS: not detected** (amber, with a bar): the output is only open in a browser tab
  (for example from **Open**), so takes won't reach the stream.
- **OBS: not in live scene** (amber): OBS has the source, but the scene it has on air
  doesn't show it (in Studio Mode, Program is what counts). Takes still go out and appear
  once a scene with the source is live. No bar: a pre-service scene without graphics is
  normal. OBS only reports this when the scene changes, so after OBS starts the light
  says connected until the first switch.
- **Output: SDI** (green): only the app's SDI output is running.
- **OBS: app server down** (red): close the app and open it again. The bar at the top says so too, and a Take that didn't get through says **NOT SENT**.

An OBS source that loaded from a version older than 1.15 still counts as OBS until it is
refreshed once. From 1.18, the OBS page reloads itself after an update. Click the light, or the ProPresenter or Cloud sync status, to open its settings. In **Builder**, Preview is the big screen in the middle, with
a small **Samples** button over it (Verse 1, Verse 2, a name). At the right, as in Shows, is what is on air, then how much of Preview isn't on air
yet, **Take to air** with **Revert** beside it, the clear buttons, and **Where it goes**: each screen with what it gets. **On air now** under Preview has
a switch for every layer. In a short window the pictures get smaller first, never the buttons. The **address for OBS** is under
**Settings**, **Screens and OBS**, with the steps for adding it: one address, updated on every Take while the
app is open. For an OBS on a computer without the app, **Make a link with the look inside it** (under
the steps) opens a row at the foot of the page with a **Standalone link**. A refused Take shows its reason in a red bar in every view (under the
tools), and so does an OBS that isn't listening
(with a **Copy OBS address** button). The × puts that one away until something changes.

**Showcaller** and **Simple** were removed in 1.38. Their one-tap look tiles are now
**Looks** in Shows.

The console uses Archivo, embedded in the app (SIL Open Font License 1.1), so it looks the
same on every computer, offline too. The OBS output is untouched: every graphic keeps its own font.

In a low window (the media drawer open, a small display) **Program** makes itself small and **Next** takes one line, so the
tabs below have room. The arrow beside **Program** decides for good; **Settings → Toolbar and layout → Usual widths** gives it back to the
app.

**The app in two windows.** Every window shows what is on air, whichever one put it up, and a line at the top says that another one is open. Opening a
second window changes nothing on air. A click in it goes on air as always. The sound of a video comes from the window that was used last.

**The app closed in the middle of a song?** Open it again. For 15 minutes a line says what was on air, with **Put it back**. Nothing goes up by itself.

### Any color there is

Wherever a color is chosen there are a few dots first, and the round rainbow button at their end is the **color wheel**. The wheel has the presets again, a
slider for bright and dark, a box for the number (`#c8a45c`), **Pick from the screen** to take a color from anything you see, and the colors you used lately.
It is the same everywhere: a layer in Builder, the words and shapes on a slide, themes, messages, transitions, timers, groups, lights, and the background
of a screen. A menu of colors ends in **Color wheel…**. A frame has the rainbow dot after its own colors: it opens **Colors and shape**, where every
part of the frame has a wheel. Turning the wheel shows on Preview as you go, and **Undo** takes it back.

### Settings

The **gear** at the top right, **Ctrl+,** (on a Mac **⌘,**) or the menu bar opens **Settings**: one window for what is set once.
Everything is kept as you change it. Type a word at the top left ("crossfade", "youtube", "login", "second screen", "mute") and it finds the
setting, whichever page it is on. It opens at the page you left.

The list at the left has thirteen lines. A line with several pages shows them as tabs at the top.

- **General** (what a click on a slide does, the usual transition, the volunteer view, this computer's name, what the app opens in,
  opening with the computer, the samples), **Toolbar and layout** (the buttons and tabs you see, where Builder opens, the safe-area guides,
  column widths), **Keys and buttons** (F1, F2, F5 and your own).
- **Screens and OBS**: **Screens**; **OBS** (the address for OBS, the steps, the standalone link, the output background, SDI).
  **Cameras and inputs** (cameras and capture cards, windows of other programs, videos from the web, NDI coming in: add them and set
  their size, crop and sound; nothing here puts one on a screen). **Audio** (speakers, volume, crossfade, what a video does to the music).
- **Songs and slides**: **Groups**, **Labels**, **Importing**, **Copyright**, **Song report**. **Bibles**. **Media and fonts**: **Media**, **Fonts**.
- **ProPresenter**, **Cloud sync**, **Other connections** (Planning Center, the remote, lights, MIDI and the rest).
- **Backups and updates**: **Updates**, **Library backups**, **Builder designs**.

Under each line of the list it says how that part stands now: whether OBS and ProPresenter are connected, which Bibles there are, which
version this is. It is amber when something needs you.

An amber dot on the gear means OBS isn't listening. The pills at the top (OBS, Cloud, ProPresenter) go straight to their page.

What belongs to a look stayed in Builder: **automation rules** and **live data** are at the foot of **Layers**, the **brand
theme** is there too. The search in Settings knows them too, and goes there.

### The toolbar and the tabs, your way

**Settings → Toolbar and layout**, or right-click the bar at the top and choose **Customize toolbar...**. Click a button to hide it or
show it again; drag it, or use the arrow keys, to move it. It works for the buttons at the top of Shows, the tabs at the right,
the clear buttons, and what the top line tells you. The names under the icons can go, and the tabs can be icons only. **Builder**
can have extra buttons: Check, Screens, Media, Calendar, Remote, Record and Import.

Nothing is lost by hiding it: a hidden button is under **More**, where it was. What matters stays: Clear everything, Take, the gear, the
button for Builder and the one back to Shows; a light you hid comes back while something is wrong, and Record while it is recording. **Back to
standard** undoes it all. It is kept on this computer only, so two people can have it differently.

### The volunteer view

For somebody who only runs the service: **Settings → General → Volunteer view**, or **Volunteer view** under
**Help** or **View**. It leaves the library and the playlist, the slides, **Search**, the **Bible**, the timer, **Add a name**,
Program and two large buttons, **Clear everything** and **Clear slide**. Everything else is out of sight, the menus are short, and
nothing can be deleted or redrawn. A click still puts a slide on air, and the keys work as always.

**Full view**, at the top, brings it all back. It is off until you turn it on, it is kept on this computer only, and it is
no lock: anybody can press **Full view**.

### Without ProPresenter

This app can run a service by itself. **I don't use ProPresenter**, on the line that says it isn't answering, stops the app from
looking for it: no more warnings, no lamp for it. The × only puts the warning away for today. **Settings → ProPresenter → Use
ProPresenter with this computer** turns it back on, with the address it had. Songs and playlists can still be imported from it.

### The tutorial

The first time the app is opened on a computer that has never used it, it offers the tutorial, once. After that it is under the
**?** at the top (**Help**), with the checklist, the keys and how to set up OBS and ProPresenter.

**Help → Tutorial...** opens lessons on a practice copy of the app: eleven short ones (put a slide on air, F1 or F2, scriptures,
templates, Take, a lighting cue, ProPresenter stops answering...), then eight questions of the kind "what would you press?".
**Show me** does a step for you. Beside it are how it all works, **What Not to Do**, things worth trying, and the **Service Day
Checklist**, whose ticks stay until you clear them. **What Not to Do** and the checklist also have a line of their own in **Help**.

It works without the internet, and nothing in it reaches your real screens, your library or your looks. You can open it while something is on air:
the line at the top says so.

- On its **Practice** page, with the app in front, **F1**, **F2** and **F5** go to the practice copy.
- Pressed in ProPresenter they clear the real screens, as always. So they do on the tutorial's other pages, and so does **Clear
  Everything** in the menu.
- **Escape** or **Close** closes it. It opens again at the lesson you were in.

### The menus

On a Mac at the top of the screen, on Windows at the top of the window: **File**, **Edit**, **Presentation**, **Screens**, **View**,
**Window** and **Help**. What doesn't apply right now is gray, what is on has a tick, and the key is beside the name. **Settings**, with
its pages, is in the first menu on a Mac and in **File** on Windows. In a browser, click the mark at the top left for the same list.

New keys (**⌘** on a Mac, **Ctrl** on Windows):

| Key | What it does |
| --- | --- |
| Ctrl+, | Settings |
| Ctrl+N, Ctrl+Shift+N | New presentation, new playlist |
| Ctrl+P | Print the open playlist or presentation |
| Ctrl+1, Ctrl+2 | The room screens, the stage screens: on or off |
| Ctrl+Alt+1 (⌥⌘1) | Configure screens |

### Check before the service

**Check**, at the top of Shows (also in the **File** menu, and as a button for Builder in **Settings → Toolbar and layout**), looks at
everything a service needs and says what isn't right:

- **The open playlist**: lines that lead nowhere, placeholders nobody filled, presentations without slides, pictures, videos and sounds
  that aren't on this computer, fonts that are missing, and slides that start something that has been deleted.
- **The screens**: which are going out, which are off, black, or have a problem.
- **What it is connected to**: OBS, ProPresenter, the ATEM, your lighting and other equipment, Planning Center and Cloud sync.
- **The rest**: the F1 and F2 keys, where the sound comes out, room on the disk, the app's own storage (almost full, or a
  change that could not be saved), whether the app is open in another window, the battery, an update that is waiting, and what the
  calendar will do today.

What needs a hand is at the top, with a button that sees to it or takes you there. Things that are only good to know come next, and what
is fine is at the foot. It keeps looking while it is open, so a line goes away as soon as it is put right. Something you aren't using this time,
such as the ATEM: **Not today** leaves it out until tomorrow. It only looks. It never changes what is on air by itself.

- With scrolling lyrics it also says when that screen doesn't follow ProPresenter, and when a song is on there but no prop is up.
- Something this app still has up from trying things: **Clear it** takes that down. What ProPresenter shows stays as it is.

### One app: Shows, with Builder inside it

You run everything from **Shows**, and that is where the app opens. **Builder**, beside it at the top left, is the editor for your lower
thirds, frames and looks. Both are in the same window with the same tools and the same right side, and going from one to the other changes nothing on air.
If you changed something in Builder and didn't press Take, Shows says so and has a button to put it on air.

**Looks**, at the right, has what is on air now and what can be:

- **On air now** lists every layer of the design that is up: the frame, the snow, the scripture plate, the plate for pictures.
  Each row is a switch. One click takes that layer off air or puts it back, at once, and nothing else changes: what you are
  half way through in Builder stays there. The row says whether it is on air, ready (it waits for a verse or a picture), off,
  or down since F1. A click on a frame that F1 took brings the frames and overlays back.
- **Right-click a row** (or the dots) to say what F1 and F2 do to it, to show or hide it with the selected slide, or to open it
  in Builder.
- **Your looks** are under it: a click puts a whole design on air. **On air, changed** means one of its layers is switched.

**Each slide can have its own.** Right-click a slide, **Look**, **Look and layers**: choose a look, or **Show it** / **Hide it** for one
layer. It is done as the slide goes up, from a click, the arrow keys, a playlist or the calendar. So the snow can come on with
the first carol and go with the reading. A macro can do the same (**Layer**), and under **Actions** each one can be dragged onto
a slide. In another look, the layer with the same name is used.

### Shows: songs, readings and playlists

**Shows** runs your own slides beside ProPresenter, and is laid out like it.

- **Tools** (top): **Edit** opens the slide
  editor (below), **Bible** looks up a verse (below), **Themes** sets how the open
  presentation looks full screen, **Media** opens all your pictures and videos in their folders, **Screens** says what each output shows. A timer
  is at the right: click it to start or pause it, or to pick another. **Search**, **Text**, **Looks**, **Room** and **Stage** (open or close
  all projectors or stage screens at once) can be there too: **Settings, Toolbar and layout**.
- **Search, playlists and library** (left): a search box on top (Ctrl/⌘+F finds a song by its name or its words; commas, accents and line breaks don't matter), under it what is in the
  chosen playlist or folder, then your playlists and your library. **+** makes a new presentation, turns pasted
  lyrics into slides, imports PowerPoint and song files (below), or brings presentations, playlists and themes over from ProPresenter
  (you tick what comes; importing again updates them in place). A service from **Planning Center** (below) becomes a playlist. Drop a presentation on a
  folder to move it, or on a playlist to add it. Hold it there to choose its place.
  **From the library…** in a playlist's **+** stays open: pick one after another, then **Done**.
  When you paste lyrics, **On the stream** says how the words look there: filling the screen, or in one of your templates for songs. The app remembers
  the last choice. Close the window by mistake and the words are there again when you open it, until the app is closed.
- **The middle**: click a playlist and the whole service is there from top to bottom, with its
  headers, media cues and placeholders. Click a slide and it is on air. The strip under it
  has its number, group and jump key. A song's title row folds it away and holds its order,
  its transition and a menu (**…**). A song can sit in a playlist twice, each time in its
  own order. Click a presentation in the library to see it on its own.
- **The bar at the foot**: **+ New slide**, a blank slide, a name, back and next with where you are, three ways to
  see the slides (**Tiles**, **Words**, **Table**) and their size. The slider goes from many small slides to one that fills the page;
  Ctrl (⌘) and the wheel over the slides does the same, and so does a right-click on **Tiles**. A click goes straight up. To have it wait
  for **Take** instead, choose **Settings, General, Clicking a slide: Shows it on Preview first**; **Click: On air / Preview** is
  then in this bar too, to change it for a moment. A slide and a background picked
  one after the other wait together, and Take sends both. **Esc** lets go of them.
- **What is on air, what comes next, and the clear buttons** (right): **Clear everything** (F1) and **Clear slide** (F2) are the big ones, then
  **Media** (F3), **Props** (F4), **Audio**, **Messages** (F6) and **Announce** (F7). Each lights up red
  while there is something of its own to clear. **Next** is what the right arrow puts up. After a clear,
  the song or item you click next is the one that Next, Space and the right arrow start with; if you open nothing new, the same song goes on. In a short window it stands beside what is on air.
  Right-click one to make **a clear button of your own**: tick what it takes down, or have it leave
  your logo up (**New "clear to logo" button**). Drag yours to put them in order.
- **The play bar** (under the clear buttons, while a video or music is playing): pause, 15 seconds back
  or on, drag to any place, and in its menu (**…**) the last 10, 20, 30 or 60 seconds. Every screen
  goes to the same moment.
- **Transitions**: 152 of them, in groups (Basic, Page, Color, Move, 3D, Pieces, Wipe, Texture, Light, Seasons). Click the one
  at the top right of the open presentation or playlist. Each is shown on a small slide; it plays under the pointer, or all of them with **Play all**. The
  one you pick plays large at the right, with **your slides** or with samples. Search by name, keep the ones you like with the star,
  and set the length (up to 5 seconds), the movement, the direction, a sharp or a soft edge, and for some a color.
  - **Page** has seventeen ways to turn a page: Page turn, Peel a corner, Magazine page, Book, Flip through a book, Spiral notepad,
    Flip board, Roll up, Scroll, Gatefold, Unfold a card, Fold a letter, Tear in two, Tear-off calendar, Crumple up, Burning paper
    and Spinning newspaper.
  - **Whose is used**: **Usual** is for everything. A **Presentation** with one of its own keeps it, and a **Slide** with one of its
    own keeps that. Each is a tab in the same window, a dot shows which have one, and a button goes back to the one before. A
    slide with its own has a small mark. **Backgrounds** can have one of their own too. Under **Usual**, *n slides have their
    own…* lists them, to have them all do the usual one again.
  - Also with a right-click: on a slide, on several that are selected, or on a presentation, choose **Transition and timing**, **Transition…**.
  - **Each item on a slide** can come in and go out in a way of its own: **Edit slide…**, click the item, **Motion**, and under
    **Coming in and going out** choose **In its own way**. **Page turns, wipes, light and more…** has all of them, one for coming
    in and another for going out. A layer in Builder has the same button. **Test animation in preview** shows both.
- **Settings of a picture or a video**: right-click it in **Media** and choose **Picture settings…** or
  **Video settings…** (for the video that is playing: **…** on the play bar). They hold wherever that file is
  used, and what is on air changes as you go. From a slide's background menu, **Its settings…** can also be
  for that slide only. **Put everything back** takes them all away.
  - **Place**: fill, fit inside, fit over a blurred copy of itself, stretch, zoom, where it sits, turn, flip, cut off the edges.
  - **Look**: ready-made looks (Behind words, Dim, Old film, Two-tone gold and more), or your own mix of
    brightness, color, blur, glow, dark corners, grain, slow zoom and others. **Keep this one…** saves it by name.
  - **Playing**: where it starts and ends (type it, or drag the ends of the strip), its speed, how many
    times or how long, **Melts into itself** (the end fades over the beginning, so nobody sees where it
    comes round), and what comes after it: hold, fade to black, take it down, or go on to the next slide.
  - **Sound**: a video that plays in front is heard, and so is one that is a slide of its own; a background isn't, unless
    you turn it on. Its volume and its fades are here. The sound comes out of the computer that put the video up, through the output
    chosen in the **Audio** tab.
    A video that is heard, or plays once, begins on every screen and in the sound at the same moment: its first picture comes
    up with your click and it starts to move a little under a second later, once each screen has it loaded. Paused, moved or
    trimmed, the room, the stream, a TV and the sound stay together.
  - **Markers**: a place in the video where something happens by itself: a prop comes up, a timer starts, OBS changes scene.
- **Media playlists** (**Media**, on the left): pictures and videos that follow each other by themselves, for
  before the service. **+** makes one, then drag things onto it. Set how many seconds a picture stays, shuffle, and what comes after the
  last one: from the top again, stay, take it down, or go to the next slide. A click opens it; double-click it, or press
  **Play**, to put it up. You can also drag it to a slide, a playlist or a macro. While it plays, the play bar has back, next and which one it is.
- **Music playlists** (**Audio** tab): choose one at the top, or **+** for a new one. Its songs play one after another, shuffled if you
  like, with a **Crossfade** of up to 15 seconds. Right-click a song for **Trim, fades and markers…**:
  where it starts and ends, how it comes up and goes down, and what happens on the way.
- **From the web**: **Media**, **Live inputs**, **Add from the web…** takes the address of a live stream, a camera on
  your network, or a video. It goes on a slide or on air like any picture. One that isn't live can be
  kept as a copy in the Media bin. In the **Audio** tab, **From the web…** adds a radio station or a song. A YouTube
  page can't be played this way: open it in a browser and choose **Add a window…**.
- **NDI video** (**Media**, **Live inputs**, **NDI video…**): cameras, OBS, vMix and other computers on the same network that
  send NDI are in the list by themselves, with their picture. Click one to put it up, or use it like any other input. NDI's own free
  software has to be on this computer; if it isn't, the window has a button that opens its download. Use a cable, not Wi-Fi.
- **The sound of a camera or of NDI**: right-click it, **Play its sound**. For a camera, choose which sound input goes with it; each
  computer keeps its own. A microphone in the same room as the speakers howls: use a capture card's sound, or a feed from the sound desk.
- **Green screen**: right-click the input or video, **Input settings…**, **Look**, **Green screen**. **Find it in the picture** takes the
  color from the picture's edge; the slider says how much of it goes. What is under it shows through. Even light on the cloth matters most.
- **Watch a folder** (**Media**, **…**): what you save into that folder of this computer comes into the Media bin by itself, and
  a file you change there is changed wherever it is used. **Replace the file…** (right-click a picture or a video) does the same by hand.
- **Slide / Presentation / Looks / Stage / Props / Timers / Messages / Macros / Actions / Audio** (right): the selected slide's words, group,
  background, transition and macro; the presentation's settings; and every saved look as a tile, by
  folder. One tap puts a look on air (or on Preview, if that is where clicks go).

**Several slides at once.** Hold Ctrl/⌘ and click slides, or Shift for all of them in between: nothing goes
on air. Then copy (Ctrl/⌘+C), paste (V), duplicate (D), delete, drag them somewhere else, or set their label,
background, transition or group together on the right. Ctrl/⌘+A picks them all; **Esc** lets them go.
A slide or an item that was dragged says where it went, with **Undo**. A click that slips a little is still a click; taken away and brought back, it is nothing.

**On one slide**, right-click it:

- **Quick edit** lets you type on the slide itself. Enter adds a line; click away when you are done.
- **Group and label**, **Label** gives it a word and a color, for the operator only.
- **Actions and macros**, **Add an action** does something else as the slide goes up: a prop, a timer, a sound, a macro, an OBS
  scene and so on. The **Actions** tab on the right has all of them: click one to give it to the selected
  slide, or drag it onto any slide. Small marks on the slide show what it does.
- **Look**, **Only the platform sees it**: its words go to the stage screens and nowhere else.

**Key**, in the Slide tab on the right, gives a slide a letter or number that goes straight to it.

**A playlist for the week.** Right-click an item for **Skip it**: it stays in the list, dimmed, and the arrow
keys pass over it. Right-click the playlist for **Save as a template**; then **+**, **From a template** starts
next week's from it. **Notes** in a presentation's settings show above its slides, for the operator only.

**The slide editor** (**Edit** in the toolbar, or Ctrl/⌘+E) opens on the selected slide, inside Shows.
If the slide you change is on air, a word you correct goes out at once, but how it looks waits until you
go to another slide or press **Done**: nobody sees a design half made. F1 to F7 clear from here too.

- The slides are down the left: click one, or Page Up and Page Down. **New slide** adds one after it.
  With a slide picked there, the arrow keys go up and down and Delete takes it out (Undo brings it back).
- **Words, Shape, Picture, Timer, QR code** and **More** put something on the slide. Drag it, pull its
  corners, and set the rest on the right: font, colour, size, place, how it moves in and out. A picture
  comes from the Media bin, and one you import goes in there.
- A slide starts in the presentation's theme. Change anything and it has a design of its own (its
  tile says so); **Use the theme again** takes that off. **Use on…** gives this design to the slides you
  choose, each keeping its own words.
- A words layer shows **the slide's words**, all of them, only the reference of a verse, or all but the
  reference. Or it says something of **its own**.
- **All the words** is the whole presentation as text. Type anywhere. Enter makes a new line; pressed
  twice, it starts a new slide. Backspace at the start of a slide joins it to the one above. An empty line
  that was there already, as between two translations of a verse, stays where it is.
- **Undo** and **Redo** (Ctrl/⌘+Z) are there on both pages.
- The arrow keys and Delete work on a layer once you have clicked it, or picked it in the list.
- While a slide is on air, the bar has back, where the song is, and next. The song goes on, and the slide you are editing stays open.
- Update every computer before you design verses: a version before this one shows a designed verse's
  words more than once.

**The layers**, from the top down: messages, props, announcements, the slide, and the media
behind it. Each stays up until you take it down, whatever the others do.

- **Messages**: a line of words across the top or the foot ("Blue Honda, your lights are on").
  **New message**, type it, press Enter. A click shows it, another click takes it down. It can hold
  a blank (`Parent of {child}, please come to the nursery`), asked for each time it goes up, a
  timer or the time of day, and it can take itself down after a time you set.
- **Props**: a logo, a corner bug or a few words that stay up while the slides change. **New
  prop** takes a picture from the Media bin, words, or the layers of a saved look. A click puts
  it up or takes it down. Its place and size are under the tiles, and **Design in Builder** gives
  you every control Builder has.
- **Announcements**: under **Presentation**, set **Goes to** to Announcements. Its slides then
  cover the slide instead of replacing it, in a lower third as well as full screen. Take them
  down and the slide is still there, and the arrow keys go on from it. A slide that goes up under an
  announcement says so once, with **Announcement down**.
- **Media**: click a picture or video in the drawer and it is up behind the words. Right-click it
  for **Play it in front, once** (a welcome or a bumper video: the words and any announcement
  come down, and the next slide takes it away, ProPresenter's too), to make it a prop, or to add it to a playlist. Drag one onto a playlist or
  a slide. **Import**, or drop files on the drawer, to add more.

**Timers**: as many as you like, each counting down, down to a time of day, or up. **Show on the
screens** puts one up in a message. To put one in any message, prop or slide, type
`{timer: Its name}` in the words; `{time}` is the time of day. A timer keeps running if the
console is closed and opened again.
For a time of day, the line under **Until** says how far off it is, or that it has passed today. **Midnight tonight** is the midnight at the
end of today. The message a countdown makes for itself comes down at zero.

**Macros**: several things with one click. **New macro**, name it, then **Add a step** for each thing
it does, from the top down: show a slide, put up a background, a look, a prop or a message, start or
pause a timer, play or fade the music, clear a layer or everything. Click its tile to run it, or its
pencil to change it. To have one run by itself when a slide goes up, drag its tile onto the slide, or
pick it under **Macro** in the Slide tab. **Every screen** changes what the stream and the room
show, all at once. A macro can run another macro, press a clear button of yours, or put a message on the
platform's screen. If a step can't be done (its prop was deleted, say), it
tells you which, and does the rest.

**Audio**: music and sound effects, played by the computer Shows runs on. **Add sounds**, or drop the
files on the tab (MP3, M4A, WAV, AAC, OGG, FLAC).

- One piece of music plays at a time: starting another fades the first out. Mark a bell or a sting
  as a **sound effect** and it plays over the music.
- For each one: how loud it is, and what happens at its end (stop, repeat, play the next).
- **Fade out** takes four seconds. **Stop**, the **Audio** button and F1 stop everything at once. F2
  leaves the sound alone.
- **Comes out of** picks the speakers, HDMI or audio interface. It is remembered on each computer.
- **While a video is heard**: the music goes on, plays softly, waits and then goes on, or stops. It counts for a video or an input
  whose sound is on. Each computer has its own choice; until you choose, the music goes on.
- The sound comes from this computer, not from the OBS page. To have it on the stream, OBS needs to
  pick up this computer's sound (Desktop Audio).

**Scriptures into a playlist, fast.** At the foot of every playlist is a box: type `John 3:16` and press **Enter**. It is
in the playlist, and the box is ready for the next one. Nothing goes on air.

- It looks like the other readings in that playlist: the theme and the transition of the last one before it. Choose a theme in the **Bible** window and that one is used instead.
- Several at once: `jn 3 16; ps 23; rom 5:8`. One that can't be read stays in the box, and it says why.
- You don't know the reference? Type some of the words (`so loved the world`), choose with ↑ and ↓, and press Enter.
- Paste somebody's notes: every reference in them is found. One Enter adds them all.
- A misspelled book is asked about (*Did you mean John 3:17?*), and Enter adds it.
- The button beside the box changes the Bible, puts a second one under it, and says how many verses go on a slide.
- To put one after a certain item, right-click that item: **Add a scripture after it…**. A placeholder has
  **Fill with a scripture…**.
- **Ctrl/⌘+Shift+B** goes to the box from anywhere. In the Bible window, Ctrl/⌘+Enter adds what you looked up, and every
  verse that a search found has an **Add** button.

**The Bible** (**Bible** in the toolbar, or Ctrl/⌘+B) opens in the place of the slides, and **Shows** at the top left goes back to them. The books are at the left, the chapter at the right.
No internet is needed, except for the ones marked "online" (below).

- **Type a reference** and its slides are there: `John 3:16-18`, `jn 3 16`, `psalm 23`,
  `first john 4 8 to 10`, `juan 3:16`, or several at once (`john 3:16; romans 5:8`). Press
  **Enter** to settle on it and **Enter** again to put the first verse up. The arrow keys go on
  from there. A colon typed without Shift is fine (`john 3;17`), and a book with a letter or two wrong is asked about:
  *Did you mean John 3:17?* Enter opens it.
- **Or type some of the words** and press Enter: `lord is my shepherd`. Click the verse you meant, or go to it with ↓ and ↑ and
  press Enter. Enter once more puts it up.
- **Or pick it**: the book, the chapter, then the verse numbers. Click one, then a later one to take
  everything between. **+ Next** adds one more verse. A verse that is up stays up while you open
  more of its chapter, and the arrow keys then go on through the chapter.
- **Two translations** on one slide: choose the second one beside the first. A translation can also
  be typed after the reference (`john 3:16 rv1909`). That one is then used for the next verses too. A line under the box says so, and
  **Back to KJV** goes back.
- **Options**: one verse on each slide or as many as fit, how many words, verse numbers, where the
  reference goes and what it says, the theme.
- **Keep it**: **Add to playlist** and **Save** put the passage in the library. Otherwise it is only
  remembered on this computer, under **Lately**.
- Close the Bible and the playlist or song is back where it was: the right arrow goes on to its next
  slide.

The lower third reads the reference and the words from the slide the way it does from ProPresenter.
On a screen that draws slides full screen, the reference is smaller and stays in one place.

The King James Version and the Reina-Valera 1909 come with the app. **Get more Bibles** (at the foot of
the list of translations) downloads others, once each: 54 in all, in many languages, every one free to
use in a service and on a stream.

**The ESV, NIV, NLT, NASB and others** belong to their publishers. They are read over the internet, with
a free key of your church's own. In **Get more Bibles**, press **Add…** beside one of these:

| | Where the key comes from | What it gives you |
|---|---|---|
| **ESV** | https://api.esv.org/account/create-application/ | The English Standard Version |
| **NIV…** | https://api.bible/sign-up (choose the non-commercial plan) | The Bibles you pick there. Which ones are offered is up to API.Bible and the publishers; the free plan has up to three of the well-known ones |

Both are free for a church that isn't selling anything; read their terms when you sign up. Copy the key
into the box and press **Connect**. After that they are in the list of translations, marked "online".

- A chapter is fetched when you look it up, so look passages up before the service. What is on a slide,
  in a playlist or in the library stays there, and needs no internet.
- If one doesn't come, the box says why, and one click uses a Bible that is on this computer instead.
- With two translations the first one's words are there at once, and the other's come under them.
- The Bible's name is always on the slide with its words, and the publisher's line is shown under the
  verse numbers. Their terms ask for that.
- No more than 8 chapters are looked up at once, and of the ESV no more than half of a book.
- A key stays on the computer it is typed on: it isn't in Cloud sync, so type it on the other one too.
  **Change… → Forget the key** takes it off.

One that isn't offered there is still in ProPresenter, whose own Bible works beside this page.

Props and messages go straight to the screens, even when a click on a slide goes to Preview,
and one that is up can be corrected: the fix goes out as you type.

Drag the edges of the side columns to make them wider or narrower. Double-click an edge to put
it back. The words of the slide that is on air can be corrected while it is up, and the fix
goes out by itself. You can open something else to look at while a playlist runs: the arrow
keys keep going through the playlist.

| Key | What it does |
|---|---|
| → or Space, ← | Next slide, previous slide (on into the next item of a playlist) |
| V, C, B, 1, 2… | Jump to that group: the key is under its first slide. The start of the chorus that is up, or the next chorus from anywhere else; none ahead, the nearest one before |
| Page Up, Page Down | Previous and next slide, also from the search box and the verse box (clickers send these). The arrow keys do it from an empty box |
| Enter in the search box | Opens the song it found, a name before words on a slide. With none in the playlist it looks in the library; Enter again opens it |
| F2, F3, F1 | Take down the slide, its background, everything |
| F4, F6, F7 | Take down the props, the messages, the announcement (a key you have given to another clear in Settings stays with that one). All of these work while you type |
| Ctrl/⌘+F | Find a presentation |
| Ctrl/⌘+B | The Bible: type a reference or some of the words |
| Ctrl/⌘+Shift+B | A scripture into the playlist: type it and press Enter |
| Ctrl/⌘+Z | Undo a change to the library (never what is on air). It says what it took back, with Redo beside it |
| Tab, Enter in a window | **Tab** goes round in that window. **Enter** in a one-line field presses its main button |

Shows and ProPresenter share the screen: whichever moved last is on air. A message, a prop
or audio in ProPresenter doesn't count as moving; a new slide, or a clear, does. Clear All in
ProPresenter takes down everything from Shows too: props, messages, announcement and media (F1 stops the
sound as well). Opening the
console again in the middle of a song keeps its place.

**Screens** (at the right of the toolbar) shows a live picture of each output: OBS, a projector, a
lobby TV, a stage screen, SDI. They are in a list at the left, each with where it goes now. Click one: at the right are **Where it goes**, **What it
shows** and **Picture**. What you change is on it straight away.

- **Every screen**, the list at the top, changes them all at once (a screen for scrolling lyrics stays as it is): *Full screen in the room, lower third on the stream* (the
  usual), *Full screen everywhere*, *Lower third everywhere*, *Announcements only in the room* and
  *Stream only*. **Save as a new one** keeps what they all show now under a name of your own. They
  are also at the top of the **Looks** tab, with a right-click on **Screens**, and as a step in a macro.
  SDI and a second OBS source count as the stream. If a ready-made one replaced a mix you had set by
  hand, **Put my mix back** undoes it. Only one is marked as on. When two would fit, it is the one that says something about the most screens.
- **For one screen**: lower thirds, slides (in the look's own lower third, or full screen in a
  theme), pictures and videos, the backgrounds behind words, announcements, props and messages, each on or off. So a
  logo can be on the stream and not in the room, and the stream can have your pictures while a song's
  background never covers the cameras there. **Go black** empties that one screen until you bring it back.
- **Its picture**: for a screen that isn't 16:9, **Fit**, **Fill** or **Stretch**; **Turned**, for a
  TV hung on its side; **Mirrored**, for a projector behind the screen.
- **Go black**, and the **…** beside it (see it in a window, duplicate it, remove it), are next to the screen's name. Click the name to change it.
- **Tools…**, **Which display is which** (in the desktop app) has every open display say its name for five seconds. The
  stream never does.
- A projector that loses its connection gets its picture back when it returns. So does a TV over AirPlay, which the Mac sees as a new
  display each time: it is found again by its name. If two with that name are there, the app doesn't guess, and you choose.

**Which one for what:**

| You want | Press or choose |
| --- | --- |
| Words over the cameras in OBS, slides full screen in the room | **Every screen** → *Full screen in the room, lower third on the stream* |
| Only projectors and TVs, no stream | *Full screen everywhere* |
| Only OBS or a switcher, nothing in the room | *Stream only* |
| Verses, songs, names or pictures in your own plates | Link them: right-click → **Template** |
| The frame and the snow the whole time | Leave their layers on in Builder. **F2** takes the words off and leaves them; **F1** takes everything down |
| A video full screen on the stream as well | Leave **Pictures and videos** on for that screen |
| A moving background behind the words on the stream too | Turn on **Backgrounds behind words** for that screen. It covers the cameras |

**Stage screens** are for the people on the platform. **Screens** → **Add screen** → **Stage
screen**, then choose its display. It has the words now and the words coming next, and if you want
them the slide's notes, the song and its group, the time of day and a timer. **Singers**, **Speaker**
and **Timer only** set it up in one click, and the size of the words is yours. It follows
ProPresenter's slides too. *Next* is whatever goes up at your next press: the slide waiting on Preview,
or the one after the slide on air. When another song comes next, its name stands large over its first words. A timer that has
run out turns red (one with colors of its own keeps those). A slide that is a picture shows small, now and next. An announcement over a song doesn't change it: the platform keeps the
song's words and what follows. In the **Stage** tab, **Message to the platform** puts a line in red at its foot
("Two minutes left") that nobody else sees. F1 leaves it there: take it down with the same button.

The library is shared by Cloud sync; screens and their looks stay on each computer.

### Samples: a library to look through and try things with

An empty library in Shows has a button **Add samples** (it is also under **+** beside **Library**, in the **File** menu and in **Settings → General**). One click puts in 26
presentations, 3 playlists and a couple of everything else: songs with chords and arrangements, readings (one in English and
Spanish, one with dark words on paper), message slides, announcements that go round by themselves, slides with shapes, moving
layers and layers that wait for a timer, page turns and other transitions, themes, props, messages, timers, macros, music, a
countdown film, moving backgrounds, stage layouts, screen looks and five looks for Builder.

- **Start with the playlist "Try everything: a guided tour".** It opens by itself. Its slides say what to click and what will happen.
- **Nothing goes on air** when they are added, and it is one step of Undo. The two samples in the calendar are switched off, and the
  practice lights send to this computer only.
- **Take the samples out** (the same **+** menu) removes them again, also from the screens. Everything of your own stays, with
  whatever it uses of the samples. A copy you made of a sample is yours, and stays.
- **With Cloud sync on** they go to your other computers too, and leave them when you take them out.

The pictures, films and sounds were made for the app. The hymns are in the public domain, the readings are the King James Version
(and the Reina-Valera 1909 in the one with two languages).

### OBS, both ways

**No OBS on this computer?** Press **Not used here** in the red bar, or untick it under **Settings → Screens and OBS**. The reminders about the
Browser source stop on this computer only. The address stays the same, and everything works as before if OBS is used here later.

The graphics reach OBS through the Browser source, as ever. This is the other half: running OBS from
here. In Shows, open the **OBS** tab (at the right). Once, in OBS: **Tools** → **WebSocket Server
Settings**, tick **Enable WebSocket server**, press **Show Connect Info** and copy the password. Put it
in the tab and press **Link**. From then on it links by itself. It needs OBS 28 or later. OBS on
another computer works too: type its address under **Computer** (scenes, the stream and recording; for
graphics in that OBS, run this app on that computer).

- **Go live** and **Record**, each with how long it has been running. Starting and ending the stream
  ask first; recording doesn't.
- **Scenes**: the red one is on air, a click goes to another, and the one OBS is on its way to blinks.
  Clicking back before it gets there works. In OBS's Studio Mode the green one is OBS's own preview.
- **In this scene**: every source in it, those in a group under the group, each with an eye to show or
  hide it. In Studio Mode OBS keeps a copy of the scene on air, so a change isn't seen until the scene
  is sent again: the tab says so and has a button for it, **Send it again**.
- **OBS doesn't have the graphics yet** → **Add them** puts this app's Browser source over everything
  in the scene on air, filling the picture. In another scene it adds the same source, not a second
  one. The bar at the top of the app offers the same.
- **Reload the graphics** is Refresh, without going to OBS.
- A **macro** can go to a scene, show or hide a source, and start or stop the recording (**Add a step**
  → **OBS**). And a scene can run a macro: the **⋯** on the scene, then the macro. It runs when
  someone changes to that scene in OBS, not when this app did it. A scene or a source renamed in OBS
  keeps its macros; a scene that isn't there any more is listed with what it ran.

While OBS streams or records, a red light with the time sits in the header, on every page. It turns
amber and says so when the stream loses its connection, when more than 2% of the picture isn't getting
through, or when OBS stops answering while it was live (**OBS LINK LOST**: it may well still be
streaming). A stream that doesn't start, or stops without being stopped here, is said as well.

The password, the address and which scene runs which macro stay on this computer. They are not in
Cloud sync.

For the camera small in a frame with the slide around it, see
[A small camera in a frame](#a-small-camera-in-a-frame-with-the-slide-as-the-background).

### A call or a phone on the screen

Any window that is open on this computer can go on the screens: a call in Zoom, Teams, FaceTime or
WhatsApp, or a phone or tablet that is shown on the computer.

1. In Shows, open **Media**, then **Live inputs**, then **Add a window…**
2. Click the window. It asks for a name, and for how much to **cut off** at each edge: the title bar, or
   the row of buttons of the call.
3. From then on it is in Live inputs. A click puts it up as the background. Right-click it for more: into
   a **playlist**, behind a **slide**, or as a **prop**, small in a corner over everything else.

**Showing a phone or a tablet**

- **iPhone, on a Mac**: open Apple's **iPhone Mirroring**. Or connect it with a cable, open **QuickTime
  Player**, choose **File → New Movie Recording**, and pick the phone in the small menu beside the record
  button. That second way works for an iPad too.
- **iPhone or iPad, on Windows**: a program that receives AirPlay; then **Screen Mirroring** on the phone.
- **Android, on Windows**: **Phone Link**, or Windows' own **Wireless Display**.
- **Any of them, without a program**: an HDMI adapter on the phone, into a capture card. It is then a
  camera in Live inputs, and the safest way in a service: nothing depends on the Wi-Fi.

**Good to know**

- The window may be behind other windows. It may not be **minimized**: its picture then stands still, and
  the app says so. If it is closed, it comes off the screens, and comes back by itself when it is opened again.
- Turn notifications off on that phone or computer: what shows there shows on the screen.
- **Sound** comes out of this computer as always. For OBS that is its **Desktop Audio**.
- The other person sees what the call's own program sends them. To let them see the service, choose the
  **OBS Virtual Camera** as the camera in that program.
- **On a Mac**, macOS asks once to allow it: **System Settings → Privacy & Security → Screen & System Audio
  Recording**, turn on **Lower Thirds Engine**, then quit the app and open it again. After a full install
  of a new version it has to be allowed again: if it is already on in that list, turn it off and on.
  Keep the window on the same desktop as this app: macOS doesn't list one on another desktop, or behind a
  program in full screen, and the app then says it isn't open.
- The app never guesses. If two windows could be the one you chose (two phones in QuickTime, for example,
  after one was unplugged), it shows neither and asks you to choose again.
- Which window it is belongs to this computer. If a playlist from another computer has a call in it, it is in
  Live inputs with **Choose its window**. Click it before the service; otherwise the app asks when it goes up.

### A Blackmagic ATEM switcher

In Shows, open the **ATEM** tab (at the right). The ATEM has to be on the church's network, with a
cable: a USB cable to the computer isn't enough. Blackmagic's **ATEM Setup** program shows its IP
address. Type that in the tab and press **Link**. From then on it links by itself.

- **Inputs**, with the names they have in the ATEM: red is on air, green is on preview. What a click
  does is set above them: **Cut** puts it on air at once, **Auto** brings it on with the transition
  set in the ATEM, **Preview** only puts it on preview, for the **Cut** and **Auto** buttons below.
- **Keys**: an eye for each, to put it on or take it off. Lower thirds usually come in on one of these.
- **Macros in the ATEM**, and **Fade to black**.
- A **macro** here can change the input, put a key on or off, run a macro in the ATEM, or fade to black
  (**Add a step** → **ATEM**).
- An input can run a macro: the **⋯** on it, then the macro. The camera on the pastor goes on air, and
  the pastor's name comes up with it. It runs whether you click the input here or somebody presses it
  at the switcher, once the input is fully on air. It doesn't run when a macro of yours put the input
  on air: a macro that needs both has both steps.

Working the switcher by hand, or with ATEM Software Control, goes on as before: both show the same.
The address and which input runs which macro stay on this computer. They are not in Cloud sync. Link
one computer to the ATEM, not two that both run macros.

### A Stream Deck, a MIDI pad or a foot pedal

**Remote**, then **Stream Deck and MIDI**: next, back, Take, clearing, a macro, a prop, a message, a
timer, a look for the screens, a sound, or the first slide of a presentation, each with one press.
Right-clicking a macro, prop, message, timer or sound opens it at that one.

**A Stream Deck on this computer**

1. Tick **Stream Deck**.
2. In the Stream Deck app, drag **Website** (under **System**) onto a button.
3. Beside the action you want, press **Copy address**, and paste it into the button as its URL.
4. Tick **GET request in background** for the button, so no page opens when it is pressed.

The addresses only work on this computer, and hold a key made for it, so another computer needs its
own. **⋯ → Make new addresses** stops every button made so far. When something can't be done, a
message on the computer says why.

**MIDI: pads, keys, a foot pedal, or the notes a click track sends**

Tick **MIDI** and plug the device in: its name appears by itself. Press **Learn** beside an action, then
the pad, key or pedal. One action can have several, and each does one thing: learned again, it moves.
If a pad only does something every second press, it is set to switch between on and off: set it to
"momentary" in its own program.
On Windows only one program at a time can use most MIDI devices; if another has it, the box says so.
What you set up here stays on this computer.

### Phones, tablets and Wi-Fi screens

**Remote** (at the right of the Shows toolbar) lets other devices on the church's network in, one by
one. It is off until you press **Switch it on**. The first time, Windows asks about the network: tick
**Private networks** and allow it. Mac asks whether to accept incoming connections: allow it.

**Run Shows from a phone or an iPad.** Point its camera at the code on the screen, or open the address
under it and type the six numbers. No app to install. It has:

- what is on air, with big **Next** and **Back** buttons that say what comes next;
- the slides, to tap one; the playlists; and a song found by its name or its words;
- **Tools**: macros, timers, messages (it asks for the blanks), props, what the screens show, and a
  message to the platform;
- **Clear**, for one thing or everything;
- **See a screen**, to look at what any screen shows.

Next goes on from what is on air, whatever the computer has open to look at, and stops at the end. A tap
that arrives late (the Wi-Fi stood still), or just after somebody else moved on, isn't done and says so. Opening a song on the
phone changes nothing until you tap a slide. On an iPad the playlist and the slides are side by side.
Tip: in Safari, **Share** → **Add to Home Screen** puts it with the apps (it may ask for the numbers
once more).

**Show a screen with no cable.** In the box, choose **Show a screen** and say which. Then on the smart
TV, tablet or other computer, open the address in its web browser and type the numbers. **Screens** → **Add screen** → **Wi-Fi
screen** makes a new one with settings of its own (full screen, a stage screen, turned on its side…).
Turn off the device's sleep or auto-lock. The picture is a moment behind a cable's: fine for a lobby, a
hallway or the platform; for the main projector use a cable.

- A device stays let in, over restarts too, until you remove it: **⋯** beside its name. It is cut off at
  once: a screen goes black, then asks for the numbers. The numbers are good for one device, and only while the box is open.
- The box shows who is connected. **⋯** also renames a device, or gives a Wi-Fi screen another picture.
- **Switch it off** cuts everybody off. They come back by themselves when it is on again.
- It only answers on the local network, and only for this: nothing else of the app, the computer or
  ProPresenter can be reached through it. The traffic isn't encrypted, so use the church's own Wi-Fi,
  not one anybody can join.
- **It doesn't open?** The device must be on the same network: a guest Wi-Fi is usually kept apart.
  The box has more to check.

### Record, and stream live

**Record** in the toolbar opens its window. It records one of the screens to a file, streams it live, or both, without OBS. **OBS isn't
touched**: use either, or both side by side.

- **Record**: a file any program plays, in **Movies** (Windows: **Videos**), **Lower Thirds Engine**, or a folder you choose. If the
  power goes, what was recorded until then is there. **MP4, smaller** takes half the room; **ProRes** is for editing and very large.
- **Stream live**: **Add YouTube, Facebook or another place…**, paste the stream key, then **Go live**. More than one place at the same
  time is fine: the picture is made once. One that hangs up is tried again by itself. **Another place** takes an address that starts
  with `rtmp://`, `rtmps://` or `srt://`.
- **The stream key** stays on this computer. It isn't in Cloud sync, and the app never shows it again.
- **Picture**: which screen, how large, and how many a second. The stream's own screen (**OBS**) has no camera in it: to have cameras and
  slides in one picture, choose a screen that has the camera as its background, or go on with OBS.
- **Sound**: the songs, videos and web streams that Shows plays, and a **sound input** if you choose one: the feed from the sound desk,
  or a microphone. The computer asks once whether the app may use it. If lips and words don't match, set a **Delay**.
- The button shows **REC** or **LIVE** and the time. Ending it asks first, and so does closing the app or **Restart now**.
- To start and end it with a slide, a key, a macro or the calendar: **Record and stream**, in the list of actions.
- If this computer can't keep up, the **Record** button turns amber and says so. Some pictures are left out then, so moving things look
  less smooth. Nothing is missing, and the sound is whole. Close programs you don't need, or choose a smaller size: 720p asks for less than
  half of 1080p. The window also says when the disk is nearly full. Try it once before a service, on the internet of the
  church: the stream needs about twice its quality as upload speed.

### Syphon: a screen for ProPresenter or OBS on the same Mac

Between two programs on one Mac there is a better way than NDI. ProPresenter and OBS have **Syphon** built in: they take the picture straight
off the graphics chip. NDI packs up every picture, sends it and unpacks it again, which makes it late and lets some of them drop out.

| Scrolling lyrics, measured on an M1 MacBook | How late | Pictures that drop out |
|---|---|---|
| NDI, 1920 × 1080 | about 55 thousandths of a second | hardly any |
| NDI, 3840 × 2160 | half a second and more | a third of them or more |
| Syphon, 1920 × 1080 | about 40 | hardly any |
| Syphon, 3840 × 2160 | about 60 | hardly any |

1. **Screens**, choose the screen, and switch **Syphon** on. There is nothing to install.
2. In ProPresenter it is under **Settings**, **Inputs**, **Video Inputs**, **+**, as **LTE** with the screen's name, or the name you gave it; set **Alpha Type** to **Premultiplied**. In OBS, add a **Syphon Client** source.

- **A name of its own.** Under **Name in other programs** you can call the Syphon output what you like, and the NDI output something else. If both are on
  under one name, one press calls them, say, **Lyrics NDI** and **Lyrics Syphon**. With a new name, choose it once more in ProPresenter or OBS: they look for
  the old one. The app asks first while one of them is showing it. Giving the *screen* another name while a program shows it changes nothing there: the output
  keeps the name it had.
- Switching an output off, or restarting the app for an update, asks first while another program is showing it.
- It is always see-through, and it has no sound.
- It works on one Mac only. To another computer, or on Windows, use NDI.
- If the hidden window that draws the picture hangs or stops, the app notices within about ten seconds and puts another in its place. The
  output itself stays there meanwhile, with the last picture, so ProPresenter or OBS doesn't lose it. NDI does the same.
- One of several builders can have one of its own: **Goes to**, **New Syphon output for it**, in Builder.
- **Smooth scrolling needs a screen that shows 60 pictures a second.** Many 4K screens run at 30, and then what scrolls moves in steps, however it gets there. 1920 × 1080 at 60 looks smoother than 4K at 30.

### How many pictures a second

Syphon and NDI each have a list for it beside their size: 24, 25, 30, 50 or 60, and for Syphon 100 and 120 as well. It can be changed at any time: the output stays there, and
ProPresenter or OBS doesn't lose it.

**What fits is as many as ProPresenter's screen shows, or exactly twice as many.** For Syphon twice as many is better: every picture
ProPresenter shows is then a fresh one, and the words come a little sooner (30 instead of 39 thousandths of a second, on an M1 MacBook). If the computer
can't keep up with that, the app sends half as many by itself and says so; when nothing moves for a while, it tries again. NDI stays at the same number. The app sees which display ProPresenter fills and how many
pictures that display shows. It marks the number that fits in both lists as **recommended**, and says why under **Speed**. If something else is
set, **Use 120** (or whatever fits) sets it for Syphon and NDI together. What you had set before stays until you press it.

| ProPresenter's screen shows | Syphon | NDI |
|---|---|---|
| 60 | 120, exactly double | 60, the same |
| 50 | 100, exactly double | 50, the same |
| 30 | 60, exactly double | 60, exactly double |
| 25 | 50, exactly double | 50, exactly double |
| 24 | 24, the same | 24, the same |

- **Why double, and not 30 on a screen of 30?** Two programs never start their pictures at the same moment. At 30, one is shown twice or left out
  now and then, and what scrolls catches. Worked out from the lyrics as they
  really went out, that was 3 to 40 of 100 pictures, different each time; at 60, no more than 1 of 100.
- Set the screen itself to 60 if it can do that: at 30 everything on it moves in larger steps, however it gets there.
- With several screens of ProPresenter's that differ, the largest counts. Choose another in the list beside it.
- While ProPresenter shows on no screen, it goes by the display that is connected, and says so. If ProPresenter runs on another computer, this app can't
  see its screen: 60 fits, unless that screen shows 50.
- For the stream's own screen, choose what OBS itself runs at: in OBS under **Settings**, **Video**.

### NDI: a screen over the network, without a cable

Any of the app's screens can also go out as **NDI**, for OBS, vMix, a TriCaster, a switcher or a TV box on the same network.

1. NDI's own free software has to be on this computer. If it isn't, the switch says so, and **Get it…** opens its download.
2. **Screens**, choose the screen, and switch **NDI** on.
3. In the other program it is in the list of NDI sources, as this computer's name and **LTE** with the screen's name, or the name you gave it.

- One of several builders can be an NDI source of its own: **Goes to**, **New NDI output for it**, in Builder.
- **See-through** is on for the stream's own screen: a lower third lies over the camera there, with no key and no color to take out.
- **With sound** sends the songs and videos that Shows plays, as they are set under **Sound** in the **Record** window.
- It says how many programs show it, and when one has it on air. It goes on by itself the next time the app starts.
- **To a TV:** the TV, or the box on it, needs an app that shows NDI (on a Fire TV the free FeedWatch does). A small one can't keep up with a large see-through picture:
  **Set it for a TV** makes it 1280 × 720, 60 a second, not see-through, in one press. Syphon never leaves the Mac it is on, so it can't go to a TV.
- It is a lot for a network, about 100 Mbit a second for each screen while somebody looks: use a cable, not Wi-Fi.
- NDI® is a registered trademark of Vizrt NDI AB. More on it: [ndi.video](https://ndi.video).

### Scrolling lyrics: a song as a music app shows it

The whole song stands on the screen, the words that are up are bright, and it moves along with every slide. It goes by the
slides, so a chorus that comes back, a jump and an extra round are right by themselves. Nobody has to time anything.

It follows **Shows** and **ProPresenter** alike, whichever has the slide on air, and it goes wherever a screen of this app goes:

- **A screen of its own.** **Screens**, **Add screen**, **Scrolling lyrics for ProPresenter**: a see-through picture for it (Syphon, or NDI), with a guide
  beside it. Any other screen (a projector, SDI, OBS, a Wi-Fi screen) can have it too: choose **Songs as scrolling lyrics** under what it shows.
- **Only the words.** Such a screen starts with nothing on it but the words. Whatever else is ticked for it (lower thirds, backgrounds, props) is drawn
  again with every picture, and a frame or snow, which is a see-through video, is by far the most work. The row **On it** says what has been added, and
  **Only the words** takes it all off. **Put it back**, beside it, undoes that. **Every screen**, at the top, leaves these screens alone.
- **How fast it moves.** Beside Syphon and NDI, and in the guide, it says how many pictures a second go out while something moves. Press **Show sample
  words** and wait a few seconds. Around 60: if it still catches in the room, the cause is ProPresenter or the screen. Well under 50: it is this computer.
- **Check before the service** looks at these screens too: only the words, Syphon or NDI, how fast it moves, and a display that shows only 30 a second.
- While you work in ProPresenter and it shows the lyrics, moving frames and snow rest on this app's own two monitors, to keep the computer free. On air
  they go on.
- **A template.** In Builder, **New template**, **Scrolling lyrics**. Link songs to it in Shows (right-click the song, **Link to a template**), and they scroll in it on the stream
  and wherever else the template goes. Its title slide goes up as it looks.
- **A layer in Builder.** **+**, **Scrolling lyrics**. Pull it to the size and place you want. **Turn this layer into a template** makes a template of it.
- **On the platform.** **The song, scrolling** is one of the pieces of a stage layout.

**How it looks is a template.** Open it from the **Templates** strip in Builder, or with **Edit in Builder** beside the screen under **Screens**. The settings are in the panel beside
the layer, under **Content**, **Style** and **Motion**. Every change shows on **Preview at once**. What is on air stays as it was until you press **TAKE TO AIR**; if you
press **Done** without it, the next song has the changes.

- There are twelve to start from: Music app, Big on the left, Centered, Spotlight, Card, Two lines low, One slide large, Moving color, Fly through, Classic letters,
  Tall capitals and Two languages. Everything about them can be changed.
- **Place and line up** has nine places to stand, left, center or right, and sliders to move, narrow and lower it. Under **Style**: font, size, size of the other
  words, room between letters and lines, colors, outline, shadow, glow, a plate behind the words, one or two colors behind it all, how many slides show before and
  after, and the fade at the top and bottom. Under **Motion**: scroll or fade over, how fast, and the feel of it. **Back to normal** undoes one group.
- **Slow, medium and fast songs.** Under **Motion**, **Speed** gives a song one of three times: 1100, 650 and 300 milliseconds to start with, and a slider for each. **How it knows a song's
  speed** says where it comes from: how fast the moving background behind it in ProPresenter goes, how quickly its slides follow each other, or only what you choose. **Slow**, **Medium** and
  **Fast** beside the song's name choose it by hand: that counts first, and is on air at once. The line under them says why it goes at the speed it does. A background is measured from its file,
  so ProPresenter has to be on the same computer. The app does that by itself while nothing is up; one it sees for the first time in the middle of a song takes a few seconds, at the medium speed.
  The videos behind your own slides in Shows are measured the same way, songs first, with or without ProPresenter.
- **A speed of its own for each song.** Under **Motion**, set **Speed** to **Worked out for each song** and there are no steps: every song gets a time
  anywhere between **Slowest** and **Quickest**, worked out from its drums, else from how fast its background moves, else from how quickly its slides are
  clicked. **How it knows a song's speed** can be set to only one of them. With drums the words can also take half a beat, one beat or two. The box in the
  panel says the time, where it lies between the two and why. If you know a song's tempo, type it there (**bpm**) or press **Tap it** along with the song:
  that counts first, and it is kept with the song on every computer.
- **Listening to the drums.** **Remote**, **Equipment**, **Drums**: turn on **This computer listens to the drums** and pick the sound input. Best is a feed
  of only the drums from the sound desk; the whole band works too, or a microphone near them. It needs about six seconds of drums. The tempo stays when the
  drums rest, and the song has it from its first slide the next time. If it hears half or twice the tempo, press **Half as fast** or **Twice as fast** once.
  Only the tempo is kept, never the sound. It is off until you turn it on, and is set for each computer.
- **Jumps go quickly** (Motion): a jump of more than two slides, back to a chorus for example, takes 400 ms at most, in a slow song too. It is on in new
  templates and screens, and off in everything you already had. In **Fly through**, the slides that come back after such a jump fade in where they
  belong, in looks you already had too: flying in from close up made the picture freeze for a moment.
- All the words of a song have one size, the one its longest slide still fits in. When that is smaller than **Size**, a line under Size says why.
- **Save as Template…** makes a template of it for any song or screen, and puts it first among the ready-made styles.
- **With**, above Preview, is the song you see it with: the one that is on air, one of your songs, or made-up words. The arrows go through the words as if you clicked the next slide,
  and **Play through** does it by itself. Only Preview shows this.
- One template can be on several screens. Under **Screens** each one says which **Template** its songs use, **What scrolls** (songs only, or everything with words) and what
  happens to the rest.
- A screen that had a style of its own from before keeps it. The first time you press **Edit in Builder** it becomes a template.

- A **title slide** isn't sung, so it isn't in the list. On a **blank slide** the words go, or stay dimmed: your choice.
  Parts named Blank, Black or Empty (with or without a number), Title, Copyright, CCLI, Credits and Logo are left out. A part named "Empty Grave" is sung.
- What isn't a song goes up full screen as usual, or not at all. For ProPresenter it is not at all: it has its own slides.
- **Show sample words** scrolls a made-up song on that screen only, to line things up. It ends by itself when a slide goes up.

#### On the main screen, while the operator only uses ProPresenter

ProPresenter can't scroll lyrics itself, but it can show this app's as a video input, over its own backgrounds. It works best when this app
runs **on the same computer as ProPresenter**: then the picture never touches the network. **Put it in ProPresenter…** in the Screens window
opens these steps, one at a time, and ticks off the ones it can see. The others you tick yourself, and the guide remembers them:

1. In ProPresenter: **Settings**, **Network**, **Enable Network**. Type the port into the guide here; on the same computer the address is `localhost`.
2. The lyrics are handed over inside the Mac (Syphon, above), see-through. The guide switches it on. On Windows, or from another computer, they go out as NDI.
3. In ProPresenter: **Settings**, **Inputs**, **Video Inputs**, **+**. Under **Syphon** choose **LTE Lyrics**, and set **Alpha Type** to **Premultiplied**. (For NDI: **Straight**.)
4. In **Props**, add one named **Lyrics**, and put that video input on it as large as the slide.
5. In **Looks**, add one named **Scrolling lyrics**: on the main screen **Slide** off, **Props** on.
6. Two macros. **Lyrics on**: that look, and that prop. **Lyrics off**: the usual look, and Clear Props. The first goes on a song's first slide with words,
   the second on its last. A title slide before it goes up in your usual look.
7. The screen itself should show 60 pictures a second. The guide says when one shows only 30, as many 4K screens do, and which speed to send.
8. Coming from NDI: once ProPresenter shows the Syphon one, **Switch NDI off** for that screen. The guide offers it only then.
9. **Leave them to ProPresenter**: F1 and F2 on that computer stay ProPresenter's own. Clearing there takes the lyrics off as well.

The operator then clicks slides as always. If anything goes wrong, **Lyrics off** brings the usual slides back.

If this app runs on another computer, the lyrics travel as NDI over the network: use a cable. The words follow by about a tenth of a second.

### A blank slide

**Blank slide** at the foot of Shows opens an empty page at once, in the presentation that is open or in a new one.

**Blank slide** is under every **+** in Shows, on the menu of a playlist, with a right-click beside the slides, and in the editor's strip. It is an empty page: add shapes, pictures and words with the buttons on
top. Words typed in its box are drawn in the theme.

### Slides as pictures

The slides of a show are kept with the show, not in the Media bin. To have one there as a picture: right-click it, **Use it in Builder, or keep it**, **Save to the Media bin…** (in the editor
under **Save as**). It is sharp, 1920 × 1080 or 3840 × 2160, and see-through wherever nothing is drawn, so a frame drawn on a slide lies over the camera. **With its background** saves the whole page instead.
Several slides can be picked first. They go in the folder **From Shows**.

**Open it again.** The picture has the slide in it, with all its layers. Right-click it in the drawer, **Edit it as a slide…** (also in the Media bin, and on a layer in Builder that shows it). Change what you like, then **Done**:
**Change it** puts the new one everywhere the old one was used, **Save as a new one** keeps both. Pictures saved before version 1.105.0 have no slide in them, so they don't have this line.


Right-click a presentation, **Save slides as pictures…**. Each slide becomes a PNG file in a new folder, just as the screen you choose
shows it. **Only the words** makes the rest see-through, to lay over something else.

### Spelling

A word with a red line under it: right-click it for suggestions, or **Learn** it, so that a name isn't marked again.

### Two computers in step

A click on one computer shows the slide on the other too: a second room, a spare that is ready to take over, or one for the stream.
Each one shows its own copy with its own looks and screens, so both need the same library: **Cloud sync**, or **Share as a file**
(below).

1. On the first: **Remote**, **Computers**. Press **Switch it on** if it asks. It shows an address and six numbers.
2. On the other: **Remote**, **Computers**, type both under **Or join another computer**, and press **Join**.

- **What goes along**: slides, backgrounds, announcements, props, messages, timers and the message to the platform. Looks, builders, macros,
  sounds, lights, OBS and other equipment stay with the computer they were clicked on, so nothing is done twice.
- **Both ways**, **Only follow** or **Only lead**: set on each computer. A spare in a second room is usually **Only follow**.
- Joining changes nothing that is on air. A computer that only follows is brought up to date at once.
- If the line goes, both carry on by themselves, and are in step again when it is back.
- A presentation or picture the other computer doesn't have is named there; what it shows stays up. A Bible passage goes along whole.
- **Leave**, or **⋯** beside the name, ends it. More than two is fine: let each one join.
- Use a version that has this (1.69.0 or later) on both, and the church's own network.

### Share as a file

Right-click a presentation or a playlist, then **Share as a file…**. It makes one file (`.ltshow`) with the slides, pictures, videos,
sounds and themes, the Builder looks they are drawn with, and the macros, props, messages and timers they use. Bring it over on a USB stick or in any file sharing, and drop
it on the Shows page of the other computer (or **+**, **Import files…**). One **Undo** takes it out again.

- What is there already isn't added twice. A presentation that was changed on that computer is left alone; the shared one comes beside it.
- A macro, prop, message or timer of the same name: that computer's own is used.
- If a macro in it changes what the screens show, those screen looks come along. Where the other computer has screens of the same names, they are used
  for those at once. Otherwise it asks **Which screen is which?**: choose one of its screens for each, add a new one, or leave it out. Nothing changes on a screen until a macro or you ask for it.
- Equipment and passwords are never in the file, and of a screen only its name.
- A playlist can also come in with **+** beside **Playlists**, then **From a file...**.

### PowerPoint, song files and pictures

Drop files on the Shows page, or press **+** beside **Library** and choose **Import files…**. Each
file becomes a presentation of its own, and one **Undo** takes them all away again. Dropped while a
playlist is open, they go into the playlist too.

| File | What comes in |
|---|---|
| PowerPoint (`.pptx`, `.ppsx`, `.potx`, `.pptm`) | Every slide with its background, words, pictures, shapes, groups and tables, each a piece you can move and edit. Speaker notes, hidden slides and sections come too (a section is a group) |
| SongSelect (`.usr`, `.txt`), ChordPro (`.cho`, `.chopro`, `.crd`), OpenLyrics and OpenSong | A song: its verses and chorus as groups, the order it is sung in, author, copyright and CCLI number. Chords are left out |
| Word (`.docx`), `.rtf` and `.txt` | A song or a reading: a blank line starts a slide, a line such as **Chorus** starts a group |
| Pictures | **Pictures as slides…** makes one presentation, a slide for each picture, in the order of their names |

A folder of pictures dropped on the Shows page becomes a presentation of that name, a slide for each picture.

**What a PowerPoint slide shows where.** Full screen it is the whole slide, very close to how it was
made: a box with more than one size, colour or font in it takes the look most of its letters have.
Where a lower third carries the words, only its title and its main text are used, so the slide's
pictures and shapes don't cover the camera.

**What doesn't come across** is listed after the import (**See what**; the message stays until you
close it), slide by slide: charts,
SmartArt, sounds, videos that aren't kept inside the file, old Windows drawings (EMF and WMF), words
turned at an angle, and pictures PowerPoint only linked to. Animations are left out; the slide comes in with everything on
it. A font this computer doesn't have is shown in another one.
A presentation holds 500 slides, a slide 40 pieces (the smallest are left out), and a table with more
than 32 boxes is left out. For a slide that has to look exactly
the same, export it from PowerPoint as a picture and use **Pictures as slides…**.

**Files to change first.** An old `.ppt`: open it in PowerPoint and save it as `.pptx`. A file with a
password: save it without one. Keynote: export it to PowerPoint. PDF: export its pages as pictures.
ProPresenter files come in through **Import from ProPresenter**, in the same menu.

**While a slide is on air**, an import doesn't open itself, so **Next** goes on from what is up:
press **Open** in the message when you are ready.

The pictures go into the Media bin, in a folder with the file's name, and sync the way the rest of the
bin does. **Cancel** takes out again what this import brought, and nothing else. Nothing is sent anywhere to be converted: the files are read on this computer.

### Slides that go on by themselves

For announcements before the service, or a song that plays from a recording. Under **Presentation**
on the right (or a right-click on its name, **Slides go on**), choose how long each slide stays up:
5 seconds to a minute, or a time of your own such as `12` or `1:30`. **At the end** it can stop on
the last slide, start again from the first, or go on in the playlist: a background on the way goes up
and the next song comes over it; a video that plays in front plays, and there it stops. Announcements
start again unless you say otherwise.

One slide can have a time of its own, or wait for a click: under **Slide**, or a right-click on it,
**Next slide**. Its time is on the slide, and a white line fills under the one that is up.

It starts when you put a slide up, and ends when you clear it (F1, F2) or show something else. The
button beside **Next** counts down; press it to hold the slides where they are, and again to let them
go on. Clearing them ends the hold too. Clicking a slide and the arrow keys work as always. Announcements run on their own layer, so
they keep going while you work on something else.

### Slides that come in by parts

A slide can come in a piece at a time: one line, then the next, with each click on the slide itself, on Next, or on the
right arrow.

- **The quick way**: in the **Slide** tab, next to the transition, press **Words all at once** and choose **One line at a time**. The first
  line comes with the slide, each click brings the next one, and after the last one Next goes on to the next slide. A right-click on the slide
  has it too: **Transition and timing**, **Words come in**.
- **Blanks to fill in**: underline some words (pick them where the slide's words are typed and press **U**), then press the same button
  and choose **The underlined words, one at a time**. The slide comes up with the lines showing and the words missing; each click fills
  one in.
- **Anything on the slide**: in the slide editor (**Edit**), **Comes in by parts** is under the slide. **Add a part**
  picks a shape, a picture or words, and how it comes in, or goes out. Each part starts on a click, with the one before
  it, or after it, and can wait some seconds first. The arrows change the order. **Play** shows it all on the slide you
  are editing; nothing goes on air.

A slide's picture shows how many clicks it has, and "1/3" while it is up. The Next box says when a part of this slide
comes first. The left arrow takes the last part back, and going back to a slide brings it up with everything there. Once
all of it is up, one more click changes nothing on air; **Start it over** (right-click the slide) begins again. The phone,
slides that go on by themselves and announcements do the same. The stage screen always has all of the words.

### Some words in another color, size or font style

Over every box where a slide's words are typed is a small toolbar: bold, italic, underlined, struck through, a color, a
marker behind the words, bigger or smaller, raised or lowered. Pick the words first (or just click in one). Typing
before or after them leaves them as they are. With nothing picked, the size is for all the words. **Ctrl+B**, **Ctrl+I** and **Ctrl+U** (Command on a Mac) work there too;
anywhere else Ctrl+B still opens the Bible.

For all the words of a text layer, its **Content** tab has underlining, lists (dots, dashes, ticks, numbers, letters, roman
numerals; a tab at the start of a line goes one level deeper), the space between lines, a marker behind each line, and
how wide a tab is.

### Words that arrive letter by letter

In the transition picker, **Words** says whether a slide's words change all at once, or line by line, word by word, letter
by letter, or the underlined words last; the slider next to it is the time from one to the next. With **Cut** they are
typed out, like a typewriter. A layer has the same under **Motion**: **Words come**.

### Shapes, lines and drawing on a slide

Open a slide with **Edit**, then **Shape**: a rectangle, a pill, a circle, triangles, a diamond, a polygon, a star,
arrows, a line, or **Drawn by hand**. By hand: click for each corner, or press and drag for a curve; click the
first point to close it, or double-click to leave it open. A shape's own settings (points, how deep, how round)
are under **Style**; **Change its points** lets you drag every corner.

- **A blend** can have up to eight colors, straight across or out from a point (**Gradient fill**).
- **What is behind it** blurs, darkens, lightens, turns gray or inverts what a layer stands in front of. Good under
  words on a busy video.
- **Soft edges** fade a layer out, **Border style** makes its border dashed or dotted.
- **Letters filled with** a blend, a picture, a video, or **what is behind the box**: letters cut out of it. Words with a
  video in them, or cut out, fade in; they don't come letter by letter.

### Lining things up on a slide

Pick several layers with Shift+click, or drag a box round them on the slide. Moving, sizing, turning and any setting
on the right then goes to all of them, and one Undo takes it back.

- **Arrange**: line up edges or centers, the same gap between each, the same size, turn and flip, in front or
  behind, group and lock. One layer by itself lines up with the slide.
- **View**: zoom, rulers, a grid and guides. Drag a guide out of a ruler, or use **Add a guide**. This is only how you look at
  the slide on this computer; it never shows on a screen.
- Type a place, a size or a turn in the boxes under the layer's name. A layer may hang over the edge of the slide: drag it or pull a corner past the edge, here and on Preview in Builder. While
  something hangs over, the picture steps back so you can take hold of it; the button in the corner turns that off. In Builder, **Fill the screen** and **Past the edges** do it in one click, for snow or a frame that
  leaves a gap at the side.

| Keys | |
|---|---|
| Ctrl+A | pick everything |
| Ctrl+C, Ctrl+V, Ctrl+D | copy, paste (onto another slide too), duplicate |
| Ctrl+G, Ctrl+Shift+G | group, ungroup |
| Ctrl+] and Ctrl+[ | in front, behind |
| Arrow keys | move a little; with Shift, more |
| Ctrl and the wheel, Ctrl+0 | zoom, and back to the whole slide |
| Space and drag | move around when zoomed in |

On a Mac it is the Command key instead of Ctrl.

### Words that fill themselves in

In the slide editor, **Linked** puts words on a slide that say what is going on by themselves:

- the **next slide**: its words, notes, group or label; the slide that is up, and which one of how many it is;
- the **presentation**: its name and its copyright lines;
- the **playlist**: its name, the item that is up, the next one, and the headers they are under;
- the **video** or the **music** that is playing: time left, time gone by, its name, the next marker;
- a **timer**, the time of day, the **date**, the message for the stage;
- a **text file** on this computer. Save the file again and the screens follow within a few seconds;
- a **news feed**, by its address: its headlines in one line.

The same list is behind the link button over any words box, so they can be put in the middle of a sentence. With
nothing to say (no video is playing), the layer isn't shown at all. The slide editor shows an example there, so there is
something to design with.

### Layers that come and go by themselves

A layer of a slide or a prop can be **Shown only when** something is so. Pick the layer, and under **Layout** or **All**
choose **+ A condition**: a timer (running, has run out), the video or the music (playing, nearly over), some words (say
something, are empty), a slide being up, a camera. With more than one, choose whether all, any or none of them have to be so.
In the editor the layer is always drawn, to work on; the screens follow the conditions. Slides in the grid show the layers that would be up now.

### One set of designs: Builder's looks in Shows, and back

A look you made in Builder can be used anywhere in Shows. It stays one look: change it in Builder, press **Save**, and it
changes everywhere it is used, on air too.

- **On a song or a slide**: **Theme**, then **Looks from Builder**. At the top of that box, choose **The whole presentation**
  or **This slide only**. They are also in the right-click menus, in the Bible window, on a message, and on the Presentation tab.
- **On one screen**: **Screens**, click a screen, and choose what it **Shows**: the look on air, slides full screen, one of your
  themes, or one of your Builder looks. The stream can have a lower third while the projector has a full-screen look and the
  lobby a third one, from the same click. **With it** says what else goes there (backgrounds, props, messages, announcements).
  The stream itself always shows the look you take.
- **From a slide, a macro, a key or a MIDI pad**: the action **One screen** gives a single screen another design.
- **From Shows to Builder**: right-click a slide, or a theme in the Themes window, and **Save as a Builder look**. It goes into
  the folder **From Shows**. A look can also be **copied as a theme**, to change it without touching the first one.
- **In Builder**, the name beside **Preview** says which look you are changing. **Changed** and **Save** appear when it differs
  from the saved one. Click the name to save it as a new one, undo the last save, or show it on a screen.
- A song's lines aren't drawn on a layer made for Bible verses when the look has another one for words. A layer that is for one
  group only (**Shows on**) appears on that group only.
- Deleting a look says first where it is used. Those screens go back to the look on air.

### Themes with a title, a Scripture and a lower third slide

A theme is how slides look on a full-screen screen: font, colors, margins, background. It can also have **slides of its
own**, each with a design: one for the words of a song, one for a title, one for Scripture, a lower third, and any more
you like.

- **Theme > Edit themes...**, then **Add a slide**: Words, Title, Scripture or Lower third. Click one to design it in the
  slide editor, with shapes, pictures, linked words and all the rest. Right-click for its name, its place and Delete.
- The **first** one is for every slide that asks for nothing else. **Bible passages** take the one called Scripture by
  themselves, with the verse and its reference each in their place.
- To choose another one for a slide: right-click it and pick **Theme**, or use the **Theme** button. With several slides
  picked, it is for all of them. The same menu has the slides of your other themes, for that slide only.
- A slide remembers the **name**: give the song another theme that has a Title too, and its title slide stays a title.
- Made something good on a slide? In the slide editor, **Use on... > Add it to a theme** keeps the design as one of the
  theme's slides, and **Make it a theme** starts a new theme with it.

### Stage layouts: what the people on the platform see

A stage screen starts with a ready-made layout: Singers, Speaker or Timer only. You can also **make your own**.

- In the **Stage** tab (or **Screens**), every layout is a picture. Click one and the stage has it.
- **Change this layout** makes one of your own from it and opens it in the slide editor. **New layout** starts with an
  empty one, or from Singers, Speaker or Timer only.
- In the editor, **Stage** adds the pieces: the words now, the words next, the notes, **a picture of the slide that is
  up**, **a picture of the next slide**, the song and the group, the next group, the next item in the playlist, the time,
  the timer in the toolbar, the time left in the video, and your message. Move them, and change their size and color.
- The stage keeps the old layout while you work, and gets the new one when you press **Done**.
- Right-click one of yours for its name, a copy, which screen to show it on, and Delete.
- A slide or a macro can change it: right-click a slide, **Add an action > Stage layout**. The singers get the
  words now and next during the songs, and the speaker gets notes and a timer for the sermon.

### Chords for the band

Chords go over the words on the **stage screen**. The room, the stream and OBS never show them.

- Open a song, then **Presentation > Chords > Add chords** (or right-click a slide, **Chords**).
- Click a letter and type its chord. **Tab** goes to the next word, **Enter** is done, an empty box takes a chord off.
  Drag a chord to move it. The **+** at the end of a line is for a chord after the last word, and on a slide without
  words (an intro) you can type several: `G D/F# Em`.
- **Paste a chord sheet**: from SongSelect, Planning Center or a chord site, with the chords over the lines or in
  [brackets]. They go to the same words on your slides, however the slides are cut, and it says how many found a place.
- **Same chords as** gives verse 2 the chords of verse 1, syllable by syllable.
- **Played in** changes the key, with - and + or from the list. The chords as they were written are kept, so you can
  always go back. Change it here or in the Presentation tab, also while the song is up.
- **On the stage** says how they look on every stage screen: letters (G Em C), numbers (1 6m 4), Roman numerals (I vi IV)
  or Do Re Mi. Each stage screen can have its own in the **Stage** tab. The ready-made layout **Band, with chords** has
  them on; on a layout of your own, click the words and look for **Chords**, with their color and size.
- Chords stay with their words when you change the words, cut a slide in two or join two.
- New songs bring their chords along: pasted lyrics, ChordPro, OpenSong and OpenLyrics files, and songs from a Planning
  Center plan that have a chord chart (in the key the plan says).
- A picture of a chart works too: right-click a slide, **Chord chart**, and add **The slide's chord chart** to a stage
  layout.
- **Save as a chord sheet** makes a ChordPro file in the key you play.

### Every output at the same time

OBS, a switcher, the projectors, the side screens, NDI, a recording, a live stream, the lights and MIDI all run at once, and
each screen has a look of its own. **Screens** (at the top of Shows) says under each picture where that screen goes and how it
is doing: *In OBS, on air*, *Open*, *Sending*, *Waiting for its display*. A screen can go more than one way, so its picture
can be on the projector and out as NDI.

- **Add screen** lists the displays that are plugged in, by name. Click one and the screen is made for it; **Open** puts the picture there. One that
  ProPresenter is using is gray.
- **All on** opens every screen that has a display, and starts SDI and NDI. It names the screens that have no display yet. **All off** closes and stops them, after it has
  asked. OBS, a recording and a live stream are never touched by either.
- **Over the cameras, in a switcher** (**Add screen**) puts graphics on an ATEM or another switcher. Three ways:
  - **Fill and key, on two HDMI outputs**: one display output carries the picture, the next one its shape. Plug both into
    the switcher and set both displays to the switcher's own size and rate. Soft edges and shadows stay soft.
  - **Fill and key over SDI (DeckLink)**: a Blackmagic card with a key output. Choose the card, the size, and what it sends:
    **Fill and key**, **Over what comes in** (the card lays the graphic over its own input) or **The picture only** (one cable).
    A computer with several cards, or a card with several pairs, sends a different screen from each at the same time.
  - **One HDMI cable, on green**: the switcher takes the green out. Edges are hard, so use it when there is only one input free.
- **In the switcher**: a luma key, *pre-multiplied* on, with the first cable as its fill and the second as its key. With the
  ATEM linked, **Set it in the ATEM...** does that for you on a downstream key that isn't on air.
- **Start with the app** is for a card that is always yours. Leave it off if ProPresenter or another program uses the card too.
- **Behind it** puts black, green or blue behind one screen. The stream's own page stays see-through for OBS.
- **Duplicate** makes another screen that shows the same, to send somewhere else as well.

### Projectors: side by side, straight, and the same color

All of this is in **Screens** (at the top of Shows), on the screen you click.

- **Another display** makes one screen out of two to six: **one wide picture** (side by side, or one above the other) or
  **the same on each**. For projectors that overlap, set **Shared edge** to how much of the picture both show; the edges
  then fade into each other. **Blend** makes that strip lighter or darker. For TVs or an LED wall leave Shared edge at 0.
- The words stay whole in the middle and the background runs to the edges. That is the shape **Words whole, backgrounds to
  the edges**, which is good for any screen that isn't 16:9.
- **Corners and color**: drag the corners until the picture is square on the wall, or click one and use the arrow keys (one
  dot; with Shift, ten). Then brightness, contrast, middle tones, and less red, green or blue to match two projectors. Each
  display has its own. Double-click a slider to put it back.
- **Mask** hides part of a screen: rounded corners, soft edges, a round screen, or boxes and ovals of your own. A black and
  white picture works too. A saved screen look remembers which mask is on.
- **Test patterns**, under **Tools…**: a grid with the size and name of each display, color bars, black to white, focus, plain colors, and
  a flash with a beep to see if the sound is late. They cover the screens you tick for as long as that window is open, and
  never the stream unless you tick it.
- **Tools…**, **All screens in a window** shows every screen, live, in a window you can put on another monitor. Click one to see it alone.

### The calendar: things that are done by themselves

**Calendar** (at the top of Shows) does something on a day, or every week, at a time: the countdown five minutes before the
service, the slides in the lobby at half past eight, everything off at noon.

- Click a day. Type a name, choose **Once** or **Every week**, set the time, and under **What is done** add the same things a
  macro can do. **Try it now** does it once, on the screens.
- A weekly one can have a last day (**Until**). Click it on the day it shouldn't happen and choose **Leave this day out**.
- The calendar is the same on all your computers, but only the ones where **This computer goes by the calendar** is on do
  what it says. Turn it on at the one that runs the screens. The app has to be open there.
- If the app was closed or the computer asleep, nothing is done late. A note says what was missed, with **Do it now**.
- **To the second**, under the time, is for a time like 11:59:50 PM. A countdown to midnight: in Builder, add the
  last ten seconds (New Year's 2027 pack) to the frame you have up, save both as one look, and put that on the calendar
  with **Add → Look**. The frame goes on without a break, and the countdown comes over it on the second.
- Right-click a macro or a playlist and choose **Put it on the calendar**. Pick the day and the time there, then press
  **Put it on the calendar**. Until then nothing is on it.
- A macro can also **run when the app opens**, on this computer (the switch is under its steps).

### Folders, and props and messages that come down by themselves

- **New folder** under Macros, Props or Messages keeps things together. Drag onto its name, or right-click and choose
  **Folder**. The arrow folds it away.
- A folder of props can be **Only one at a time** (the dots beside its name): putting one up takes the last one down.
- A prop or a message can come down by itself after some seconds, and have a transition of its own.
- A message with a countdown in it can come down **When its timer ends** (under **Comes down**). One that is put up when the timer is already at 0:00 stays up.
- A message can be a bar, as it was, or use one of your themes (**Look**).
- A timer can **change color as time runs low**, for example yellow with a minute left and red at the end, on every screen
  where a line is only the timer. **Start all**, **Pause all** and **Reset all** are above the timers; **+1 min** and the others
  change what is left while it runs.
- New things a macro, a slide or the calendar can do: start a playlist, set a timer or give it more time, every timer at
  once, and the play controls (pause the video, go to the last 30 seconds).

### Lights, cameras, projectors and other equipment

**Remote**, **Equipment** is the list of the other things in the room this app can run. Press **Add** and choose what it is:

| What | What it can do |
|---|---|
| Stage lights | Scenes you make: channels and how bright, or a color, with a fade. Art-Net or sACN, to the lights, a DMX box or the desk |
| PTZ camera | Goes to a position saved on its own remote; home, on, off (VISCA over the network, port 1259, or Sony's) |
| Projector or TV | On, off, blank, and which input (PJLink) |
| HyperDeck recorder | Record, stop, play |
| MIDI | Notes, controls, programs, machine control, show control |
| OSC | Any message: QLab, a sound desk, a lighting program |
| Ross switcher, relay box | GPI and custom controls; relays that open and close |
| Web address, network message | Anything else that is run over the network |

- Type its address, make a command, and press **Try it**. The dot beside its name is green when the last one arrived.
- Then use it: on a slide (the dots beside the command, **Put it on the selected slide**), in a macro, on the calendar, from
  a Stream Deck, a MIDI pad or a key. A slide can turn the lights blue and the camera to the pulpit as it goes up.
- The list is the same on every computer. Only the one with **This computer controls it** on sends anything, so nothing is
  done twice. It is turned on where the first one was added.
- Lights: give this app a universe of its own at the desk. **Give them back to the desk** stops sending.
- A projector has to have network control switched on in its own menu, and often stays reachable only in network standby.

### Keys of your own

**Remote**, **Keys**: press **Set a key** beside anything a button can do, then the key, with Ctrl, Alt or Shift if you like.
It works on every page of the app, on this computer. A letter or a number on its own waits while you type. Keys the app
uses (F1 to F4, F6, F7, Ctrl+C and the like) can't be taken. Yours are also in the list of shortcuts (press **?**). Right-click a
macro, prop, message, timer or sound and choose **Key, button or pedal** to go straight to it.

The **...** beside the search saves your keys and MIDI buttons in a file, and brings them in on another computer (the same menu is
under **Stream Deck and MIDI**). A macro or a song is found by its name there; between a Mac and Windows, Command becomes Ctrl.

### Timecode: slides that follow the tracks

If the band plays to tracks (Ableton, MultiTracks Playback, a recorder) and those send timecode, a song's slides can follow it.

1. **Remote**, **Equipment**, **Timecode**: turn on **This computer follows timecode** and choose how it comes:
   **MIDI (MTC)** and which input, or **Sound (LTC, SMPTE)** and which sound input and channel. A Mac asks once for the microphone.
   The big clock runs when it arrives.
2. Open the song, press **Timeline**, then **Timecode**. Type at what time it begins, or press **The time now**.
3. Press **Record** and let the tracks play: go through the slides once. From then on they go up by themselves.

- Jump in the tracks and the slides jump too. When the tracks stop, the slide stays.
- Each song has a time of its own (01:00:00:00, 02:00:00:00...). When the next one's time comes, its slides take over.
- The pause button beside the slides holds them while the tracks play on. F1 takes it all down, and it stays down.
- The timeline's own sound isn't played while timecode runs: the tracks are what is heard.

### Lighting cues on slides

Right-click a slide, then **Lighting cue**. The first time, pick your console and type its address; the window says what to turn on
in the console. Then type the cue's number and press Enter. The number is shown on the slide, and the console goes to that cue as
the slide goes up.

- **Which consoles**: every one. The list has a ready setup for the common ones (the table below), and **Any other console or
  program** for the rest.
- **The next one**: on a later slide, the next number is in the menu, one click. **Go: the next cue** just presses Go.
- **Something else**: stop, release, run a macro, set a level, or a command of your own, as far as that console knows them.
- **Several slides**: select them, right-click, **Lighting cue**. A switch gives each slide the cue after the last one.
- **Try it** sends it now. Right-click the slide again to change it, send it or take it off.
- The same menu is in macros and in the calendar. Cues with a name (**Remote**, **Equipment**) are for buttons, pedals and keys.
- Only one computer should control the equipment: the switch is in the Equipment window.

#### Every console, and the ones with a ready setup

| Kind | Ready to use |
| --- | --- |
| Consoles | ETC Eos, Ion, Element, Gio, Nomad, ColorSource, Cobalt, Congo and SmartFade; grandMA2, grandMA3 and dot2; ChamSys MagicQ and QuickQ; Obsidian ONYX and Elation M-PC; Hog 4; Avolites Titan; Strand and Vari-Lite NEO; Zero 88 FLX; Vista; Compulite Vibe; LightShark; Leprecon LP-1600; Chauvet Obey and small desks like it |
| Programs on a computer | Lightkey; QLC+; ShowXpress, SweetLight and QuickDMX; ENTTEC ELM; MADRIX 5; Resolume; Pangolin BEYOND; and every program that learns MIDI: Daslight, Sunlite, SoundSwitch, Luminair, Lightjams, DMXIS |
| Buildings and architecture | ETC Paradigm and Echo; Pharos; CueServer; Philips Hue |

The window says for each what to turn on in the console, and only offers what that console can do.

**Any other console or program** is told whatever its manual says it wants to hear. Choose how it is told, then write down one
line for each thing it can do (go to a cue, Go, Back, Stop, Carry on, Release, a level) and leave out what it can't:

- **How**: OSC over UDP or TCP, plain text over TCP (Telnet) or UDP, a web address (GET, POST or PUT, with headers), a WebSocket,
  MIDI notes, controls and programs, MIDI Show Control, and MIDI Show Control over the network.
- `{cue}`, `{list}`, `{level}` and `{fade}` are filled in. `{cue-1}` is for a console that counts from 0.
- Two lines are sent one after the other: a press and a release.
- A console that wants a sign-in first gets it as the line opens. `{pw}` is the password, which stays on this computer.
- **Try it** sends one now. The app can say that it was sent; whether the lights moved, only the room can say.

A console that takes nothing but DMX: **Another one, by DMX** sends it channels over Art-Net or sACN, and it uses them as buttons.

### A lighting console that runs the slides

**Remote**, **Equipment**, **Lighting console** under **Comes in**: turn it on and choose what the console speaks.
With **OSC**, put `/shows/next`, `/shows/slide 3` or `/shows/macro Offering` in a cue of the console; the window has the whole list.
With **Art-Net** or **sACN**, choose the universe and send the console's output to the address it shows. Then either press
**Learn** beside anything a button can do and bring a channel up past half, or give it six channels in a row that pick by number:
slide, playlist item, macro, look, prop and clear. What is up already when the console is first heard does nothing. Use a universe
the lights don't.

### Library settings: groups, labels, copyright lines, fonts, songs used, earlier copies

**Settings** has a page for each; the button beside **Library** opens them there. Everything here goes to your other computers with Cloud sync, except what is printed.

- **Groups**: the names in the menus, the color of each, and the key that jumps to it. A new color goes to every song that had
  the old one; a new name offers to rename the songs too. One **Undo** puts it back.
- **Labels**: the same for the words under a slide (Repeat, Slowly...).
- **Copyright**: show a song's name, writers, copyright lines and your CCLI license number on the first slide, the last, both or
  all of them, where and how large you like. It is off until you turn it on. The lines come from a song's **Copyright** box; the
  window says which songs have none.
- **Importing**: how words come in from now on: lines on a slide, capitals, commas and periods at the ends, and the theme.
- **Songs used**: a list for your CCLI report. A song counts once a day, when it has been on a screen for 10 seconds. Choose the
  dates, then **Save as a spreadsheet** or **Print**. Turn it off for a rehearsal, or take a day off the list afterwards.
- **Fonts**: every font your songs, themes, props, messages and stage layouts use. The ones this computer doesn't have come first, with
  the font that is shown in their place. **Replace...** puts another one in everywhere, in one step of **Undo**. To keep a font, install it
  on every computer that shows slides. After an import, the app says if a font is missing.
- **Earlier copies** (in the app): while you work, the app keeps a copy of the whole library every half hour: all of them for two days, then
  one a day for a month and one a month for a year. Pick one to see what is missing or different now, and bring back just that, or
  all of it. **Undo** takes it back. **Keep a copy now** makes one that stays, before a big change for example. Each computer has its own.
  Pictures and videos deleted from the Media bin don't come back with it.

Wherever a font is chosen, the list has every font of this computer, each in its own letters; type to find one. Paler ones aren't on
this computer. **Another font by name...** is for one that only another computer has.

**Popular with churches** comes first in every list of fonts: the ones churches use most, by what they are for (**Song lyrics**, **Scripture**,
**Names and lower thirds**, **Tall and bold**, **Sermon titles**, **Come with a Mac**, **Come with every computer**), the most used first. All of them are
free: nothing in there has to be bought. Most come with the app, so they look the same everywhere. Helvetica Neue, Avenir, Futura and Gill Sans come with a
Mac, so only a Mac lists them. A slide made with one of them on a Mac shows the closest font in the app on a Windows computer, and in OBS there:
Inter for Helvetica Neue, Figtree for Avenir, Jost for Futura, Cabin for Gill Sans.

### What the app has said

Once a warning has come up, a bell appears at the end of the toolbar, with the number of warnings that went by before anyone closed them.
Click it for a list of what the app has said since it was opened.

### Printing

Right-click a presentation or a playlist, then **Print...**: the order of service, the words (with chords and notes if you like), or
small pictures of the slides. The computer's print window can save it as a PDF too.

### Timelines: slides that follow a song or a recording

For a song that plays from a track, or a reading with music: go through the slides once while it
plays, and from then on they follow by themselves.

1. Right-click the presentation and choose **Timeline…** (or **Record one…** under **Presentation**
   on the right). A panel opens under the slides.
2. Choose the sound. It comes from the **Audio** list; **Add a sound…** brings in a new one. **No
   sound** uses a clock, for a video that has its own sound.
3. Press **Record** and put each slide up at its place: **Next**, the arrow keys, Space or a click.
   Press **Stop** at the end. With clicks going to Preview first (**Settings, General**), nothing goes on air while you record.
4. Press play, there or in the bar above the slides.

Every slide has a mark on the track. Click a mark to type its time or move it by a tenth of a second,
or drag it. Click the track to go to a point; from there, **Record from here** records the rest again
and keeps what is before it. **⋯** adds a mark for the selected slide, or removes the timeline.
**Start with the first slide**: put the first slide up, and the sound starts and the rest follow.

While it plays, clicking a slide and the arrow keys still work, and the next mark comes at its time.
The button beside **Next** holds the slides while the music goes on. Clear the slide (F2) or show
something else, and the music goes on but the slides leave the screen alone until you put one of them
up again. F1 stops everything, a recording too: what was recorded up to then is kept. A slide you
**skip** keeps its mark but doesn't come up. When it has played to its end, the last slide stays.
The sound comes out of this computer, as for everything in **Audio**.

### Planning Center: a planned service becomes a playlist

Press **+** beside **Playlists** and choose **From Planning Center…**. The first time, connect it:

1. Open Planning Center's token page (the link is in the window) and sign in there.
2. Under **Personal Access Tokens**, make a new one. Any name will do.
3. Copy its **Client ID** (also called Application ID) and its **Secret** into the two boxes, and
   press **Connect**.

Then pick the kind of service and the date. The window says what each item becomes before anything
is made, and you can untick what you don't want:

| In the plan | In the playlist |
|---|---|
| A header | A header |
| A song that is in your library | That song, in the plan's order. It is found by its CCLI number or its name, and its words are never changed. If the plan's order names a part your song doesn't have, it plays in its own order, and the window says so |
| A song that isn't | A new song with the words, writer, copyright and CCLI number from Planning Center |
| An item that names a reading, such as *Scripture Reading: Luke 2:1-14* | That passage, in the Bible chosen under **Bible** |
| Anything else (countdown, message or sermon, a song with no words there) | A gap with its name, to fill in with **Choose a presentation** |

**When the plan changes**, right-click the playlist and choose **Update from Planning Center…**. The
order and the new items come in; the window marks what is new. What you filled in stays, even when
the item was renamed over there, and so do the orders you chose, the Bible its readings are in, and
anything you added yourself. What you took out stays out unless you tick it again. One **Undo**
takes a whole import back.

Making a playlist only reads: nothing in Planning Center is changed. The Client ID and Secret stay on this
computer and are only sent to Planning Center. They aren't in Cloud sync, so connect each computer you
plan on. **Disconnect**, in the same window, forgets them.

### Planning Center Live: where the service is, and moving it along

The **Plan** tab on the right follows a service in Planning Center Live. Choose the service once, or right-click a playlist
that came from Planning Center and choose **Follow in Planning Center Live**.

- **The clock** counts down the item that is on. **Its length** counts the minutes it has in the plan, **On time** counts to
  when it was planned to be over, **End on time** to when it has to be over for the service to end on time. Past zero it
  turns red and counts on.
- **Take control**, then **Next** and **Back** move the service along for everyone who follows it. Only one person can be
  in control; if somebody is, it asks before it takes it from them. **Let go** when you are done. Your Planning Center
  account has to be allowed to control services.
- **Move along with the playlist**: when you go on to an item of its playlist here, Planning Center Live goes on to it too.
  Only forward, and only while you are in control. Off until you turn it on.
- **On a screen**: in the slide editor or a stage layout, add a text layer and choose **Linked text**, **Planning Center Live**:
  the item that is on, the next one, the time left (three ways), or how long it has been on.

It needs the internet. When Planning Center can't be reached it says so, keeps showing where the service was, and asks again.

### Builder: layers at the left, everything ready-made under Preview

- **The left side** is only for layers: a card for every layer, and the selected layer's settings under it. At the
  foot: **automation rules**, **live data** and the **brand theme**.
- **The strip under Preview** has four tabs, each with pictures: **Templates**, **Looks** (yours, in their folders), **Frames** (the ones
  that come with the app, by pack, with their colors as dots) and **Media**. A click puts it on Preview; a right-click has the rest. Drag its
  top edge for more room, or **Hide** it.
- The strip has one height on every tab. When there are more cards than fit, the magnifying glass finds them by name, folder or color. Esc empties it.
- **Trying frames.** One ready-made frame after another doesn't ask each time. It asks when your own work is on Preview. **Undo** brings the last one back.
- A look you save is the look on Preview, with its name above it. When there is no room for more looks, the app says so and doesn't keep the new one. To
  make room, delete a folder of ready-made looks you don't use. They stay under **Frames**.

**The menus have levels.** A right-click shows what is done every week; the lines with an arrow open the rest of that group.
Start typing with a menu open to find a line, whichever group it is in.

What is set once (OBS, ProPresenter, Cloud sync, the keys) is in [Settings](#settings).

Clicking a graphic in the Preview brings the Layers tab forward. The selected layer's
settings have their own tabs: **Content** (what it says and where it comes from),
**Style** (fonts and text colours, the background shape and picture, matching other
layers), **Layout** (position, size, when it shows, stacking), **Motion** (entrance, exit
and loops) and **All**. The tab you pick stays picked as you move between layers. Groups of
settings fold: click a group's heading. "Match other layers" and the ProPresenter clear-key
tuning start folded.

**Type a number.** Click the number beside any slider and type the one you want. Enter takes it, Esc leaves it as it was. Under **Layout**, the
position and size are boxes to type in: right-click a layer, **Transform**, **Exact position and size…** goes straight there.

### Layer cards

Each layer is a card. Its top line answers "is this on air?": the eye (shown or hidden in
Preview), the name, and a chip saying where the layer stands in **Program**, which is what
OBS shows:

- **Live** (red): on air in OBS right now.
- **Ready** (amber): taken and armed, waiting for its slide or for something to show.
- **Off** (grey): switched off on air.
- **Not taken** (blue, dashed): only in Preview so far. Press **TAKE TO AIR**.

"edited" on a chip means you have changed that layer in Preview since the last Take.

Only the card you pick is open. The others are one line each, with the lower thirds that are linked to them
underneath and, for a video, a thin line along the foot that shows where it is. Click a card anywhere to open it.

Under it, two lists you can change on the fly:

- **Shows on**: when the layer goes on air. A ProPresenter slide label or group, any
  slide, always, or never.
- **Graphic** (Image / Media and Logo layers): the picture or video it shows. Pick one
  from your Media bin or straight from a pack (the Christmas frames, plates, slates...).
- **Look** (text layers): restyle the layer from a pack look or one of your looks
  (position, box and text style; its words and its ProPresenter label stay as they are), or
  give it a background picture from the Media bin.

**+ Attach a lower third** on a frame makes a lower third come up with it, in the matching plate. **+ Picture or video** does the
same for a picture: see [A picture or video in a lower third](#a-picture-or-video-in-a-lower-third).

**+ Add a layer** opens the list of layer types, grouped as Text, Lists, Graphics, Pictures and Motion.
One more of a kind that is there already gets its own name (**Scripture 2**) and its own place, above the first one.

### Right-click menu

Right-click a layer on the **Preview** monitor (or its card in the Layers list; on a Mac,
Control-click or a two-finger click) for the edits you reach for most:

- **Transform**: center on screen, horizontally or vertically; line it up with the safe area
  (left, right, top or bottom edge of the inner dashed guide); move it to the lower third or
  a corner; full width; fill the screen; reset it to its first size; or open the exact
  position and size.
- **Arrange**: bring to front, bring forward, send backward, send to back, and its stacking
  layer (behind the lower thirds, normal, on top of everything).
- **Hide / Show this layer**, **Shows on** (the same choices as the card: any slide, always,
  never, a slide label or group, or type one), and **When cleared** (what F1 and F2 do to it).
- **Animation**: how it comes in and goes out, its speed, and **Play it in Preview**.
- **Background**: style, shape, opacity, drop shadow, border, accent bar, bevel.
- **Text**: bigger or smaller (every line of it), align, vertical position, all capitals,
  shrink to fit the graphic, outline, drop shadow, glow, **Words of Jesus in red** (a
  scripture layer) and **Center the text** (when the text has been moved inside the graphic).
- **Picture** (a layer with an image or video): **Edit…**, **Crop…**, how it fills the box, **Turn this layer into a template**.
- **Edit**: opens the layer's settings on the Content, Style, Layout, Motion or All tab. **Style** starts with the letters of the layer's main line (font, size, color).
  Its other lines, *Text size*, *Background shape* and *Background image / video* are folded: click a heading to open it, and it stays as you leave it.
  Click a line on Preview, and its part opens by itself.
- **Layers here**: when several layers sit under the pointer, pick the one underneath.
- **Rename…**, **Copy look** / **Paste look** (Ctrl+Alt+C and Ctrl+Alt+V; on a Mac, Option+Command+C and V), **Duplicate**,
  **Export this layer…** and **Delete**.
- In the slide editor, **Use its look on the same layer of**: the rest of the group, or every slide of the presentation. Their words
  and places stay.

Right-click empty Preview to **Add a layer here** (it lands where you clicked), **Select a
layer**, or turn the **Safe-area guides** on and off. Like everything in Preview, nothing
reaches OBS until you press **Take**.

From the keyboard: the arrow keys move between entries, → opens a submenu, ← or Esc goes
back, Enter picks. With a layer selected and no text field in use, **Shift+F10** (or the
Menu key) opens the menu on it, the arrow keys nudge it (1 px, with Shift 10 px),
**Ctrl+D** (**⌘D**) duplicates it and **Delete** deletes it (after asking). With a text box you made by hand picked, **Delete** removes only that box.

### Undo, snapping and keyboard shortcuts

- **Undo / Redo:** the **↶ / ↷** buttons by Preview, or **Ctrl+Z** / **Ctrl+Y** (on a Mac
  **⌘Z** / **⇧⌘Z**), step back and forward through your Preview edits, all the way back to
  when the app started: there is no limit on the number of steps. Typing a word or holding
  an arrow key counts as one step, and a picture or video in a layer is kept once however
  many steps it appears in, so a long session doesn't fill the memory. Undo only changes
  Preview: Program and OBS stay as they are until you press **Take**. It never changes the
  ProPresenter address or the safe-area guides, and it is cleared when the app restarts.
- **Snapping:** while you drag or resize a layer on Preview, it snaps to the edges and centre
  of the screen, the two safe-area guides, and the edges and centres of the other layers on
  screen. A thin line shows what it lined up with. Hold **Alt** (**⌥ Option**) to place it freely, and
  **Shift** to keep the move to one direction.
- **Picking a layer under another:** a full-screen layer on top (a snowfall loop, an edge
  frame) no longer gets in the way. A layer you picked in the Layers list drags from
  anywhere inside its box (or resizes from its corner dots), even under the snow; a click
  anywhere else picks the smaller layer under the pointer, and a full-screen layer only
  where nothing else is. Right-click picks the same way.
- **Keyboard shortcuts:** press **?** (or pick **Keyboard shortcuts** from the empty-Preview
  menu) for the full list. The app has its own menus too
  (see [The menus](#the-menus)), so copy, paste and undo work in every text field.

### What 1.17 fixes

- **Announcements are not verses.** A slide like "Mark 6:30 PM – youth night" is no longer
  read as Mark 6:30 in the translation "PM", and "Acts 2:00" is no longer a verse.
- **More ways to write a reference:** "I John", "II Kings", "1st Peter", "Second Timothy",
  "1John" and "2Cor" are the numbered books. A list ("John 3:16, 18"), a part verse
  ("3:16a") and a lower-case book ("john 3:16") stay in the reference instead of showing up
  at the start of the verse on air.
- **Blank slides and automation rules.** A blank or picture-only slide in the middle of a
  deck counts as a slide that doesn't match a rule. A layer that a rule shows only on certain
  slides no longer pops up on every blank slide. A real clear still lets go of the rules.
- An empty Name layer set to **Only with another layer** no longer goes on air as an empty
  box.
- **OBS keeps the Previously Referenced list** when it reloads the browser source (after a
  scene edit or a restart). A list more than 6 hours old is not brought back.
- A layer's exit animation is no longer cut short when an unrelated Take lands. A layer
  set to **Shrink to fit** that is still moving re-fits once it lands.
- **NOT SENT:** if the relay refuses a Take, the Take key says **NOT SENT** in red and the
  caption says OBS didn't get it. Clear everything with ProPresenter not answering says so in the
  caption, and the Take key stays as it was.
- **Ctrl/⌘+Enter** in a naming dialog belongs to the dialog; it no longer takes the edit to
  air. Turning the safe-area guides on or off no longer counts as a change waiting for
  Take, and **Add test verse** stays in Preview.
- **Cloud sync** no longer drops a change you made while a save was failing (for example
  offline). It sends it on the next try.
- **The relay** only answers to `localhost`, so a web page you open can't reach it through
  a look-alike address. It stays up when sent a malformed request. It closes files when a
  download is cancelled, and it says so when the disk is full instead of keeping half a
  file. A **DeckLink** output stopped while it was still starting now stops cleanly.

### What 1.17.1 fixes

- **The ProPresenter address is cleaned up as you type.** A slip like `192,.168.0.113` (a
  comma), spaces, or a whole pasted `http://192.168.0.113:60114/...` becomes
  `192.168.0.113`, and a pasted port goes into the Port box. When you leave the box it shows
  the address the app will really use. An address that still can't be right
  (`192.168.0`, a number over 255) says what's wrong under the box, and the status says
  **Check the IP** instead of **No response**. An address saved with a slip in it is fixed
  the next time the app starts.
- **ProPresenter on the same computer.** When the IP you type is this computer's own
  address (ProPresenter and the app on one laptop), the app reaches ProPresenter directly
  on the computer, so the Mac's Local Network permission and firewalls don't get in the way.
  You can also type **localhost** as the IP.
- **When nothing answers**, **Settings → ProPresenter** says what to check: **Enable Network** in ProPresenter,
  the IP and Port matching ProPresenter's, and on a Mac, Lower Thirds Engine allowed under
  System Settings → Privacy & Security → **Local Network**.
- **Attached lower thirds have their own Shows on**, right in the frame's attach row (see
  below).

### When ProPresenter won't connect

The **Status** in **Settings → ProPresenter** (and the header) says what the app found, not just "no response". It
tries every way in: when the IP is this computer's own, it tries the computer's loopback
(`127.0.0.1`, then `::1`) and the address as typed, and keeps whichever answers.

| Status | What it means | What to do |
|--------|---------------|------------|
| **Not listening** | Nothing on that computer takes the port. | In ProPresenter → Settings → Network, check the **Port** matches, then turn **Enable Network** off and on again: ProPresenter sometimes doesn't start its network when it opens. |
| **Blocked by macOS** | The Mac won't let the app onto the local network. | System Settings → Privacy & Security → **Local Network** → turn on **Lower Thirds Engine**, then quit and reopen the app. |
| **No answer** | Nothing came back from that IP. | Check the IP is the ProPresenter computer's (ProPresenter → Settings → Network); a firewall there can also block the port. |
| **Not ProPresenter** | Something answered, but not ProPresenter's API. | Use the Port from ProPresenter → Settings → Network; ProPresenter needs to be 7.9 or newer. |
| **Name not found** | A computer name that doesn't resolve. | Type the IP address instead. |

Under the advice, a grey line lists each address tried and what it said.

From **1.18.1** the Mac app's program has an identity of its own. Electron apps used to share one, which can stop
macOS asking for, or keeping, the Local Network permission. After installing 1.18.1 on a Mac,
macOS may ask once more: click **Allow**.

### Updates: a restart, not a reinstall

From **1.18** on, an update is a restart. Nothing to download from the website,
nothing to run, nothing to drag:

1. The app checks for a new version when it opens and every five minutes after.
2. It downloads it in the background (usually a megabyte or two) and checks every
   file against the release's checksums.
3. The banner says **Update ready (v…) — restart to use it**. Click **Restart now**,
   or carry on: the next time the app opens, it's on the new version.
4. While one is ready it keeps looking. If a newer version comes out before you restart,
   that one takes its place, so one restart is enough.
5. While something is on air the banner stays away. A small green **Update ready** beside **Cloud** says it
   instead. Click it for **Restart now** or **Later**.

Closed the banner? **Help → Check for Updates…** brings it back. On a Mac it also says when a
version is out but its Mac app is still being made.

Your looks, labels, ProPresenter address, Media bin and Cloud sync code stay as they
are. **OBS updates by itself as well**: its page sees that the app has a newer
version and reloads itself at a quiet moment, when nothing is on screen except
always-on layers like a frame or a logo, which come straight back. It never cuts a
verse. The verse list survives too.

**If a new version doesn't start** on a computer (the console doesn't come up within
45 seconds), the app goes back to the version that worked, restarts on it, and doesn't
fetch that version again. The banner says **Update skipped** and which version it stays on.

**Bigger updates** (a new Electron, which is the engine the app runs on, or a change to
the app shell itself) can't come in this way. They download in the background too:
- **Windows:** the installer runs silently when you click **Restart now** or close the
  app. There's no setup wizard.
- **Mac:** the app copies its new self out of the installer and swaps it in when you
  click **Restart now**. There's nothing to drag.

Installing **1.18.0** is the last time you run an installer by hand. Copies on 1.17 or
older update to 1.18.0 the old way: on Windows by itself, on a Mac by dragging. After
that, every update is a restart. **Help → About** shows the version you're running.
When it came in as a restart, About also shows the version first installed, for example
"Version 1.18.3 (app 1.18.0)".

### Linked graphics: a frame with its own lower thirds

A graphic layer can carry **attached lower thirds**. Put a frame on an Image / Media
layer, then on its card click **+ Attach a lower third**: the scripture is attached, wearing
the look cut for that frame (for a Christmas frame, its matching scripture plate, inside the
frame's border). While the frame is on air:

- the scripture still fires on its **own** ProPresenter label, as it always did;
- when it fires, it uses the frame's plate instead of its own look.

Take the frame down and the scripture goes back to its own look. Switch the frame to another
one and the plate follows it. Each attachment row has three lists: **which layer** (scripture,
reference, name, sermon title, lyrics or any text layer...), **shows on** (when that layer
pops up: a ProPresenter group or slide label, any slide, always, or never) and **what it
wears** (the look made for this graphic, any pack look, one of your looks, or just a
background picture). So the frame can stay up the whole time as the overlay while the
scripture pops up only on the group or label you pick. **Shows on** here is the same setting
as on the scripture's own card; change either and both follow. If it's set to **Never show**,
the row says so in amber: it won't pop up until you pick a group or label.
**✕** detaches it. Add as many as you need, one per layer. If two frames are on air and both
name the same layer, the one higher in the list wins.

The layer that wears a look says so on its card ("Wears ... while ... is on air"), and its
inspector explains that its own position and style show again once the frame is down.

#### From 1.19: any design, a format, and fine-tuning

- **Any design.** An attachment row's look list also offers the design of any other layer in
  Preview ("Same as ..."). So the Pastor's name can wear exactly the scripture plate that goes
  with the frame: the design is converted to the attached layer's kind (a name's two lines
  take the verse's and the reference's styles).
- **Format.** A second list picks a layout for the worn look: like the design, large, large
  and centred, centred, left-aligned or compact.
- **Fine-tune it.** Select the attached layer while its frame is in Preview: the inspector
  edits *the look it wears* (position, size, box, text), and so do dragging and the arrow keys
  on Preview. **Edit its own look** switches back to the layer's own settings.
- **↺ Reset look** puts the worn look back to the matching one.
- **On every frame** puts the same link on every frame layer, so whichever frame is up, the
  name wears the same thing.

### Choosing with a preview

Point at a choice in a list and Preview shows it straight away: a layer's look list, a frame's
graphic, an attachment's look, design and format, the inspector's lists (font, weight, box
style, shape, fit, motion, glow, stacking...) and every choice in the right-click menu
(position, size, arrange, background, text...). A tag on the Preview monitor says it is only a
preview. Move off the list, or press Escape, and Preview goes back as it was. Nothing is saved,
nothing is added to Undo and nothing reaches Program until you click the choice. The arrow keys
preview too, and Enter picks.

### Preview follows ProPresenter

With a ProPresenter address set, the Preview feed starts LIVE. A layer whose slide is live in
ProPresenter (its group or label, a verse for a scripture) shows those words in Preview, so
you style what is really about to go out. A layer whose slide isn't live shows its own example
words (the sample verse, "Pastor Mike Reynolds", and so on) instead of disappearing, so you
never edit a blank. Program still shows only what is live. The feed switch over Preview
turns it off and brings back the sample buttons.

### Accent on both sides

A box's accent bar can sit on the **left**, the **right** or **both sides** of the words
(the inspector's *Accent side*, or right-click > Background > Accent side).

### ProPresenter lists stay current

While connected, the console keeps re-reading ProPresenter: the groups in its library, and the
slide labels in the live deck, the open deck and every deck in the active playlist. A group or
label you add in ProPresenter shows up in the lists within seconds (playlist decks within
about 15 seconds). Names that aren't current stay selectable, so nothing set up earlier is
lost: a group ProPresenter no longer has is under **Older groups**, and a label that isn't on
any of those decks is under **Older labels** (it may still be on another deck). ProPresenter
doesn't share its Settings > Slide Labels list, so a label appears once it is on a slide in one
of those decks; you can always type one in.

### Which layer is which, and which one you are editing
In the Layers list every layer has a **block of its own**, with an edge and some room around it. Lower thirds
that are linked to a frame stand **inside that frame's block**, joined to it by a line: what is in one block
belongs together, and what isn't doesn't.

The layer you are editing is **blue**, in the same way everywhere:

- its block in the list has a blue edge and the word **Editing**. When it is linked to a frame, the frame's block has
  a thin blue edge, and folded to one line it says which one in it is being edited. Linked to several frames, it is
  marked in the one where you clicked it;
- the heading of the settings under the list says **Editing** and its name, which frame it is linked to, and
  whether it is hidden in Preview, by itself or together with the layer it shows with. It stays in sight while you scroll through the settings;
- on Preview there is a line round it and its name stands on it, over everything else, also when another layer is in
  front of it. A layer whose slide isn't live says so there: *Scripture: example words,
  not on air*;
- under **On air now** its tile has a blue ring.

Red and amber keep to what they say elsewhere: on air, and ready.

Point at a block in the list and that layer gets a dashed line on Preview, so you can see which one it is before
you pick it. Pick a layer on Preview and its block comes into sight in the list; if you are down in the settings,
you stay there, and the heading changes to the layer you picked. In Shows, the layers of a slide work the same way,
and with several picked at once the heading counts them.

### Changing the order of the layers

The Layers list's order is how the layers stack on screen: the top card is drawn at the back,
the bottom card in front. Two lines over the list say so, and name any layer that stands past that end
all the same, because of its own **Stacking layer**. To move a card:

- **drag it** by the grip at its left edge (or by its name): a blue line shows where it will
  land, the list scrolls when you reach its top or bottom, and Escape cancels;
- click its **up / down arrows**, or **Shift+click** them to send it to the top or bottom;
- or click the grip and use the keyboard: **↑ ↓** one place, **Home / End** to the top or bottom.

The moved card flashes where it landed. Each move is one Undo step, and like every edit it stays
in Preview until you Take. If a layer has its own *Stacking layer* number (Layout), a move sets
it between its new neighbours' numbers when theirs would otherwise hide the move, so what you
see in the list is what you get on screen.

### Shrink to fit

Long verses and quotes no longer spill out of the graphic. With **Shrink text to fit inside
the graphic** on (in the layer's *Fit long text* group), text that would run past the box's
edges gets smaller until it all fits inside the box's padding, down to the smallest size you
allow (55% of the set size by default); only past that is it cut off. It is on for every new
text layer and for every pack look you load; layers saved by an older version keep their
behaviour until you turn it on. Max lines is ignored while it's on.

### Moving the text inside a graphic

The words no longer have to sit where the padding puts them. In a layer's **Style** tab
(the *Background shape* group, under **Space around the words**), **Move text ↔** and **Move text ↕** slide the text inside the graphic, left/right and up/down,
without touching the padding or the graphic itself; **↺ Center text** puts it back. With the
layer selected on Preview, **Alt** (**⌥ Option**) + the arrow keys do the same, 1 pixel at a time
(10 with Shift). The right-click menu's *Text → Center the text* resets it too.

On a lower third that wears a frame's look (a linked Scripture while its Christmas frame is up),
these move the words of the look it is wearing, like every other edit to it, and Program and
OBS show them moved after Take. (Before 1.24.1 the setting was saved but the words stayed where
they were on a linked layer; the text effects, the verse numbers' style and the scripture options
were also lost when a look passed from one layer to another. Undo on a linked layer now stays on
that layer instead of jumping to its frame.)

### Text effects and lettering

Every text style (a lower third's name and title, the verse and its reference, a quote, a
lyric, a clock) now has, besides font, size, colour and spacing:

- **Letter case**: as typed, UPPERCASE, lowercase, Title Case or Small caps.
- **Word space**, **Text opacity**, **Max lines** and **Space above** (0 keeps the design's own gap).
- **Outline, shadow & glow**: an **Outline** round the letters (its width and colour), a
  **Text shadow** (colour, blur, strength and how far it falls ↔ / ↕) and a **Text glow**
  (colour, size, strength). Each one's settings show only while it's on; **↺ Clear effects** takes them all
  off. The outline is drawn so it looks the same in every OBS version.

A look saved before these existed renders exactly as it did.

### Scripture options and red letter

A scripture layer's **Content** tab has a **Scripture options** group:

- **Reference goes** above the verse (as before), below it, at the end of the verse
  ("… might be saved. — JOHN 3:16-17"), or hidden.
- **Quotation marks round the verse.**
- **Translation tag**: how it shows (KJV, (KJV), · KJV, — KJV), after the reference or under
  it, its size, opacity and colour.
- **Verse numbers**: as ProPresenter sends them, **Styled**, or **Hidden**. Styled numbers go
  **raised**, **in line**, **lowered** or **in the left margin** (each verse then starts on its own
  line with its number hanging in the margin), and can add the first verse's number when the
  slide has none. Their look is a full text style of its own, **Verse number style**: font (or
  the verse's own), size as a share of the verse, weight, colour, how far raised, the space
  after, italic, and outline / shadow / glow. Turn ProPresenter's verse numbers on for its
  Bible slides so there are numbers to style.
- **Each verse on its own line.**
- **Words of Jesus in red**, with its own colour. Which words are Jesus speaking comes from a
  verse index of the World English Bible (public domain) built into the app. A verse that is
  all His words always works; for part of a verse it follows the slide's quotation marks (or,
  in the KJV, the "said unto them," before His words), and when the words don't line up
  they stay white rather than guess. A slide with several verses needs ProPresenter's verse
  numbers, unless every verse on it is Jesus speaking. In **Manual** text, put `{braces}`
  round any words to make them red by hand.

None of it is set on a layer until you change it, so existing looks are unchanged. **Copy
look** / **Paste look** (text styling) carries these options and the verse number style from
one scripture or reference layer to another.

### On air now: the row under Preview

The **On air now** row under Preview has a tile for **every layer** in Program.
Clicking a tile switches that layer on or off **in Preview**, like every other edit: Program
keeps showing what is on air until you press **Take**. The tile then says so under its name
("on in Preview: Take to send", "off in Preview: Take to send"), and the Take button lights up.
Clicking it again before the Take puts Preview back, and nothing is left pending. A Take
only re-plays the entrance of the layers it changes, so turning the logo on doesn't send the
verse already on screen through its entrance again (see *What a Take re-plays* below).
**Clear scripture list**, at the right of the row's heading, acts at once. Under the tiles is one line for
each video: play, stop, where it is and what it does at the end. Each tile shows the same states as the cards, with the reason under it:

- **On air**: painted right now ("wears ..." when it's wearing an attached look); click to
  switch it off in Preview, then Take.
- **Ready**: armed but off air, because a ProPresenter clear (F1 / F2) is holding it down
  (the next slide returns it; click to put it up over the clear in Preview, then Take), it is
  waiting for its slide,
  or it has nothing to show yet.
- **Off**: switched off; click to switch it on in Preview, then Take.
- **Not taken**: added in Preview but not taken yet; press Take.

### What a Take re-plays

A Take plays the entrance again only on the layers it changes: one you edited, one you
switched on or added, and any lower third attached to a layer that changed (its look comes
from there). Everything else that is already on air stays exactly as it is, so switching the
logo on, or fixing a typo in a name, leaves the verse alone. A new theme changes how every
layer looks, so that Take re-plays them all. Pressing Play or Pause on a motion layer isn't a
reason to fade it in again: the clip just plays or pauses. A Take with nothing changed
re-plays nothing. OBS and the Program monitor work this out the same way.

### Christmas graphics pack

Ready-made, church-appropriate Christmas graphics in two palettes that share one
layout: **Evergreen & Gold** (deep pine, warm gold, cream type) for Sunday
services, and **Candlelight** (midnight navy and gold) for Christmas Eve. Type
is Georgia, which ships with Windows and macOS, so nothing has to download.

**Lower thirds (inside the app).** The looks come with the app. Open
**Frames**, the tab in the strip under Preview, choose the pack in its list and click a look to load it into Preview
(the **Framed** ones are made for the edge frame below), then hit **Take**.
Loading replaces the current Preview, so save your current look first
first if you want to keep it. Every look, frame, plate, slate and snow layer is also
downloadable as a picture or video: **Pictures and videos…** opens the pack
in the Media bin (see *Media bin* above). **Add all to my looks** puts all thirty-six (eighteen
in each tone, below) in a "Christmas" folder, so they're also one-tap tiles under Looks in Shows; after an
update, run it again and it refreshes them in place (your own looks in that
folder are kept). On a copy of `lt.html` used without the app, choose
**Graphics → Import** and pick a file in `looks/christmas/` instead. The look
contains:

| Layer | Notes |
|-------|-------|
| Scripture | Follows the live ProPresenter slide, like the stock scripture. Its example is Luke 2:10-11. |
| Song lyric | **Off by default.** For carols: a Text layer that follows the live ProPresenter slide (the lyric slide's words), two centred lines along the foot of the screen. Switch it on for the songs and off for the sermon. On a framed look it rises out of the bottom border in the plate's colours, like the scripture plate. |
| Scripture reference list | Heading reads "Tonight's Readings". Rename it in the inspector. |
| Name / title | Edit the name and role before the service. |
| Message title | Top-left plate for the sermon title. |
| Service countdown | **Off by default.** Set the start time (24h) in the inspector, then switch it on from the Layers row. It stays up through ProPresenter clears and hides itself at zero. |
| Christmas greeting | **Off by default.** Corner "Merry Christmas from Victory World Outreach" plate. Turn it on from the Logo / Slogan row. |
| Give / connect QR | **Off by default.** Put your giving link in the inspector first. |

**With or without a panel.** Every palette also comes as a **Text only** look
(`<palette>-text.json` and `<palette>-framed-text.json`, "… (Text only)"): the same layers in
the same places with no panel, border or rule, just the words over a soft shadow in the
palette's colour, so the camera shows round them. The framed text-only look keeps the verse
in the plate's lane, above the border's bottom band.

**Full-screen scenes (add to OBS directly).** The app serves these too. In
**Frames** (under Preview) **→ ⋯ → OBS scenes**, pick the scene and its settings, then **Copy**
the address it builds into an OBS Browser Source. For the frame, **Load the
matching look** loads the lower thirds made for that style. The scenes:

| File | Use it for | Add it in OBS as |
|------|------------|------------------|
| `preservice.html` | **Christmas Eve** pre-service loop: Welcome to Christmas Eve at Victory World Outreach; the Candlelight Service begins at 5:00 PM (with the minutes left until then); please find a seat and silence your phones; connect & give (only when you fill in a web or give line) | Its own scene, or over the camera (see-through) |
| `welcome.html` | Pre-service walk-in screen with a countdown to the start time (5:00 PM unless you change it), gentle snow and the church medallion | Its own scene |
| `countdown.html` | **Christmas Eve** 5- or 3-minute countdown: "Christmas Eve · Candlelight Service · 5:00 PM", the medallion and "Service begins in 4:59". It starts counting when it is shown; at 0:00 it says "Our service is beginning" (or holds 0:00) | Its own scene, or over the camera (see-through) |
| `candlelight.html` | **Christmas Eve** candle lighting: a lit candle whose flame breathes, "Silent Night · Holy night · All is calm, all is bright" and "Please light your candle from your neighbor’s" | Its own scene, or over the camera (see-through) |
| `postservice.html` | **Christmas Eve** post-service loop: Merry Christmas from Victory World Outreach; thank you for coming; see you at New Year’s Eve Watch Night (we count down to midnight together); connect & give | Its own scene, or over the camera (see-through) |
| `closing.html` | "Merry Christmas — thank you for worshiping with us" end slate with the church medallion | Its own scene |
| `snowfall.html` | Transparent snowfall over the camera | A source above the camera, **below** the lower-thirds source |
| `frame.html` | Full-edge Christmas border (twelve styles, below). One border for the whole service: lyrics show over it, and the scripture plate locks into it | Above the camera, below lyrics and lower thirds |

**Christmas Eve (Dec 24, 5:00 PM).** Four scenes are made for the Christmas Eve service:
the pre-service loop, the 5- or 3-minute countdown, the candle lighting and the
post-service loop. In **Frames** (under Preview) **→ ⋯ → OBS scenes** each has the same choices:

- **Tone**: Classic or Refined (a lighter title, finer gold, gentler snow).
- **Colours**: Evergreen & Gold or Candlelight (navy and gold).
- **Background**: **Full screen** (the slate's own ground, for a scene on its own) or
  **See-through** (just a panel behind the words, the camera round it). See-through adds
  **Place**: centred, or smaller and **low on the screen** so the camera keeps the middle.
- **Edge frame**: none, or any of the twelve frame styles below, drawn round the slate in
  the same tone.
- The words: title, times, the web and give lines, the Watch Night date, all editable.

*The countdown starts when it is shown.* In OBS, tick **Refresh browser when scene becomes
active** on its Browser Source, so switching to the scene starts it from 5:00 (or 3:00).
At 0:00 it shows its **At 0:00** words, "Our service is beginning"; leave them blank to hold
0:00 on screen instead. (`welcome.html` is the other kind: it counts to a time of day.)

*The loops* change slide every 10 seconds (8, 10, 15 or 20), or **Show** holds one slide.
The pre-service loop's start-time slide counts the minutes to 5:00 PM and drops the count
once the time has passed; the connect & give slide only appears when you fill in a web or
give line. The Media bin has each of them ready-made too (the countdowns as 5- and 3-minute
MP4s, the loops as 30-second MP4 loops and a picture of each slide, the candle lighting
full screen and see-through), for ProPresenter or a video source.

**The edge frame comes in twelve styles.** Add `&style=` to the frame URL:

| `style=` | Look | Matching scripture look |
|----------|------|-------------------------|
| `santa` (default) | Red velvet, white fur cuff, leather belt with gold buckle, gold bells and holly in the corners | `frame-santa.json` |
| `tinsel` | Burgundy velvet in gold tinsel, star crest, gold and red baubles in the corners, glints | `frame-tinsel.json` |
| `candycane` | Candy-cane stripes, ribbon banner with a holly roundel, candy canes and peppermints in the corners | `frame-candycane.json` |
| `lights` | Evergreen garland with glowing bulbs, a lit star, pinecones and baubles in the corners | `frame-lights.json` |
| `ornaments` | The quiet one: crimson velvet woven with a gold damask, a double gold rule, "Merry Christmas" in one line on the crest, pine and holly with a single glass bauble in the corners | `frame-ornaments.json` |
| `ornaments-emerald` | The ornaments frame in pine-green velvet with red satin and gold | `frame-ornaments-emerald.json` |
| `ornaments-midnight` | Navy velvet, a silver rule and bezel, ice-blue glass | `frame-ornaments-midnight.json` |
| `ornaments-royal` | Advent purple velvet, gold satin, plum glass | `frame-ornaments-royal.json` |
| `ornaments-onyx` | Black velvet and gold, with gold glass | `frame-ornaments-onyx.json` |
| `ornaments-snow` | Ivory velvet and gold with crimson satin and glass, a light plate with dark verse text and a crimson greeting | `frame-ornaments-snow.json` |
| `evergreen` | The plain pine-and-gold frame | `evergreen-gold-framed.json` |
| `candlelight` | The plain navy-and-gold frame | `candlelight-framed.json` |

**Two tones: Classic and Refined.** Everything in the pack comes in two tones. *Classic*
(the default) is everything described here. *Refined* is the quieter one, for when the
decorated frames feel like too much: add `&tone=refined` to any scene's address, or pick
**Tone → Refined** in **Frames** (under Preview) **→ ⋯ → OBS scenes**, and load the Refined look to match
(the panel's **Load the matching look** follows the tone). In Refined:

- **The frame** is a slim band of the style's colour round the screen with one trim along
  its inner edge and a fine hairline inside that. No crest, plaque or bows: "Merry
  Christmas" sits in italics on a small tab at the top centre (`&greeting=` and
  `&greeting=none` still work). Each style keeps its own idea as the trim: Santa's is
  white fur, Candy cane's a red-and-white stripe, Tinsel's shimmering gold with slow
  glints, and the rest fine gold. Two corners (the top two, or the ones away from a
  medallion up there) get a spray of pine and holly, about two thirds of Classic's, with
  the style's one piece: gold bells for Santa, a candy cane, a gold bauble and star for
  Tinsel, a pinecone for Lights, two glass baubles for the Ornaments colourways. Lights
  also has a string of bulbs along the top and down each side to the middle. Evergreen
  and Candlelight are just the band, the rule and the tab. The colours are a shade deeper
  and calmer than Classic (crimson becomes wine, emerald pine, gold a warm soft gold).
- **The medallion** is smaller, in a slim gold ring. There's no badge (`badge=` is a
  Classic setting) and no crest: `logo=crest` puts it bottom left.
- **The scripture plate** is a pane of the frame's colour rising off the bottom band,
  trimmed like the frame (fur, stripe, tinsel or gold), with a little holly at its top
  corners: white verse, a small gold reference. It's cut from `frame.html?tone=refined` the
  same way, as `looks/christmas/plates/<style>-refined.svg`.
- **The looks** are `<name>-refined.json`, "… (Refined)": the same boxes as their Classic
  twin, so switching tone moves nothing, with panels a shade deeper in the frame's colour,
  a slim gold rule down the leading edge instead of the gold outline, lighter type and
  small letter-spaced labels.
- **The welcome and closing slates** keep the double gold frame, finer, on a slightly
  softer ground, with a lighter title, gentler snow and the medallion a size down in its
  gold bezel. **Snowfall** at `tone=refined` keeps your amount, speed and size choices but
  makes three quarters as many flakes, a little smaller, softer and slower.

For example, `frame.html?style=tinsel`. (Older URLs with `mode=lyrics` or
`mode=scripture` still work and show exactly the same border.) Always pair a
frame with its own scripture look: each look's scripture plate is cut from that
frame's own drawing, so it fits it like a puzzle piece.

The decorated styles carry **"Merry Christmas"** on the top crest, either side of
the style's own emblem (buckle, star or holly roundel; on the ornaments styles, one
centred line), plus full corner arrangements (pine, holly, berries and the style's
own pieces), holly on the scripture plate and a light dusting of snowflakes. The
church's name goes on the medallion's seal in the corner. With the medallion on the
crest instead (`&logo=crest`) the crest reads **"Merry Christmas from (medallion)
Victory World Outreach"**. Change the words with `&greeting=` (for example
`&greeting=Merry Christmas from VWO`), or use `&greeting=none` for just the emblem.
The crest grows or shrinks to fit them.

**The church medallion.** The Victory World Outreach medallion (the raised-hands
mark struck into a black-and-white 3-D coin, with a polished chrome rim) turns
slowly in a gold bezel on the frame. On every style it sits in the bottom-left
corner by default, set into a badge (below). Choose its spot with `&logo=`:

| `logo=` | Where the medallion sits |
|---------|--------------------------|
| `bottomleft` (default), `bottomright` | Set into that bottom corner in its badge, beside the scripture plate (still visible with a verse up) |
| `topleft`, `topright` | The same badge in that top corner, like a TV station logo |
| `crest` | The centre of the top crest, between the words; the style's own emblem steps aside |
| `plate` | On the scripture plate's top-left corner, rising with each verse. Cut the plates with the coin first: `node tools/render-christmas-plates.js --logo=plate`, then `node tools/build-christmas-looks.js`, and re-import the look |
| `none` | No medallion |

In a corner, the medallion gets a setting of its own in place of that corner's
arrangement. Pick it with `&badge=`. It works on all twelve styles, in any corner, and
is made in the style's own materials:

| `badge=` | The medallion's corner setting |
|----------|--------------------------------|
| `seal` (default) | A ring of the frame's cloth between two gilt rims, lettered **VICTORY WORLD OUTREACH** over the top, three small stars under it and a sprig of holly at its side |
| `wreath` | A small evergreen wreath with holly at either side and a satin bow |
| `poinsettia` | A poinsettia in the frame's colour, edged and veined in its metal, with gilded inner bracts and dark leaves; the coin is its heart |

The seal is red velvet on santa, burgundy on tinsel, white enamel with red
lettering on candy cane, pine green on lights, and each ornaments colourway's own
velvet (silver on Midnight, ivory on Snow). The two plain frames draw all three in
the frame's fine gold line: a seal of the frame's colour between gold rules, a
gold laurel in place of the wreath, and a poinsettia in gold outline. On lights,
the bezel keeps its twinkling bulbs, and the border's bulbs, glints and sparkles
step around any badge.

Any style, badge and corner can be mixed: one URL each, and the frame's scripture
look still matches (the badge never touches the plate). For example,
`frame.html?style=ornaments-snow&badge=wreath`,
`frame.html?style=candycane&badge=poinsettia&logo=bottomright`, or
`frame.html?style=lights&logo=crest` for the old layout with the medallion on the crest.

On the crest, each style dresses the bezel its own way: santa's is a plain gold ring,
tinsel's glints, candy cane's sits on a white disc with holly, lights' has little bulbs
set into it that twinkle, and ornaments' rides on a satin bow in the frame's own ribbon.

`&coin=white` gives a white coin with a black figure, and `&turn=` sets the
seconds per turn (default `30`, slow and subtle, the same on both slates; `turn=0`
holds it still, facing the camera). Behind the coin the well is see-through, a light
smoked tint over your picture, so nothing solid shows as the coin turns edge-on. The
coin is drawn live in 3-D by `medallion.js`, so **keep `medallion.js` in the same
folder** as the HTML pages. It uses the GPU (OBS: Settings → Advanced → "Enable
Browser Source Hardware Acceleration", on by default); without it, a flat coin
turns in its place instead.

Use the same source order in every scene, top to bottom:

1. ProPresenter lyrics
2. Lower Thirds: `http://localhost:7777/output`
3. Christmas frame (`frame.html`)
4. Camera

*Lyrics:* there is no lyrics box: the border stays clean and the words show
over the picture. In ProPresenter, a centred lyric text box of about **x 260,
y 800, w 1400, h 200** keeps them inside the frame, clear of the bottom trim.
Give the text a soft drop shadow so it reads over the camera.

*Scripture:* import the look that matches your frame style (table above).
When a verse goes live, the scripture plate rises out of the bottom border and
locks into it: the border's own trim (fur, tinsel, candy-cane cuff, garland,
gold rail) runs up its sides, across its top and curves back into the bottom
of the frame, so it looks like one piece. When the verse clears, it slides
back down and the border is whole again. The plate is a low strip along the
bottom (224px of the 1080) so your camera shot still works with a verse up, and
the verse sits at its foot, just above the border. It holds up to **three lines**
of verse (about 240 characters, e.g. Isaiah 9:6); anything longer is cut off with
"…", so put longer passages on two slides in ProPresenter. The framed looks keep the other layers
(name, message title, countdown, greeting, QR) clear of the plate's area. Move
the scripture plate in the inspector and it will no longer line up with the
frame.

*Changing the frame:* the scripture plates are cut from `frame.html` itself.
After editing it, run `node tools/render-christmas-plates.js` (needs
Playwright; it cuts both tones) and then `node tools/build-christmas-looks.js`,
and re-import the look. `npm test` fails if the plates are out of date.

Add each one as a **Browser Source**, 1920×1080, with **Local file**
unticked, at the address the console builds, e.g.

```
http://localhost:7777/overlays/christmas/welcome.html?theme=candlelight&title=Christmas%20Eve&time=17:00
http://localhost:7777/overlays/christmas/countdown.html?tone=classic&min=5&theme=candlelight&bg=full&frame=none&coin=black&snow=on
http://localhost:7777/overlays/christmas/preservice.html?tone=refined&theme=evergreen&web=ourchurch.org&secs=10&show=all&bg=clear&place=lower&frame=none
http://localhost:7777/overlays/christmas/candlelight.html?theme=candlelight&bg=full&frame=candlelight
http://localhost:7777/overlays/christmas/closing.html?theme=evergreen&web=ourchurch.org&next=Join%20us%20Sunday%20at%2010%20AM
http://localhost:7777/overlays/christmas/frame.html?style=lights&logo=topright&badge=wreath&coin=black
http://localhost:7777/overlays/christmas/frame.html?tone=refined&style=ornaments-emerald&logo=bottomleft&coin=black
http://localhost:7777/overlays/christmas/snowfall.html?amount=30
```

The app has to be running for them, as it does for the lower thirds, and app
updates bring any changes to them. The console offers the common settings; any
other setting below can be added to the address by hand. Without the app, tick
**Local file** and browse to the page in `overlays/christmas/` (keep
`medallion.js` next to it), and either edit the `SETTINGS` block at the top of
the file or add the same settings to its `file:///` URL.

`theme` is `evergreen` or `candlelight` on the welcome, closing and Christmas Eve pages (the frame uses `style=`);
`snow=off` turns the snow off on the two full-screen pages. `time` is a 24-hour start time for today. Leave it
empty to hide the countdown. Both pages say "Victory World Outreach" (`church=` on the welcome page,
`thanks=` on the closing slate) and turn the church medallion in a gold bezel at the centre of the gold rule
(`logo=off` puts the small star back; `coin=white` for the white coin).

### Everyday graphics pack

Ten designs for any Sunday, nothing seasonal, each in three colors: thirty frames. Every
frame has a scripture plate, a song plate, a name plate, a picture or video plate that match it,
the [church's name and medallion](#the-churchs-name-and-the-medallion-on-any-frame), and frames for a
[small camera](#a-small-camera-in-a-frame-with-the-slide-as-the-background).

| | Designs |
|---|---|
| **Simple** | Fine Line (gold, silver, copper), Brackets (cobalt, emerald, coral), Edge Light (ember, ocean, orchid) |
| **Medium** | Silk (navy, burgundy, pearl), Cut Paper (ocean, canyon, dusk), Brushed Metal (graphite, champagne, blue steel) |
| **Advanced** | Stained Glass (sapphire, dawn, garden), Olive Branch (olive, eucalyptus, gilded), Marble & Gold (black, white, emerald), Timber & Brass (walnut, oak, ebony) |

**The whole look at once.** **Frames** (under Preview) **→ Everyday**, open a design and click a color:
the frame and all its plates load into Preview.

**Only the frame, or only a plate.** **Media bin → Everyday**. Each frame is there moving (a
20 second loop at 1920×1080) and as a still (3840×2160), both see-through in the middle. A frame
put up by itself brings its plates along for the templates that take the plate of the frame that is
up (below). For a lower third of your own, press **+ Attach a lower third** on the frame's card.

**As templates for your slides.** **New template → The plates of a ready-made frame…**, then **Everyday**,
a color and a design: its scripture, song, picture and name plates become templates to link slides
to.

**Templates that follow the frame.** Right-click a template and tick **Take the plate of the frame
that is up**. From then on its border, place and letters change with the frame: put up Marble and
the verse sits in marble, change to Silk and it sits in silk. With a frame that has no plate for it
(the Christmas and New Year's Eve packs' frames, or one of your own), it stays as you made it.

**They download the first time you use them.** The pictures and films (about 220 MB for all
thirty) are not part of the update. Each file comes from this app's own releases page the first
time it is asked for, on each computer, and stays there. So open the ones you mean to use once
while the computer is online, before the service. **Media bin → Everyday → Download these… → Have them ready on this computer**
gets everything on that page.

### New Year's 2027 graphics pack

Six new frames for the last night of the year, fifteen with their colors, and nine effects. Every
frame has a scripture plate, a song plate, a name plate and a picture or video plate that match it.

| | Designs |
|---|---|
| **Elegant** | Midnight Clock (navy, onyx, emerald): the picture is the face of a clock, and a light goes round it once a minute. Sky Lanterns (amber, pearl): paper lanterns rise past the picture. |
| **Meaningful** | Made New (black, lapis, ivory): broken stone put together again with gold, for "Behold, I make all things new". Morning Star (sunrise, blue): a leaded window from night to morning. |
| **Festive** | Marquee (ruby, midnight, black): a theatre sign with running lamps. Mountain Fireworks (color, gold): fireworks over the mountains. |

| Effect | What it does |
|---|---|
| Last ten seconds, see-through / full screen | Counts 10 to 1, then the celebration. 20 seconds, plays once. It has to start at exactly 11:59:50 PM: the [calendar](#the-calendar-things-that-are-done-by-themselves) can do that by itself (**To the second**). |
| Sparkler writes 2027 | See-through, 13 seconds, plays once. |
| Fireworks finale, Gold dust, Falling foil | See-through layers over the camera. They go round without a seam. |
| Lantern sky over a lake, Fireworks over the mountains | Full-screen backgrounds. They go round without a seam. |
| Gold wave | Gold silk sweeps across, 1.8 seconds, plays once. As an OBS **Stinger** transition: transition point 850 ms. |

They work like the everyday pack above: **Frames** (under Preview) **→ New Year's 2027** for a whole look,
**Media bin → New Year's 2027** for one frame, plate or effect, and **New template → The plates of a
ready-made frame: New Year's 2027** for templates. The files download the first time you use them, so
open the ones you need once while the computer is online, before the service, or press **Add all to
my bin**.

Two more sets lie beside it, made the same way: **New Year's 2027, Set 2** (twenty designs: elegant,
meaningful, modern and festive) and **New Year's 2027, Set 3** (thirty designs: ten simple, ten moderate
and ten advanced, from a gold thread to a ball drop, a lighthouse and hot air balloons). Every design has
a frame, a scripture, song, picture and lower third plate, three frames for a small camera and a plate
for the church's name, each still and moving.

A film of a ready-made pack that plays once (a countdown, the sparkler) stops on its last picture; before 1.95.0 it
started over. **At the end**, under **Playback** in its layer, changes that. A layer you put up before the update keeps
what it had.

### 2027 Stream pack

Ten frames for the livestream all through 2027. The church's name and the medallion are part of every one.

| | Designs |
|---|---|
| **Modern** | Clean Line, Black & Gold Bar, Burgundy Angles, Halftone |
| **Elegant** | Gold Waves, Black Marble |
| **Meaningful** | Mountain Sunrise, World Outreach, Four Seasons, Olive Branch |

Each has a frame, a scripture, song, picture and lower third plate, three frames for a small camera and a plate for the
church's name, still and moving. It works like the packs above: **Frames** (under Preview) **→ 2027 Stream** for a whole look,
**Media bin → 2027 Stream** for one frame or plate. The files download the first time you use them, so open the ones you need
once while the computer is online, before the service, or press **Download these…**, then **Have them ready on this computer**.

### 2027 Stream, Slim pack

Ten frames that stay at the edge of the picture, so the camera has all the room. The church's name and the medallion are part
of every one.

| | Designs |
|---|---|
| **Bold** | Broken Chains, Lightning, Tongues of Fire |
| **Elegant** | Liquid Chrome, Grand Piano, Anchor of the Soul, Under His Wings |
| **Colorful** | Prism, City Paint, Cubes |

Each has a frame, a scripture, song, picture and lower third plate, three frames for a small camera and a plate for the
church's name, still and moving. It works like 2027 Stream above: **Frames** (under Preview) **→ 2027 Stream, Slim** for a whole
look, **Media bin → 2027 Stream, Slim** for one frame or plate.

### 2027 Stream, Quiet pack

Twenty thin, calm frames, each with one small sign of the church and slow, soft light. The church's name and the medallion
are part of every one.

| | Designs |
|---|---|
| **Simple** | Quiet Cross, Chapel Window, Peace, Morning Star, Sanctuary, Let There Be Light, "Holy, Holy, Holy", The Heavens Declare, Breath of Life |
| **Warm** | Candlelight, The Word, Harvest, Lifted Hands, In Remembrance, Fervent, House of the Lord |
| **Fresh** | Living Water, The True Vine, Fishers of Men, The Good Shepherd |

Each has a frame, a scripture, song, picture and lower third plate, three frames for a small camera and a plate for the
church's name, still and moving. It works like 2027 Stream above: **Frames** (under Preview) **→ 2027 Stream, Quiet** for a
whole look, **Media bin → 2027 Stream, Quiet** for one frame or plate.

### 2027 Stream, Mix pack

Thirty frames of every kind, a notch richer than the quiet ones. Each is made of something: guitar strings, rope, wood,
woven cloth, gold tiles, paper, leaves, water, light. The church's name and the medallion are part of every one.

| | Designs |
|---|---|
| **Modern** | Six Strings, Garment of Light, Golden Hour, Gathered Together, Every Mountain, Stage Lights, Run the Race, Kaleidoscope, New Song, Clear as Crystal, Into All the World |
| **Crafted** | Gold Mosaic, Threefold Cord, The Carpenter, Coat of Many Colours, Crown of Life, Southwest, Paper Hills, Lantern Light, One Body, Armour of God, The Potter's Hand |
| **Creation** | Aspen Gold, Hosanna, Almond Blossom, Showers of Blessing, Wonders in the Deep, New Creature, Rivers in the Desert, Sweet Incense |

Each has a frame, a scripture, song, picture and lower third plate, three frames for a small camera and a plate for the
church's name, still and moving. It works like 2027 Stream above: **Frames** (under Preview) **→ 2027 Stream, Mix** for a
whole look, **Media bin → 2027 Stream, Mix** for one frame or plate.

### 2027 Stream, Stone pack

Ten frames cut from stone, none of them a plain rectangle, with light that moves slowly through each. They stay at the edge of
the picture, and the church's name and the medallion stand inside the stone along the bottom.

| | Designs |
|---|---|
| **Marble** | Marble Arch, White Marble Wave, Honeycomb Marble, Marble Pillars, Ripple Marble |
| **Gemstone** | Emerald Cut, Lapis Night, Amethyst Geode |
| **Rock** | Mended Stone, Living Rock |

Each has a frame, a scripture, song, picture and lower third plate, three frames for a small camera and a plate for the
church's name, still and moving. It works like 2027 Stream above: **Frames** (under Preview) **→ 2027 Stream, Stone** for a
whole look, **Media bin → 2027 Stream, Stone** for one frame or plate.

### New Year Revival pack

Ten frames for the New Year Revival of January 3-6, made after its flyer. The title, the dates, the church's name and the
medallion are part of every one: Flyer Tiles, Gold Ribbon, Rings, Revival Fire, Painted Gold, Stitched, A New Day, Colored
Glass, Cut Paper and Four Nights.

Each has a frame, a scripture, song, picture and lower third plate, three frames for a small camera and a plate for the
church's name, still and moving. It works like 2027 Stream above: **Frames** (under Preview) **→ New Year Revival** for a
whole look, **Media bin → New Year Revival** for one frame or plate. From January 16 to December 19 it lies under **Other
seasons**.

### Victory World Outreach graphics pack

Twelve designs, thirty frames with their colors, made for this church: the name **VICTORY WORLD OUTREACH** and the
medallion are part of every one. The medallion is made of the metal of its frame and turns slowly from side to side, with
the figure always facing the camera.

| | Designs |
|---|---|
| **TV broadcast** | Newsroom (blue, crimson, onyx & gold), Arena (navy & silver, black & gold, red & steel), Headline (daylight, evening) |
| **Modern stream** | Frosted Glass (ice, violet, coral), Neon Pulse (electric, sunset, aurora), Light Flow (ocean, sunrise) |
| **Cinematic worship** | Premiere (gold, anamorphic blue, rose), Glory (dawn, heaven blue), Rose Window (royal, daybreak) |
| **Colorado and nature** | Front Range (alpenglow, blue hour, evergreen), Aspen Grove (autumn gold, summer green), High Country Night (Milky Way, northern lights) |

It works like the everyday pack above: **Frames** (under Preview) **→ Victory World Outreach** for a whole look, **Media bin →
Victory World Outreach** for one frame, plate or medallion, and **New template → The plates of a ready-made frame…** for templates (choose the frame by its picture). The files download the first time you use them, so open the ones you need once while the
computer is online, before the service, or press **Download these…**, then **Have them ready on this computer**.

#### The church's name and the medallion, on any frame

- **On and off.** The card of a frame has **Church name** and **Medallion**: a click takes one away, another brings it back.
  Without the medallion, a frame made for it shows a plain cross in that place.
- **The everyday and New Year's 2027 frames have them too**, on a small plate in a corner that matches the frame. A look you saved
  before the update stays as it is: press the two buttons on the frame's card to add them.
- **Other words.** The name is an ordinary text layer, called **Church name**: change its words, letters, size or place like any other.
- **On a picture of your own.** Press the two buttons on its card, or take a plate from **Media bin → … → Name plates** or a medallion from
  **Victory World Outreach → Medallion**.
- They belong to their frame: they move and change size with it, come up and go down with it, take its new metal when you change the frame, and leave
  when you delete it. Move the name or the medallion itself and only that moves.
- They aren't lower thirds: a verse, a song or a picture never takes the place of the name.

### A small camera in a frame, with the slide as the background

**Small camera…** on a frame's card (or **+ Add a layer → Small camera…**) makes a layout with the camera small in a frame of its own and the
slide filling the rest:

| Layout | What it is |
|---|---|
| **Camera in a corner** | The slide fills the screen, the camera sits in the corner you pick. |
| **Camera beside the slide** | Each in a frame of its own, left and right. |
| **Big camera, small slide** | The camera fills the screen. The slide's frame is only there while a slide is up. |
| **Two cameras** | Side by side; scripture, songs and pictures come up under them. |

Pick the shape of the camera (**16:9**, **4:3** or **Extra wide**), its size and side, and one of the 75 frames: every design of the three packs
has a camera frame in each shape. **Put it on Preview** puts the whole layout there. **Add only the camera** lays the camera in its
frame over what is on Preview already. Nothing goes on air until you press **TAKE TO AIR**.

**When the camera is in OBS.** The place inside the frame is see-through, also through the backdrop and the slide behind it. The camera's card
gives the numbers, for example *In OBS: Position 1426, 697 and Size 445 by 334*. In OBS, put the camera **under** this app's source, right-click it, **Transform → Edit Transform**, and type them
in (for a canvas of 1920×1080). Set **Bounding Box Type** to **Scale to outer bounds** and give the box that size, so that a camera of another shape fills it without being squeezed; what sticks out lies behind the slide. Move or resize the frame on
Preview and the numbers change with it.

**When the camera is plugged into this computer.** On the camera's card, under **In it**, choose the camera instead of **My camera in OBS or on the ATEM**. The app draws it in the
frame itself, on every screen, and the card has **Zoom**, **Mirror** and its place in the frame. A picture or a video can be in the frame too.

- **F2** takes the slide down and leaves the camera's frame. **F1** takes everything down.
- To change the frame, choose another one on the card, or **Use** one from **Media bin → … → Camera frames** while the camera's layer is the chosen one. What is in it stays, in the same place.
- Save it as a look like anything else.

### New Year's Eve graphics pack

Everything for a watch-night service, in three colourways that share one layout:
**Midnight & Gold** (navy and warm gold), **Black & Champagne** (onyx and pale
champagne gold) and **Silver & Royal Blue**, each in two tones, **Classic** and the
quieter **Refined**. Type is Georgia; the countdown figures are Helvetica / Arial.

**Lower thirds (inside the app).** Open **Frames** (under Preview) **→ New Year's Eve** and click
a look to load it into Preview. There are 30: for each colourway, **plated** (a panel
behind every line), **Text only** (no panel, a soft dark feather behind the words),
**Framed** (made for the edge frame below), **Night sky background** and **Night sky,
text only** (the same lower thirds over a full-screen night sky), each Classic and
Refined. **Add all to my looks** puts them in a "New Year's Eve" folder.

| Layer | Notes |
|-------|-------|
| Scripture | Follows the live ProPresenter slide (needs a reference). |
| Quote | **Off.** A quote and its author in the verse's place (Tennyson's "Ring out the old…" to start). Turn it on and the Scripture off for the moment. |
| Song lyrics | Follows the live slide, centred low. It goes down by itself whenever the live slide has a scripture reference, so a verse and a lyric never share the screen. Use **Shows on** to bind it to your song group. |
| Name / title | "Pastor Name / Lead Pastor": edit before the service. |
| Message title | Top left. |
| Scripture reference list | "Tonight's Readings". |
| Midnight countdown | **Off.** A corner clock to midnight that reads **Happy New Year!** at zero and stays up through ProPresenter clears: keep the camera up and the clock in the corner. |
| Happy New Year greeting | **Off.** "Happy New Year! from Victory World Outreach", top right. |
| Give / connect QR | **Off.** "Year-End Giving": put your link in first. |

**OBS scenes.** In **Frames** (under Preview), **New Year's Eve → ⋯ → OBS scenes**, pick the scene and
its settings, then **Copy** the address into an OBS **Browser Source** (1920×1080,
**Local file** unticked). Every scene takes the colourway (`theme=`, or `style=` on the
frame) and `tone=refined`; the slates also take `bg=clear` (a see-through panel over the
camera, `place=lower` to drop it), `frame=<colourway>` (the edge frame round them),
`logo=off` (a star in place of the medallion), `coin=white` and `sparkle=off`.

| File | Use it for | Where |
|------|------------|-------|
| `frame.html` | The edge frame: "Happy New Year! ✦ 2027" on the crest (`greeting=`, `year=`), the medallion in a corner badge (`logo=`, `badge=seal / starburst / laurel`). **Load the matching look** gives the Framed lower thirds: the verse rises on the frame's own plate. `fill=backdrop` fills the middle with the night sky. | Above the camera, below lyrics and lower thirds |
| `backdrop.html` | A moving night sky: stars, drifting lights, distant fireworks (Classic). | Bottom of the scene |
| `midnight.html` | **The countdown to midnight** (below). | Its own scene |
| `countdown.html` | A 5- or 3-minute countdown (`min=5` / `min=3`) that ends on "Our service is beginning" (`end=`). It counts from when it is shown: tick **Refresh browser when scene becomes active**. | Its own scene |
| `preservice.html` | Before the service: Welcome to Victory World Outreach, Watch Night Service (with `time=22:00`, "Tonight at 10:00 PM" and a countdown to it), and four verses (KJV) about the new year (`verses=off` leaves them out). | Its own scene |
| `postservice.html` | After the service: Happy New Year 2027, thank you for worshiping with us, the next service (`next=`, `when=`), and your website / giving (`web=`, `give=`) when you fill them in. | Its own scene |
| `celebrate.html` | Fireworks and confetti over a see-through screen (`amount=0.5` – `2`, `burst=once`). Tick **Refresh browser when scene becomes active**. | Top of the scene, at midnight |

Source order in a scene, top to bottom: fireworks layer (only at midnight), ProPresenter
lyrics, Lower Thirds (`http://localhost:7777/output`), New Year frame, camera (or the
night sky).

**Watch night, step by step.**

1. Walk-in: the **Before the service** scene, with your start time (`time=22:00`).
2. Five (or three) minutes out: the **countdown** scene; the service starts when it says
   so.
3. The service: camera, frame and lower thirds. Turn on the **Midnight countdown** layer
   when you want the clock in the corner.
4. Around 11:50 PM: the **Countdown to midnight** scene. It counts to 00:00 on 1 January
   by **this computer's clock**, so check the time zone and that Windows / macOS has synced the
   time that afternoon. The last ten seconds are one big number each; at midnight it says
   **Happy New Year! 2027** and the fireworks start, and they stay up until you change
   scene. Leave it in its own scene all night (it is right whenever it is shown).
5. After: the **After the service** scene.

**Rehearse any day.** Add `rehearse=60` to the midnight address (the console has a box
for it) and the page opens 60 seconds before midnight and plays the end exactly as it
will run, fireworks and all. **Take it off for the night**: with it, the page is not
counting to the real midnight.

**Pictures and videos** for ProPresenter or a media source: **Pictures and
videos…** opens the pack in the Media bin: the frames and plates (see-through), the night
skies, the 5- and 3-minute countdowns, **the last minute to midnight with the
celebration** (90 seconds: start it at exactly 23:59:00), Happy New Year stills, the
before / after slide loops and the fireworks layer (see-through), every colourway. The
slates and countdown videos are the Classic tone.

```
http://localhost:7777/overlays/newyear/frame.html?tone=classic&style=royal&logo=bottomleft&badge=starburst&coin=black&fill=none
http://localhost:7777/overlays/newyear/midnight.html?theme=midnight&frame=midnight
http://localhost:7777/overlays/newyear/countdown.html?min=3&theme=champagne&bg=clear&place=lower
http://localhost:7777/overlays/newyear/preservice.html?theme=royal&time=22:00
http://localhost:7777/overlays/newyear/celebrate.html?theme=midnight&burst=once
```

*Changing the frame:* the plates are cut from `overlays/newyear/frame.html`. After editing
it, run `node tools/render-newyear-plates.js`, then `node tools/build-newyear-looks.js`;
`npm test` fails while a plate is out of date. `node tools/render-newyear-media.js`
re-renders the media (`--list` shows what and how long).

### Motion overlays

See-through weather and atmosphere for any time of year, to lay over the camera (or over
everything): **Frames** (under Preview) **→ Motion overlays**. Each one loops every 30 seconds without
a jump.

| Scene | Choices |
|---|---|
| `snow.html` | Snowfall, the soft dots of the Christmas snowfall: **Flurries / Light / Medium / Heavy / Blizzard** (wind-driven), finer or larger flakes |
| `flakes.html` | Real six-armed snowflakes (stellar, fern, plate crystals) tumbling as they fall: Light / Medium / Heavy |
| `particles.html` | Soft bokeh snow, sparkle dust, or large floating orbs of light |
| `rain.html` | Light drizzle / Steady / Heavy downpour, with gusts |
| `haze.html` | Low fog, soft haze, drifting clouds, rolling mist; thin, normal or thick |
| `fireflies.html` | A few / Some / Lots, warm gold or yellow-green (best over an evening picture) |
| `motes.html` | Dust motes (with or without beams of light), rising embers, gold glitter |
| `leaves.html` | Autumn leaves, cherry blossom, rose petals |

Every scene also takes a speed. In OBS: a Browser source, 1920 × 1080, above the camera.
**Pictures and videos…** opens the same effects in the Media bin as see-through
30-second videos (29 of them) for ProPresenter or a motion layer: **Use** puts one in
full screen on Preview.

```
http://localhost:7777/overlays/motion/snow.html?amount=heavy&size=1&speed=1
http://localhost:7777/overlays/motion/haze.html?style=fog&density=1&speed=1
```

`node tools/render-motion-media.js` re-renders the videos (`--list` shows what and how
long; `--only=rain --jobs=3`).

When a new version is published, the app downloads it by itself and shows **Update
ready → Restart now**. See [Updates: a restart, not a reinstall](#updates-a-restart-not-a-reinstall).

---

## For developers

```bash
npm install      # electron + electron-builder + electron-updater
npm test         # syntax-check lt.html + every jsdom suite  (keep green)
npm start        # run the app locally
npm run dist     # build a Windows installer locally -> release\
npm run dist:mac # build the Mac .dmg (on a Mac)    -> release/
```

Releasing is automatic: when `main` gets a new `version` in `package.json`,
GitHub Actions builds and publishes the Windows installer and the Mac `.dmg` as
release `v<version>`, and running apps pick it up. (Pushing a `v*` tag still works
too.) Each release also carries a **hot update**: `lt-hot.json` and
`lt-hot-<version>.bin` (`tools/hot-bundle.js`). These hold `lt.html`, the relay, the Media
bin store, the looks and the OBS scenes, which every copy of the app on the same **shell**
takes with a restart (`hotupdate.js`). The shell is `main.js`, `preload.js`, `sdi.js`,
`macupdate.js`, `wins.js`, `hotupdate.js`, the `dependencies` and the Electron version. Change any of
them and that release goes out as a full install (silent on Windows, swapped in place on a
Mac), so keep shell changes rare and batch them. Every pull request builds both first (Actions → **Build**); the Mac `.dmg` it
made is under that run's **Artifacts**, to try on a Mac before merging.

The build fetches a pinned ffmpeg first (`tools/fetch-ffmpeg.js`, run by
`npm run dist` / `dist:mac` itself, into the git-ignored `vendor/ffmpeg/`), checked
against its SHA-256, for **Download for ProPresenter**. It adds about 64 MB to each
installer.

- **`CLAUDE.md`** — architecture + file map (start here).
- **`CLAUDE_CODE_TASKS.md`** — finalize + release walkthrough.
- **`DEV.md`** — test harness conventions.

---

## How it fits together

```
                ┌───────────────────────── Electron app ─────────────────────────┐
ProPresenter ──▶│  relay.js (in-proc, :7777)  ──serves──▶  lt.html (Console)      │
  (HTTP API)    │        ▲  proxy /pp                         │ Take              │
                │        │                                    ▼                   │
                │        └───────── SSE /events ◀──── POST /config (Program)      │
                └───────────────────────────────│───────────────────────────────┘
                                                 ▼
                                    OBS Browser Source
                              http://localhost:7777/output
                                 (transparent 1920×1080)  ──▶  ATEM / stream
```

The OBS URL is constant; "Take" pushes the look through the relay to the output.
