// Runs every test suite as a child process, several side by side, and aggregates the result.
//   node test/run-all.js                    all of them
//   node test/run-all.js computers designs  only these (the name with or without _test)
// Each runs in the lab (_lab.js): a clock that doesn't depend on how busy the computer is, and
// the page read once instead of forty times.
const { execFileSync, spawn } = require('child_process');
const fs = require('fs'); const path = require('path'); const os = require('os');

// Every suite gets one work folder for its temp files, deleted when the run ends: left in the
// computer's own temp folder they came to gigabytes in a few days (Dec 26 2026). A run that was
// killed can't tidy up, so the next one clears work folders older than six hours.
const gone = (d) => { try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (e) { /* still held open (Windows): the next run gets it */ } };
for (const n of fs.readdirSync(os.tmpdir())) {
  if (!/^lt-(run|hot-[a-z]+)-[A-Za-z0-9]{6}$/.test(n)) continue;
  const d = path.join(os.tmpdir(), n); let old = false;
  try { old = Date.now() - fs.statSync(d).mtimeMs > 6 * 36e5; } catch (e) { /* gone already */ }
  if (old) gone(d);
}
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'lt-run-'));
process.on('exit', () => gone(work));
process.env.TMPDIR = process.env.TEMP = process.env.TMP = work;   // what os.tmpdir() and Electron go by, here and in every suite

// 1) syntax check the single-file app first
const html = fs.readFileSync(path.join(__dirname, '..', 'lt.html'), 'utf8');
const m = html.match(/<script\b[^>]*>([\s\S]*)<\/script>/i);
if (!m) { console.error('Could not extract <script> block from lt.html'); process.exit(1); }
const checkFile = path.join(os.tmpdir(), '_lt_check.js');   // os.tmpdir() always exists (Windows %TEMP%, POSIX /tmp)
fs.writeFileSync(checkFile, m[1]);
try { execFileSync('node', ['--check', checkFile], { stdio: 'pipe' }); }
catch (e) { console.error('SYNTAX ERROR in lt.html:\n' + e.stdout + e.stderr); process.exit(1); }
console.log('syntax OK\n');

const suites = ['lab_test','final_check2','exclude_test2','sweep','evtest4',
                'media_motion_test','motion_waapi_test','layer_dock_test','operator_test','custom_take_test',
                'relay_test','output_test','pp_resilience_test','clear_rule_test','manual_source_test',
                'source_fallback_test','sdi_test','ndi_pace_test','shows_outputs_test','new_look_test','layer_pick_test','relay_security_test','graphics_io_test','clock_test','theme_rules_test','qr_test','qr_smoke_test','take_status_test','clear_again_test','shows_hurry_test','two_windows_test','builder_hands_test','media_everyday_test','words_fast_test','windows_keys_test','preset_resilience_test','console_controls_test','databind_test','audit_fixes_test','pp_label_ui_test','logo_layer_test','clear_screen_test','copy_look_test','local_media_test','big_look_test','christmas_looks_test','newyear_test','everyday_test','newyear27_test','bakeoff_test','newyear20_test','newyear30_test','stream27_test','slim27_test','quiet27_test','rich27_test','revival27_test','stone27_test','victory_test','calm_frames_test','moving_frames_test','frame_moves_test','match_frame_test','organize_test','recolor_test','easy_test','pp_feed_test','small_camera_test','packs_test','mac_update_test','cloud_sync_test','media_bin_test','propresenter_export_test','linked_graphics_test','obs_setup_test','obs_detect_test','take_keyorder_test','context_menu_test','undo_snap_test','relay_hardening_test','audit_v117_test','pp_connect_attach_test','hot_update_test','link_formats_test','hover_preview_test','layer_reorder_test','motion_test','preview_pick_test','scripture_text_test','take_replay_test','motion_pack_test','computers_test','builder_copy_test','builders_everywhere_test','builders_there_test','builders_there_hurry_test','builders_there_slow_test','builders_there_late_test','people_test','part_move_test', 'scripture_live_test', 'steady_fit_test', 'folders_test', 'text_size_test', 'background_test', 'text_box_test', 'tooltip_test','shows_test','shows_layout_test','shows_layers_test','shows_bible_test','shows_quick_scripture_test','shows_samples_test','shows_timers_test','shows_macros_test','shows_actions_test','slide_menu_test','shows_running_test','shows_transitions_test','shows_media_test','shows_lists_test','web_and_folders_test','shows_screens_test','shows_editor_test','shows_builds_test', 'shows_shapes_test', 'shows_linked_test', 'shows_themes_test','shows_stage_layouts_test', 'shows_chords_test', 'shows_projectors_test','shows_calendar_test','shows_equipment_test','shows_timecode_test','shows_library_test','shows_lighting_test','shows_consoles_test','shows_link_test','shows_share_test','shows_builder_looks_test','cast_test','shows_cast_test','cast_app_test','textmenu_test','ndi_test','shows_ndi_test','syphon_test','syphon_app_test','shows_syphon_test','ndi_in_test','shows_inputs_test','library_file_test','shows_copies_test','shows_fonts_test','shows_small_tools_test','shows_plan_live_test','shows_obs_test','shows_remote_test','shows_import_test','shows_planning_test','shows_auto_test','shows_timeline_test','shows_buttons_test','shows_online_bibles_test','shows_online_bibles_slow_test','shows_atem_test','shows_windows_test','remote_test','bibles_server_test','local_clear_test','clear_slide_key_test','menus_test','settings_window_test','main_pages_test','color_wheel_test','designs_test','awake_app_test','shows_checkup_test', 'shows_check_test', 'builder_checkup_test', 'revive_test', 'pp_pictures_test', 'select_many_test', 'one_app_test', 'templates_test','name_looks_test','tutorial_test','shows_lyrics_test','builders_test','builders_lyrics_test','builders_shows_test','lyrics_style_test','song_speed_test','song_tempo_test','service_run_test','rest_app_test'];

// A suite that isn't in the list never runs, and nobody notices (it happened twice in December 2026)
const forgotten = fs.readdirSync(__dirname).filter(f => /_test\.js$/.test(f) && !suites.includes(f.slice(0, -3)));
if (forgotten.length) { console.error('Not in the list of run-all.js: ' + forgotten.join(', ')); process.exit(1); }

// A suite that never exits used to hang the whole run indefinitely — loading lt.html in
// JSDOM starts the app's setInterval timers, which hold Node's event loop open unless the
// suite calls process.exit(). One ad-hoc probe ran for 44 HOURS before anyone noticed.
// Cap every suite so a hang fails loudly instead of silently wedging `npm test`.
const SUITE_TIMEOUT_MS = 300000;

// About how many seconds of work each suite is (December 2026; LT_TIMES=1 prints them anew): the long ones
// start first and are spread evenly over the parts. A suite that isn't here counts as WEIGHT_ELSE.
const WEIGHT = {
  clear_again_test: 20, shows_hurry_test: 16, two_windows_test: 27, builder_hands_test: 12, media_everyday_test: 10, words_fast_test: 9, windows_keys_test: 11,
  syphon_test: 3, syphon_app_test: 14, rest_app_test: 32, shows_syphon_test: 9, final_check2: 106, organize_test: 68, cast_test: 60, calm_frames_test: 43, christmas_looks_test: 41, link_formats_test: 38, cast_app_test: 34, recolor_test: 29,
  shows_bible_test: 29, shows_import_test: 29, scripture_text_test: 27, moving_frames_test: 26, packs_test: 26, linked_graphics_test: 26, everyday_test: 25,
  cloud_sync_test: 25, shows_online_bibles_slow_test: 25, clear_screen_test: 23, frame_moves_test: 23, match_frame_test: 23, small_camera_test: 23, computers_test: 23, builder_copy_test: 14,
  victory_test: 22, media_motion_test: 20, folders_test: 20, take_status_test: 19, media_bin_test: 19, shows_link_test: 19, context_menu_test: 18, hot_update_test: 18,
  shows_test: 18, shows_plan_live_test: 18, operator_test: 17, shows_auto_test: 17, logo_layer_test: 15, shows_buttons_test: 15, sweep: 14, exclude_test2: 14,
  pp_feed_test: 14, shows_shapes_test: 14, shows_macros_test: 13, shows_lyrics_test: 13, output_test: 12, shows_outputs_test: 12, pp_label_ui_test: 12,
  shows_copies_test: 12, propresenter_export_test: 11, shows_samples_test: 11, shows_timers_test: 11, shows_lists_test: 11, shows_atem_test: 11, shows_windows_test: 11,
  menus_test: 11, settings_window_test: 11, designs_test: 11, source_fallback_test: 10, newyear27_test: 10, bakeoff_test: 6, newyear20_test: 9, newyear30_test: 11, stream27_test: 9, slim27_test: 9, quiet27_test: 11, rich27_test: 13, revival27_test: 9, stone27_test: 9, hover_preview_test: 10, shows_transitions_test: 10,
  shows_editor_test: 10, shows_remote_test: 10, builders_test: 10, builders_lyrics_test: 7, builders_shows_test: 9, lyrics_style_test: 7, song_speed_test: 14, song_tempo_test: 7, service_run_test: 6, select_many_test: 10, evtest4: 9, motion_waapi_test: 9, layer_dock_test: 9, custom_take_test: 9,
  pp_resilience_test: 9, clear_rule_test: 9, preset_resilience_test: 9, big_look_test: 9, clock_test: 4, console_controls_test: 4, easy_test: 4, pp_connect_attach_test: 4,
  layer_reorder_test: 4, steady_fit_test: 4, tooltip_test: 4, shows_calendar_test: 4, ndi_test: 4, shows_ndi_test: 4, manual_source_test: 3, graphics_io_test: 3,
  qr_test: 3, qr_smoke_test: 3, databind_test: 3, audit_fixes_test: 3, obs_detect_test: 3, audit_v117_test: 3, text_size_test: 3, text_box_test: 3,
  web_and_folders_test: 3, shows_equipment_test: 3, shows_lighting_test: 3, shows_consoles_test: 3, shows_fonts_test: 3, shows_small_tools_test: 3, awake_app_test: 3,
  one_app_test: 3, templates_test: 3, name_looks_test: 3, theme_rules_test: 2, mac_update_test: 2, tutorial_test: 2, relay_test: 1, relay_security_test: 1,
  relay_hardening_test: 1, textmenu_test: 1, remote_test: 1, bibles_server_test: 1, pp_pictures_test: 1, revive_test: 1
};
const WEIGHT_ELSE = 7, weight = (s) => WEIGHT[s] || WEIGHT_ELSE;
// These run other programs (Electron, ffmpeg, a shell) that keep real time: two of them at most side by side
const HEAVY = new Set(['awake_app_test', 'shows_cast_test', 'propresenter_export_test', 'recolor_test', 'motion_test', 'hot_update_test', 'mac_update_test']);

// These record or send picture and sound in real time and measure the pace: on the real clock, and with nothing beside them
const REAL = new Set(['cast_test', 'cast_app_test', 'ndi_test', 'ndi_in_test', 'syphon_app_test', 'rest_app_test']);

// LT_PART=2/3 runs the second of three parts, so that GitHub's slow Windows computers can share
// the work (the workflows run every part). Without it: all of them.
const part = /^([1-9])\/([1-9])$/.exec(process.env.LT_PART || '1/1');
if (!part || +part[1] > +part[2]) { console.error('LT_PART has to be like 2/3, not ' + process.env.LT_PART); process.exit(1); }
const asked = process.argv.slice(2).map(a => a.replace(/\.js$/, '')).map(a => suites.includes(a) ? a : a + '_test');
const wrong = asked.filter(a => !suites.includes(a)); if (wrong.length) { console.error('No such suite: ' + wrong.join(', ')); process.exit(1); }
const sorted = (asked.length ? asked : suites).slice().sort((a, b) => weight(b) - weight(a));
const parts = Array.from({ length: +part[2] }, () => ({ sum: 0, list: [] }));
for (const s of sorted) { const p = parts.reduce((a, b) => b.sum < a.sum ? b : a); p.list.push(s); p.sum += weight(s); }
const mine = parts[+part[1] - 1].list;
if (+part[2] > 1) console.log('part ' + part[0] + ': ' + mine.length + ' of ' + suites.length + ' suites\n');

// LT_JOBS: how many side by side. Without it: one for each core, four at most (each is a whole app with its page).
const JOBS = Math.max(1, Number(process.env.LT_JOBS) || Math.min(4, os.cpus().length));

// -> { bad: '' or what is wrong, line }
function judge(s, out, code, timedOut) {
  if (timedOut) return { bad: 'TIMED OUT after ' + (SUITE_TIMEOUT_MS / 1000) + 's — the suite never exited (missing process.exit()?)' };
  const lines = out.split('\n'), line = (lines.filter(l => /TOTAL ERRORS|RESULT|ERRORS:/.test(l)).pop() || 'ok').trim();
  // Older suites call process.exit(0) unconditionally, so a non-zero exit isn't enough —
  // also treat any "**FAIL**" line in the output as a failure so nothing hides.
  // SECOND NET: a suite can also report trouble as "TOTAL ERRORS: [...]" or "ERRORS=THREW".
  // That line was previously printed verbatim as the suite's *result* without checking
  // whether it said NONE, so a suite could announce its own errors and still count green.
  const errsNotNone = /ERRORS[:=]\s*(?!NONE\b|none\b)\S/.test(out);
  const fails = lines.filter(l => /\*\*FAIL\*\*/.test(l)).slice(0, 3).map(l => l.trim()).join(' | ');
  // when the trigger was the error line rather than a **FAIL** token, show that instead
  if (s === 'sdi_test' && process.platform !== 'win32' && lines.filter(l => /\*\*FAIL\*\*/.test(l)).length === 1 && /macadam bridge is loadable/.test(fails)) return { bad: '', line: line + '   (the DeckLink part is a Windows file: expected here)' };
  if (fails || errsNotNone) return { bad: fails || line };
  if (code !== 0) return { bad: lines.filter(l => /FAIL|ERROR|Error/.test(l)).slice(0, 3).join(' | ') || 'ended with ' + code };
  return { bad: '', line };
}
// a run that is stopped half way takes its suites with it
const going = new Set(); for (const n of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(n, () => { going.forEach(c => c.kill('SIGKILL')); process.exit(1); });
function run(s) {
  return new Promise((done) => {
    const dir = fs.mkdtempSync(path.join(work, s.slice(0, 12) + '-')), t0 = Date.now(); let out = '', late = false;
    const c = spawn(process.execPath, ['-r', path.join(__dirname, '_lab.js'), path.join(__dirname, s + '.js')], { env: Object.assign({}, process.env, { TMPDIR: dir, TEMP: dir, TMP: dir }, REAL.has(s) ? { LT_CLOCK: 'off' } : {}), stdio: ['ignore', 'pipe', 'pipe'] }); going.add(c);
    const t = setTimeout(() => { late = true; c.kill('SIGKILL'); }, SUITE_TIMEOUT_MS); let err = '';
    c.stdout.setEncoding('utf8').on('data', d => { out += d; }); c.stderr.setEncoding('utf8').on('data', d => { err = (err + d).slice(-20000); });
    c.on('error', e => { err += e.message; }); 
    c.on('close', code => { clearTimeout(t); going.delete(c); gone(dir); const j = judge(s, code === 0 ? out : out + '\n' + err, code, late); done(Object.assign(j, { s, sec: Math.round((Date.now() - t0) / 1000) })); });
  });
}
(async () => {
  const t0 = Date.now(), todo = mine.slice(), again = [], times = []; let heavy = 0;
  const say = (r, more) => console.log(r.s.padEnd(28) + ' ' + String(r.sec).padStart(3) + ' s  ' + (r.bad ? 'FAILED  ' + r.bad : r.line) + (more || ''));
  const worker = async () => { while (todo.length) {
    let i = todo.findIndex(s => !HEAVY.has(s) || heavy < 2); if (i < 0) i = 0;
    const s = todo.splice(i, 1)[0], h = HEAVY.has(s); if (h) heavy++; const r = await run(s); if (h) heavy--;
    times.push([s, r.sec]); say(r); if (r.bad) again.push(s); } };
  const alone = todo.filter(s => REAL.has(s)); alone.forEach(s => todo.splice(todo.indexOf(s), 1));
  await Promise.all(Array.from({ length: JOBS }, worker)); todo.push(...alone); await worker();
  // One that failed beside others is tried once more by itself. It counts when it passes, and is named, so that it gets looked at.
  const failed = [], unsteady = [];
  if (again.length && again.length <= 8) { console.log('\nonce more, by themselves:'); for (const s of again) { const r = await run(s); say(r); (r.bad ? failed : unsteady).push(s); } }
  else failed.push(...again);
  if (process.env.LT_TIMES) console.log('\n' + JSON.stringify(times.sort((a, b) => b[1] - a[1])));
  console.log('\n' + mine.length + ' suites in ' + Math.round((Date.now() - t0) / 1000) + ' s, ' + JOBS + ' side by side');
  if (unsteady.length) console.log('PASSED ONLY THE SECOND TIME (look at them): ' + unsteady.join(', '));
  console.log(failed.length ? failed.length + ' suite(s) FAILED: ' + failed.join(', ') : 'ALL SUITES PASSED');
  process.exit(failed.length ? 1 : 0);
})();
