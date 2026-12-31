const PIC={frame:"{{frame}}",dawn:"{{s-dawn}}",mountain:"{{s-mountain}}",night:"{{s-night}}",rays:"{{s-rays}}",candles:"{{s-candles}}"};
const VERSES={/*VERSES*/};
const LIST=[
 {h:"Before the service",c:"#4f86e8"},
 {id:"welcome",t:"Welcome",c:"#4f86e8",s:[{id:"w1",k:"text",big:"Welcome",sub:"We\u2019re glad you\u2019re here",bg:"dawn"}]},
 {h:"Songs",c:"#9a63d8"},
 {id:"song",t:"Opening song",c:"#9a63d8",s:[
  {id:"s1",k:"song",l:["The first line of the verse","and the second line of the verse"],g:"Verse 1",key:"V",bg:"rays",tpl:"song"},
  {id:"s2",k:"song",l:["The chorus everyone knows","sung twice, a little louder"],g:"Chorus",key:"C",bg:"rays",tpl:"song"}]},
 {h:"The message",c:"#d9973a"},
 {id:"name",t:"Who is speaking",c:"#d9973a",s:[{id:"n1",k:"name",a:"First Last",b:"Senior Pastor",bg:"night",tpl:"name"}]},
 {id:"v0",t:"Psalm 23:1",c:"#d9973a",s:[{id:"ps23",k:"verse",r:"Psalm 23:1",bg:"night",tpl:"verse"}]},
 {id:"v1",t:"John 3:16",c:"#d9973a",s:[{id:"jn316",k:"verse",r:"John 3:16",bg:"night",tpl:"verse"}]},
 {id:"points",t:"Main points",c:"#d9973a",s:[{id:"pts",k:"points",title:"Three things to hold on to",p:["Pray before you plan","Show up for each other","Give thanks in all of it"],bg:"candles",tpl:"points"}]},
 {id:"photo",t:"Photo of the retreat",c:"#d9973a",s:[{id:"pic",k:"pic",bg:"mountain"}]}
];
const PPS=[{id:"pp1",k:"verse",r:"Romans 8:28",bg:"night",tpl:"verse"},{id:"pp2",k:"verse",r:"Philippians 4:13",bg:"night",tpl:"verse"},{id:"pp3",k:"song",l:["A song from ProPresenter","goes in the song plate"],g:"Song",bg:"rays",tpl:"song"},{id:"pp4",k:"name",a:"Guest Speaker",b:"Visiting missionary",bg:"night",tpl:"name"}];
const TPLS={verse:"Scripture",pict:"Picture plate",song:"Song words",name:"Name and title",points:"Points"};
const COLORS=[["Navy and gold","#0f1b2d","#c8a45c"],["Burgundy","#5b1a26","#d9ba8c"],["Charcoal","#23262b","#a9c8ee"],["Forest","#12352b","#d2c28a"]];
const TIPS={
 edit:["Edit","Opens the slide editor on the slide you have picked. If that slide is on air, how it looks waits until you press Done."],
 theme:["Themes","How the open presentation looks full screen."],
 bible:["Bible","Type a reference, or some of the words, and the verse is there. Ctrl+B, or \u2318B on a Mac. It works without internet, except for the Bibles marked online."],
 timer:["Timer","Click it to start or pause. Type {timer: Its name} in any slide, prop or message to show one."],
 media:["Media","All your pictures and videos, in folders. The strip along the foot of the page has them too: a click there puts one up behind the words."],
 screens:["Screens","Every output in a list, with where it goes now. Click one to choose what it shows and where."],
 calendar:["Calendar","Things that happen by themselves: the countdown five minutes before the service, everything off at noon."],
 remote:["Remote","Run it from a phone, an iPad, a Stream Deck, a MIDI pad or a foot pedal. Your lights and cameras are here too, under Equipment."],
 record:["Record","Records a screen to a file, or streams it live, without OBS. OBS isn\u2019t touched."],
 obs:["OBS light","Green: OBS is listening. Amber: it isn\u2019t, or its scene on air doesn\u2019t show the graphics. Click it to open the steps."],
 cloud:["Cloud sync","Your songs, looks and media stay the same on every computer that signed in with your code."],
 gear:["Settings","What you set once. Type a word at the top left and it finds the setting. Ctrl+, or \u2318, on a Mac."],
 media3:["Media (F3)","Takes down the picture or video behind the words."],props:["Props (F4)","Takes down every logo, corner bug or clock you put up."],audio:["Audio","Stops the music and every other sound."],announce:["Announce (F7)","Takes the announcement down. The slide under it is still there."],
 plus:["Add","A new presentation, a blank slide, a slideshow, a song from pasted lyrics, or an import."],
 tx:["Usual transition","How one slide changes to the next. A presentation or a slide can have one of its own."],
 sample:["In the real app","This one works in the real app. The practice copy has only what the lessons need."]
};
const DONTS=[
 ["While you are live",[
  ["Don\u2019t press F1 to take a verse down","F1 is Clear everything. The frame, the snow and the list of verses go with it.","Press F2","It takes only the slide. The frame stays, and you are back on the camera."],
  ["Don\u2019t clear first when the wrong slide is up","People see the empty moment, and then the change.","Click the right slide","It takes the place of the wrong one straight away."],
  ["Don\u2019t click a slide just to see what it is","A click is live, on the stream and in the room.","Right-click it, Show it on Preview","Only you see it there. Press Take when it is right."],
  ["Don\u2019t press Restart now during a service","A projector, NDI and Syphon go dark until the app is back. What OBS shows stays up, but you can\u2019t change it.","Leave the banner alone until after","If you forget, the new version is there the next time the app opens."],
  ["Don\u2019t close the app","OBS gets its graphics from it. No app, no graphics.","Leave it open until you have left the air","Other windows can be in front of it. On a Mac you may close the window, as long as you don\u2019t quit the app."]]],
 ["Builder and Preview",[
  ["Don\u2019t wonder why the stream didn\u2019t change","A change in Builder stays on Preview, however good it looks there.","Press Take to air","It lights up red when something is waiting. Ctrl+Enter does the same."],
  ["Don\u2019t turn off the red ProPresenter feed button to stop the stream","Red means it is live, not that something is wrong. The button only changes what Preview follows. Program and OBS don\u2019t change.","Press F2 or F1","Those are what take graphics off the air."],
  ["Don\u2019t change a template for one slide","A change to a template in Builder changes every slide that is linked to it.","Edit that slide in Shows","Edit slide\u2026 changes that one only."],
  ["Don\u2019t put a photo on air without a template","It fills the whole stream and covers the camera.","Right-click it, Template, and pick your picture plate","Then it sits inside the frame, over the camera."]]],
 ["Setting up",[
  ["Don\u2019t make a new Browser Source after an update","The address for OBS never changes, and OBS loads the new version by itself.","Keep the one you have: http://localhost:7777/output","1920 by 1080, with \u201cShutdown source when not visible\u201d off."],
  ["Don\u2019t open a new frame for the first time in the service","Frames and films download the first time they are used.","Open each one once while you are online","Or open its pack in the Media bin and press Download these\u2026, then \u201cHave them ready on this computer\u201d."],
  ["Don\u2019t minimize a window you are showing","A call or a phone window that is minimized stands still on the screens.","Leave it open behind the others","It can be covered. It can\u2019t be minimized."],
  ["Don\u2019t use Wi-Fi for the main projector or NDI","A Wi-Fi screen runs a moment behind, and NDI is heavy for a network.","Use a cable","Wi-Fi screens are fine for a lobby or a hallway."],
  ["Don\u2019t let two computers control the lights","Each cue would be sent twice.","Turn on \u201cThis computer controls it\u201d on one of them","It is under Remote, Equipment."]]]
];
const MORE=[
 ["A name when somebody comes up","Type the name, the title and the city, choose how it looks, and it is a slide in \u201cNames\u201d.","Add a name, at the foot of Shows"],
 ["A frame in two clicks","Every frame by its pack. The one you pick takes the place of the one on Preview.","Frames\u2026, over the strip in Builder"],
 ["More than one builder","Each has its own layers and its own Take. They go to the same output, one in front of the other, or each to its own, NDI and Syphon too. The switch beside the name says Live or Not live.","Builder, + over the monitors"],
 ["A view for volunteers","Only the playlist, songs, the Bible, names and the clear buttons. \u201cFull view\u201d brings the rest back.","Help, Volunteer view"],
 ["Slideshow on one slide","Up to 60 pictures and videos: one after the other, on each Next, or side by side.","+, Slideshow from the Media bin\u2026"],
 ["Words that arrive by themselves","The time, a timer, or the next item, written as {time} or {timer: Its name} in any slide.","Type it in the words"],
 ["Clear to the logo","A clear button of your own that takes the words down and leaves your logo up.","Right-click a clear button"],
 ["Lyrics that scroll","The whole song on the screen, moving along with each slide, as a music app shows it. It is a template: change it on Preview, then Take. ProPresenter can show it too: on the same Mac through Syphon, which is smoother than NDI. Keep only the words on that screen: a frame or snow on it makes the scrolling catch. Do it for me, in its guide, sets all of this app\u2019s part, and Check before the service looks at it. Slow and fast songs can each have a speed of their own: Motion, Speed. After a change, Update Template keeps it in the template you have.","Builder, New template, Scrolling lyrics or Horizontal lyrics. For ProPresenter: Screens, Add screen"],
 ["A call on the big screen","Zoom, FaceTime or a phone, with its edges cut off.","Media, Live inputs, Add a window\u2026"],
 ["Run it from your phone","Point the camera at the code: big Next and Back, songs, messages and clear.","Remote, Switch it on"],
 ["What the platform sees","Words now and next, notes, a timer, and a private message such as \u201cTwo minutes left\u201d.","Screens, Add screen, Stage screen"],
 ["OBS without leaving the app","Go live, record, change scenes, and have a scene start a macro.","The OBS tab, at the right"],
 ["The ATEM follows along","The camera on the pastor goes on air, and the name comes up with it.","The ATEM tab, at the right"],
 ["Green screen","Pick the color from the picture\u2019s edge, and what is under it shows through.","Right-click an input, Input settings\u2026"],
 ["Two computers in step","A click on one shows the slide on the other: a spare that is ready to take over.","Remote, Computers"],
 ["Timelines","Slides that follow a recording by themselves, or the band\u2019s timecode.","Open the song, Timeline"],
 ["A page of your own","An empty slide for anything: words, frames, pictures, shapes. Save it to the Media bin, and open it there again to change it.","Blank slide, at the foot of Shows"],
 ["Earlier designs","Builder keeps a copy every ten minutes while you work, so an old design is never gone.","Settings, Backups and updates, Builder designs"],
 ["Over 300 fonts, 54 Bibles","The fonts come with the app. Two Bibles do too, and the others are free to add.","Bible, Get more Bibles"],
 ["Something to play with","26 sample presentations and a playlist called \u201cTry everything: a guided tour\u201d. They come out again in one click.","File menu, Add samples"]
];
const CHECKS=[
 ["The day before",["Put the songs, scriptures and names in one playlist, in order","Link photos and videos to your picture plate, unless they should fill the stream","Open every frame and film you will use once, while you are online","If you use the ESV or another online Bible, look the passages up now"]],
 ["Half an hour before",["Open ProPresenter, then Lower Thirds Engine, then OBS if you use it","Press Check at the top of Shows and see to what it lists","If you stream with OBS: see that its light is green","If an update is ready, restart now or leave it until after","Click one slide, see it arrive where people will see it (OBS, ProPresenter or the projector), then press F1"]],
 ["During the service",["Click slides, or press the right arrow","F2 to go back to the camera, frame still up","Wrong slide: click the right one","After a change in Builder: Take to air"]],
 ["Afterwards",["F1, so nothing is left on a screen","End the stream and the recording","Save the look if you changed it","Press Restart now if an update is waiting"]]
];
const KEYS=[["\u2192 or Space","Next slide"],["\u2190","Previous slide"],["F2","Clear the slide. Frame and snow stay"],["F1","Clear everything"],["F3","Clear the picture or video behind the words"],["F4","Clear the props"],["F5","Clear the list of verses"],["F6","Clear the messages"],["F7","Clear the announcement"],["V, C, B, 1, 2\u2026","Jump to that part of the song"],["Ctrl+Enter","Take to air"],["Ctrl+F","Find a presentation"],["Ctrl+B","The Bible"],["Ctrl+Shift+B","Type a scripture into the playlist"],["Ctrl+Z","Undo. Never what is on air"],["?","Every shortcut, in Builder"]];
