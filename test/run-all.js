// Runs every test suite as a child process and aggregates the result.
const { execFileSync } = require('child_process');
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

const suites = ['final_check2','exclude_test2','sweep','evtest4',
                'media_motion_test','motion_waapi_test','layer_dock_test','operator_test','custom_take_test',
                'relay_test','output_test','pp_resilience_test','clear_rule_test','manual_source_test',
                'source_fallback_test','sdi_test','shows_outputs_test','new_look_test','relay_security_test','graphics_io_test','clock_test','theme_rules_test','qr_test','qr_smoke_test','take_status_test','preset_resilience_test','console_controls_test','databind_test','audit_fixes_test','pp_label_ui_test','logo_layer_test','clear_screen_test','copy_look_test','local_media_test','big_look_test','christmas_looks_test','newyear_test','everyday_test','newyear27_test','victory_test','calm_frames_test','moving_frames_test','frame_moves_test','match_frame_test','organize_test','recolor_test','easy_test','pp_feed_test','small_camera_test','packs_test','mac_update_test','cloud_sync_test','media_bin_test','propresenter_export_test','linked_graphics_test','obs_setup_test','obs_detect_test','take_keyorder_test','context_menu_test','undo_snap_test','relay_hardening_test','audit_v117_test','pp_connect_attach_test','hot_update_test','link_formats_test','hover_preview_test','layer_reorder_test','motion_test','preview_pick_test','scripture_text_test','take_replay_test','motion_pack_test','computers_test','people_test','part_move_test', 'scripture_live_test', 'steady_fit_test', 'folders_test', 'text_size_test', 'background_test', 'text_box_test', 'tooltip_test','shows_test','shows_layout_test','shows_layers_test','shows_bible_test','shows_quick_scripture_test','shows_samples_test','shows_timers_test','shows_macros_test','shows_actions_test','shows_running_test','shows_transitions_test','shows_media_test','shows_lists_test','web_and_folders_test','shows_screens_test','shows_editor_test','shows_builds_test', 'shows_shapes_test', 'shows_linked_test', 'shows_themes_test','shows_stage_layouts_test', 'shows_chords_test', 'shows_projectors_test','shows_calendar_test','shows_equipment_test','shows_timecode_test','shows_library_test','shows_lighting_test','shows_consoles_test','shows_link_test','shows_share_test','shows_builder_looks_test','cast_test','shows_cast_test','cast_app_test','textmenu_test','ndi_test','shows_ndi_test','ndi_in_test','shows_inputs_test','library_file_test','shows_copies_test','shows_fonts_test','shows_small_tools_test','shows_plan_live_test','shows_obs_test','shows_remote_test','shows_import_test','shows_planning_test','shows_auto_test','shows_timeline_test','shows_buttons_test','shows_online_bibles_test','shows_online_bibles_slow_test','shows_atem_test','shows_windows_test','remote_test','bibles_server_test','local_clear_test','clear_slide_key_test','menus_test','settings_window_test','designs_test','awake_app_test','shows_checkup_test', 'shows_check_test', 'builder_checkup_test', 'revive_test', 'pp_pictures_test', 'select_many_test', 'one_app_test', 'templates_test','name_looks_test','tutorial_test'];

// A suite that never exits used to hang the whole run indefinitely — loading lt.html in
// JSDOM starts the app's setInterval timers, which hold Node's event loop open unless the
// suite calls process.exit(). One ad-hoc probe ran for 44 HOURS before anyone noticed.
// Cap every suite so a hang fails loudly instead of silently wedging `npm test`.
const SUITE_TIMEOUT_MS = 120000;

// LT_PART=2/3 runs the second of three parts, so that GitHub's slow Windows computers can share
// the work (the workflows run every part). Without it: all of them.
const part = /^([1-9])\/([1-9])$/.exec(process.env.LT_PART || '1/1');
if (!part || +part[1] > +part[2]) { console.error('LT_PART has to be like 2/3, not ' + process.env.LT_PART); process.exit(1); }
const mine = suites.filter((s, i) => i % +part[2] === +part[1] - 1);
if (+part[2] > 1) console.log('part ' + part[0] + ': ' + mine.length + ' of ' + suites.length + ' suites\n');

let failed = 0;
for (const s of mine) {
  process.stdout.write(s.padEnd(20) + ' ');
  try {
    const out = execFileSync('node', [path.join(__dirname, s + '.js')],
                             { encoding: 'utf8', timeout: SUITE_TIMEOUT_MS });
    const line = out.split('\n').filter(l => /TOTAL ERRORS|RESULT|ERRORS:/.test(l)).pop() || 'ok';
    // Older suites call process.exit(0) unconditionally, so a non-zero exit isn't enough —
    // also treat any "**FAIL**" line in the output as a failure so nothing hides.
    // SECOND NET: a suite can also report trouble as "TOTAL ERRORS: [...]" or "ERRORS=THREW".
    // That line was previously printed verbatim as the suite's *result* without checking
    // whether it said NONE, so a suite could announce its own errors and still count green.
    const errsNotNone = /ERRORS[:=]\s*(?!NONE\b|none\b)\S/.test(out);
    if (/\*\*FAIL\*\*/.test(out) || errsNotNone) {
      failed++;
      const fails = out.split('\n').filter(l => /\*\*FAIL\*\*/.test(l)).slice(0, 3).map(l => l.trim()).join(' | ');
      // when the trigger was the error line rather than a **FAIL** token, show that instead
      console.log('FAILED  ' + (fails || line.trim()));
    } else { console.log(line.trim()); }
  } catch (e) {
    failed++;
    if (e.killed || e.signal) {                      // execFileSync kills on timeout
      console.log('FAILED  TIMED OUT after ' + (SUITE_TIMEOUT_MS / 1000) +
                  's — the suite never exited (missing process.exit()?)');
      continue;
    }
    const out = (e.stdout || '') + (e.stderr || '');
    const line = out.split('\n').filter(l => /FAIL|ERROR/.test(l)).slice(0,3).join(' | ') || 'FAILED';
    console.log('FAILED  ' + line);
  }
}
console.log('\n' + (failed ? failed + ' suite(s) FAILED' : 'ALL SUITES PASSED'));
process.exit(failed ? 1 : 0);
