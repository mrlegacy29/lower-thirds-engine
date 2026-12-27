// Puts the calm frames (tools/calm/art.js) into the pack "Victory World Outreach", in front of the thirty from before:
//
//   node_modules/.bin/electron tools/calm/render.js --out=media-out/calm --coins=media-out/church
//   node tools/build-calm.js [--in=media-out/calm] [--files=<dir>]
//                                --files: also copies each file there under the name the app asks for (its SHA-256), in folders,
//                                one for each release below (GitHub takes a thousand files with one)
//   node tools/build-calm.js --looks       only the looks, from the media.json there is
//
// A design in a color is one look, and ten pictures of its frame: blank, with the church's name, with the name and the medallion
// in four ways, and with the medallion alone in the same four (ver). The app shows them as one card with a choice (lt.html, "FRAMES IN VERSIONS").
// The rest of the pack comes from tools/build-pieces.js, which leaves what is made here as it is.
'use strict';
const fs = require('fs'), path = require('path');
const { DESIGNS, LEVELS, MARKS, VERS, SEAT, all } = require('./calm/art.js'), B = require('./build-pieces.js'), E = require('./build-everyday.js');
const ROOT = path.join(__dirname, '..'), PACK = path.join(ROOT, 'overlays', B.ID), LOOKS = path.join(ROOT, 'looks', B.ID);
const arg = (k, d) => { const a = process.argv.find((x) => x === '--' + k || x.startsWith('--' + k + '=')); return a ? (a.includes('=') ? a.slice(a.indexOf('=') + 1) : true) : d; };
const AT = 'https://github.com/mrlegacy29/lower-thirds-engine/releases/download/', FROM = { frames: AT + 'frames-4-1/', pieces: AT + 'frames-4-2/', frames2: AT + 'frames-5-1/', pieces2: AT + 'frames-5-2/' };
// drawn on Dec 26 2026, after the others: the designs with a large name, and every frame with the medallion alone
const LATE = DESIGNS.filter((d) => d.level === LEVELS[0]).map((d) => d.id), page = (f, v) => LATE.includes(f.id) || /^m-/.test(v || '') ? '2' : '';
// their films (tools/build-calm-films.js): the frames in two halves by what is on them, then everything else
const FILMS = ['frames-6-1/', 'frames-6-2/', 'frames-6-3/'].map((x) => AT + x), film = (i) => FILMS.includes(i.from);
const is = (i) => Object.values(FROM).includes(i.from) || film(i), GROUPS = [...LEVELS, 'Scripture plates', 'Song plates', 'Picture plates', 'Camera frames', 'Name plates', 'Medallion'];
// the letters of the frames themselves: they come with the app
const FONT = { sans: "'LTE Archivo',Arial,sans-serif", serif: E.FONTS.serif };
const SAYS = { blank: '', name: ', with the name', ...Object.fromEntries(MARKS.flatMap(([k, t]) => [[k, ', name and ' + t], ['m-' + k, ', ' + t + ' only']])) };
const FLAT = { white: 'white', black: 'black', champagne: 'champagne', navy: 'navy', burgundy: 'burgundy' };
// King James Version; hymns in the public domain
const WORDS = {
  'crest-bar': ['1 Corinthians 15:57', 'But thanks be to God, which giveth us the victory through our Lord Jesus Christ.', 'Would you be free from the burden of sin? There\u2019s power in the blood'],
  'top-crest': ['Psalm 47:1', 'O clap your hands, all ye people; shout unto God with the voice of triumph.', 'To God be the glory, great things he hath done'],
  keystone: ['Psalm 118:22', 'The stone which the builders refused is become the head stone of the corner.', 'The church\u2019s one foundation is Jesus Christ her Lord'],
  'corner-badge': ['Isaiah 54:17', 'No weapon that is formed against thee shall prosper.', 'Onward, Christian soldiers, marching as to war'],
  'right-rail': ['Psalm 16:8', 'I have set the LORD always before me: because he is at my right hand, I shall not be moved.', 'Guide me, O thou great Jehovah, pilgrim through this barren land'],
  horizon: ['Psalm 113:3', 'From the rising of the sun unto the going down of the same the LORD\u2019s name is to be praised.', 'Holy, holy, holy! Lord God Almighty! Early in the morning our song shall rise to thee'],
  brackets: ['Psalm 139:5', 'Thou hast beset me behind and before, and laid thine hand upon me.', 'Rock of Ages, cleft for me, let me hide myself in thee'],
  inset: ['Philippians 4:7', 'And the peace of God, which passeth all understanding, shall keep your hearts and minds through Christ Jesus.', 'When peace, like a river, attendeth my way'],
  swoosh: ['Psalm 98:1', 'O sing unto the LORD a new song; for he hath done marvellous things.', 'Come, thou Fount of every blessing, tune my heart to sing thy grace'],
  stage: ['Habakkuk 2:14', 'For the earth shall be filled with the knowledge of the glory of the LORD, as the waters cover the sea.', 'O for a thousand tongues to sing my great Redeemer\u2019s praise'],
  architect: ['Hebrews 11:10', 'For he looked for a city which hath foundations, whose builder and maker is God.', 'Immortal, invisible, God only wise'],
  ribbon: ['Psalm 60:4', 'Thou hast given a banner to them that fear thee, that it may be displayed because of the truth.', 'There\u2019s a royal banner given for display to the soldiers of the King'],
  capsule: ['1 Peter 5:7', 'Casting all your care upon him; for he careth for you.', 'What a friend we have in Jesus, all our sins and griefs to bear'],
  masthead: ['Mark 16:15', 'Go ye into all the world, and preach the gospel to every creature.', 'I love to tell the story of unseen things above'],
  pillars: ['Proverbs 18:10', 'The name of the LORD is a strong tower: the righteous runneth into it, and is safe.', 'A mighty fortress is our God, a bulwark never failing'],
  chapel: ['Psalm 122:1', 'I was glad when they said unto me, Let us go into the house of the LORD.', 'All creatures of our God and King, lift up your voice and with us sing'],
  hairline: ['Psalm 27:1', 'The LORD is my light and my salvation; whom shall I fear? the LORD is the strength of my life; of whom shall I be afraid?', 'Be thou my vision, O Lord of my heart'],
  bulletin: ['Psalm 100:4', 'Enter into his gates with thanksgiving, and into his courts with praise: be thankful unto him, and bless his name.', 'Praise God, from whom all blessings flow'],
  corners: ['Proverbs 3:5-6', 'Trust in the LORD with all thine heart; and lean not unto thine own understanding. In all thy ways acknowledge him, and he shall direct thy paths.', 'When we walk with the Lord in the light of his word'],
  rounded: ['Psalm 23:1-2', 'The LORD is my shepherd; I shall not want. He maketh me to lie down in green pastures: he leadeth me beside the still waters.', 'Savior, like a shepherd lead us, much we need thy tender care'],
  'open-line': ['Revelation 3:20', 'Behold, I stand at the door, and knock: if any man hear my voice, and open the door, I will come in to him, and will sup with him, and he with me.', 'Just as I am, without one plea'],
  'side-lines': ['Philippians 4:13', 'I can do all things through Christ which strengtheneth me.', 'What have I to dread, what have I to fear, leaning on the everlasting arms?'],
  ridge: ['Psalm 125:2', 'As the mountains are round about Jerusalem, so the LORD is round about his people from henceforth even for ever.', 'How firm a foundation, ye saints of the Lord'],
  cross: ['Romans 5:8', 'But God commendeth his love toward us, in that, while we were yet sinners, Christ died for us.', 'When I survey the wondrous cross on which the Prince of glory died'],
  mat: ['Numbers 6:24-25', 'The LORD bless thee, and keep thee: The LORD make his face shine upon thee, and be gracious unto thee.', 'Blessed assurance, Jesus is mine! O what a foretaste of glory divine!'],
  tab: ['Matthew 5:16', 'Let your light so shine before men, that they may see your good works, and glorify your Father which is in heaven.', 'Take my life, and let it be consecrated, Lord, to thee'],
  notch: ['Isaiah 40:31', 'But they that wait upon the LORD shall renew their strength; they shall mount up with wings as eagles; they shall run, and not be weary; and they shall walk, and not faint.', 'I need thee every hour, most gracious Lord'],
  'two-tone': ['Ephesians 2:8', 'For by grace are ye saved through faith; and that not of yourselves: it is the gift of God.', 'Marvelous grace of our loving Lord, grace that exceeds our sin and our guilt'],
  cornerstone: ['Ephesians 2:20', 'And are built upon the foundation of the apostles and prophets, Jesus Christ himself being the chief corner stone.', 'My hope is built on nothing less than Jesus\u2019 blood and righteousness'],
  baseline: ['Hebrews 13:8', 'Jesus Christ the same yesterday, and to day, and for ever.', 'O God, our help in ages past, our hope for years to come'],
  letterbox: ['John 1:5', 'And the light shineth in darkness; and the darkness comprehended it not.', 'Crown him with many crowns, the Lamb upon his throne'],
  header: ['Philippians 2:10', 'That at the name of Jesus every knee should bow, of things in heaven, and things in earth, and things under the earth.', 'All hail the power of Jesus\u2019 name! Let angels prostrate fall'],
  split: ['Joshua 1:9', 'Be strong and of a good courage; be not afraid, neither be thou dismayed: for the LORD thy God is with thee whithersoever thou goest.', 'Stand up, stand up for Jesus, ye soldiers of the cross'],
  slant: ['2 Timothy 4:7', 'I have fought a good fight, I have finished my course, I have kept the faith.', 'When the roll is called up yonder, I\u2019ll be there'],
  arc: ['Genesis 9:13', 'I do set my bow in the cloud, and it shall be for a token of a covenant between me and the earth.', 'Standing on the promises of Christ my King'],
  float: ['Matthew 11:28', 'Come unto me, all ye that labour and are heavy laden, and I will give you rest.', 'Softly and tenderly Jesus is calling'],
  layers: ['Galatians 5:22', 'But the fruit of the Spirit is love, joy, peace, longsuffering, gentleness, goodness, faith.', 'Breathe on me, Breath of God, fill me with life anew'],
  'corner-edge': ['Psalm 119:105', 'Thy word is a lamp unto my feet, and a light unto my path.', 'Tell me the old, old story of unseen things above'],
  'side-rail': ['John 14:6', 'I am the way, the truth, and the life: no man cometh unto the Father, but by me.', '\u2019Tis so sweet to trust in Jesus, just to take him at his word'],
  'corner-card': ['2 Corinthians 5:17', 'Therefore if any man be in Christ, he is a new creature: old things are passed away; behold, all things are become new.', 'What a wonderful change in my life has been wrought since Jesus came into my heart'],
  lockup: ['Matthew 28:19', 'Go ye therefore, and teach all nations, baptizing them in the name of the Father, and of the Son, and of the Holy Ghost.', 'We\u2019ve a story to tell to the nations'],
  underline: ['Romans 8:28', 'And we know that all things work together for good to them that love God, to them who are the called according to his purpose.', 'It is well, it is well with my soul'],
  soft: ['Lamentations 3:22-23', 'It is of the LORD\u2019s mercies that we are not consumed, because his compassions fail not. They are new every morning: great is thy faithfulness.', 'Abide with me; fast falls the eventide'],
};
const key = (id, ver) => 'frame-' + id + (ver && ver !== 'blank' ? '--' + ver : '');
// which of the flat medallions goes on a plate of that color
const coin = (c) => c.light ? 'mark-black' : c.ink === '#ffffff' && !/^#(e6d3a6|e9dcbc)$/.test(c.line || '') ? 'mark-white' : 'mark-champagne';
const look = ({ f, c, id, name }, items, ver) => { const [ref, body, song] = WORDS[f.id], K = { font: FONT[f.serif ? 'serif' : 'sans'], bold: !f.serif, foot: f.footMark || f.foot, pad: [66, 30], song: [56, 22], pic: [18, 18] }, w = c.ink === '#ffffff' ? '#ffffff' : c.ink;
  return E.look({ f: { ...f, kit: K }, c: { ...c, accent: c.acc, panel: c.bar, soft: c.light ? '#565b64' : '#c6ccd6', ink: w }, id, name }, items, { id: B.ID, name: 'Victory World Outreach', ref, body, song, sub: ref, still: key(id, ver || 'outline') }); };

async function media() {
  const src = path.resolve(String(arg('in', path.join(ROOT, 'media-out', 'calm')))), out = arg('files', ''), info = {}; for (const n of fs.readdirSync(src).filter((x) => /^calm-\d+\.json$/.test(x)).sort()) Object.assign(info, JSON.parse(fs.readFileSync(path.join(src, n), 'utf8')));
  const was = B.list(PACK), films = was.filter(film), old = was.filter((i) => !is(i)), F = B.files(PACK, '', '0x5d6675'), L = all(), put = {}; for (const k of Object.keys(FROM)) { put[k] = out ? path.join(path.resolve(String(out)), path.basename(FROM[k])) : ''; if (out) fs.mkdirSync(put[k], { recursive: true }); }
  // two that are drawn alike (a silver medallion alone, whatever the frame's color is) must still be two files: the app knows a picture by its
  // SHA-256. A late one that is like another has its own id written in it (PNG "tEXt", before the end); what is on GitHub stays as it is
  const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'lt-calm-')), sha = (b) => require('crypto').createHash('sha256').update(b).digest('hex'), seen = new Map(), mine = (k, late) => { const f = path.join(src, k + '.png'), b = fs.readFileSync(f), h = sha(b); if (!seen.has(h)) seen.set(h, k); if (!late || seen.get(h) === k) return f;
    const d = Buffer.concat([Buffer.from('tEXt'), Buffer.from('Title\0' + k, 'latin1')]), n = Buffer.alloc(4), c = Buffer.alloc(4), t = path.join(tmp, k + '.png'); n.writeUInt32BE(d.length - 4); c.writeUInt32BE(require('zlib').crc32(d)); if (b.toString('latin1', b.length - 8, b.length - 4) !== 'IEND') throw new Error(k + ' isn\u2019t a whole PNG'); fs.writeFileSync(t, Buffer.concat([b.subarray(0, b.length - 12), n, d, c, b.subarray(b.length - 12)])); return t; };
  const add = (k, name, group, where, more) => { const q = info[k]; if (!q) throw new Error('nothing is known of ' + k); F.add(mine(k, /2$/.test(where)), k, k, name, group, q.w, q.h, { ...more, ...(q.keep ? { keep: q.keep } : {}), ...(q.win ? { win: q.win } : {}), from: FROM[where] }, put[where]); };
  for (const { f, id } of L) { for (const v of VERS) if (!page(f, v)) mine(key(id, v)); if (!page(f)) for (const k of ['plate-', 'song-', 'picture-', 'name-', ...Object.keys(B.SHAPE).map((x) => 'camera-' + x + '-')]) mine(k + id); }
  for (const { f, c, id, name } of L) for (const v of VERS) add(key(id, v), name + ' frame' + SAYS[v], f.level, 'frames' + page(f, v), { ver: v, of: id, ...(f.front ? { front: f.front } : {}), ...(v === 'blank' ? { tint: [c.bar, c.line || c.two || c.acc] } : {}) });
  for (const [k, words, group] of [['plate', 'scripture plate', 'Scripture plates'], ['song', 'song plate', 'Song plates'], ['picture', 'picture plate', 'Picture plates']]) for (const { f, c, id, name } of L) add(k + '-' + id, name + ' ' + words, group, 'pieces' + page(f), k === 'plate' ? { panel: c.bar } : {});
  for (const s of Object.keys(B.SHAPE)) for (const { f, id, name } of L) add('camera-' + s + '-' + id, name + ' camera frame, ' + B.SHAPE[s], 'Camera frames', 'pieces' + page(f), {});
  for (const { f, c, id, name } of L) add('name-' + id, name + ' name plate', 'Name plates', 'pieces' + page(f), { brand: { coin: coin(c), ink: c.ink, accent: c.acc, panel: c.bar, font: FONT[f.serif ? 'serif' : 'sans'], bold: !f.serif } });
  for (const k of ['mark', 'solid']) for (const id of Object.keys(FLAT)) add('coin-' + k + '-' + id, 'Medallion, ' + (k === 'mark' ? 'outline in ' : 'solid ') + FLAT[id], 'Medallion', 'frames', {});
  // how far each frame reaches in; the four medallions stand on the same place
  const by = new Map(F.items.map((i) => [i.id, i])), jobs = L.flatMap(({ id }) => ['blank', 'name', 'outline', 'm-outline'].map((v) => [id, v])); let n = 0;
  await Promise.all([0, 1, 2, 3].map(async () => { while (n < jobs.length) { const [id, v] = jobs[n++], s = await B.safeOf(path.join(src, key(id, v) + '.png')); for (const w of v === 'outline' ? MARKS.map((m) => m[0]) : v === 'm-outline' ? MARKS.map((m) => 'm-' + m[0]) : [v]) by.get(key(id, w)).safe = s; } }));
  await B.thumbs(F.jobs); fs.rmSync(tmp, { recursive: true, force: true }); const rank = (i) => GROUPS.indexOf(i.group); F.items.sort((a, b) => rank(a) - rank(b));
  B.save([...F.items, ...films, ...old]); return F.items;
}
function looks(items) { fs.mkdirSync(LOOKS, { recursive: true }); for (const a of all()) B.write(path.join(LOOKS, a.id + '.json'), look(a, items)); }
module.exports = { FROM, FILMS, film, LEVELS, GROUPS, VERS, MARKS, SAYS, DESIGNS, SEAT, FONT, WORDS, is, all, key, coin, look, looks };
if (require.main === module) (async () => { if (!arg('looks', false)) { const n = await media(); console.log(n.length + ' files, ' + Math.round(n.reduce((s, i) => s + i.bytes, 0) / 1e6) + ' MB'); } B.build(); console.log(fs.readdirSync(LOOKS).length + ' looks'); })().catch((e) => { console.error(e); process.exit(1); });
