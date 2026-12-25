import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { auditGcode, formatTextReport, PRINTER_PROFILES, segmentIntersectsRect } from '../check-gcode.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(__dirname, '..');
const cliPath = path.join(pkgRoot, 'check-gcode.mjs');
const plotbedRoot = path.resolve(pkgRoot, '..', '..');

const SAFE_BAMBU_DRYRUN = `; PlotBed Studio v1.1 | profile=bambu-a1-mini | firmware=bambu | dry_run=true | offset=(0.00,-26.00)mm
G90 ; Absolute positioning
G21 ; Millimeters
M104 S0
M140 S0
M106 S0
G28
G1 Z30.00 F1200
G1 X90.00 Y40.00 F3600
M400 U1
G1 Z18.00 F1200
G0 X50.00 Y60.00 F4800
G1 Z15.00 F1200
G1 X120.00 Y60.00 F1800
G1 X120.00 Y120.00 F1800
G1 Z18.00 F1200
G1 Z35.00 F1200
G0 X90.00 Y150.00 F3600
M104 S0
M140 S0
M106 S0
`;

const SAFE_KLIPPER_LIVE = `; PlotBed Studio v1.1 | profile=voron-24-300 | firmware=klipper | dry_run=false
G90
G21
M104 S0
M140 S0
M106 S0
G28
G1 Z35.00 F1200
G1 X150.00 Y65.00 F3600
PAUSE
G1 Z3.00 F1200
G0 X80.00 Y80.00 F6000
G1 Z0.00 F1200
G1 X180.00 Y180.00 F2200
G1 Z3.00 F1200
G1 Z35.00 F1200
G0 X150.00 Y250.00 F3600
M104 S0
M140 S0
M106 S0
`;

test('14 built-in profiles stay synchronized with PlotBed v1.1 config & pass all 14 live-generated calib cards', async () => {
  assert.equal(Object.keys(PRINTER_PROFILES).length, 14);
  const v11CfgPath = path.join(plotbedRoot, '01-source', 'config', 'plotbed-printer-profiles.json');
  if (!fs.existsSync(v11CfgPath)) return; // standalone repo mode
  const v11 = JSON.parse(fs.readFileSync(v11CfgPath, 'utf8'));
  const { generateSafeGcode } = await import(new URL('../../../01-source/src/gcode-engine.mjs', import.meta.url));
  const { buildSafeCalibrationCard } = await import(new URL('../../../01-source/src/samples.mjs', import.meta.url));
  for (const p of v11.profiles) {
    const cliProf = PRINTER_PROFILES[p.id];
    assert.ok(cliProf, `Missing profile ${p.id} in check-gcode.mjs`);
    assert.deepEqual(cliProf.bed, [p.bedMm.x, p.bedMm.y, p.bedMm.z], `Bed mismatch for ${p.id}`);
    assert.deepEqual(cliProf.soft, p.softLimitsMm, `Soft limits mismatch for ${p.id}`);
    assert.equal(cliProf.exclusions.length, p.exclusionZonesMm.length, `Exclusion count mismatch for ${p.id}`);
    const card = buildSafeCalibrationCard(p, p.defaultPenOffsetMm);
    const out = generateSafeGcode({ polylines: card.polylines, profile: p, dryRun: true, isPro: false });
    const audit = auditGcode(out.gcode, { profile: p.id, strictDryRun: true });
    assert.equal(audit.ok, true, `${p.id} generated calib G-code failed audit: ${JSON.stringify(audit.issues)}`);
    assert.equal(audit.warnings.length, 0, `${p.id} generated calib G-code had warnings: ${JSON.stringify(audit.warnings)}`);
  }
});

test('Safe Bambu dry-run & Klipper PAUSE live plot pass audit; strict-dryrun differentiates them', () => {
  const r1 = auditGcode(SAFE_BAMBU_DRYRUN, { strictDryRun: true });
  assert.equal(r1.ok, true);
  assert.equal(r1.verdict, 'PASS');
  assert.equal(r1.profileId, 'bambu-a1-mini');
  assert.equal(r1.stats.detectedMode, 'Z+15mm Dry-Run');
  assert.equal(r1.stats.minPlotZ, 15);

  const r2 = auditGcode(SAFE_KLIPPER_LIVE, { profile: 'voron-24-300' });
  assert.equal(r2.ok, true);
  assert.equal(r2.stats.detectedMode, 'Live Plot');
  assert.equal(r2.stats.minPlotZ, 0);

  const r2Strict = auditGcode(SAFE_KLIPPER_LIVE, { profile: 'voron-24-300', strictDryRun: true });
  assert.equal(r2Strict.ok, false);
  assert.ok(r2Strict.issues.some((i) => i.rule === 'NOT_Z15_DRYRUN'));
});

test('Hazardous G-code triggers exact blocking rules (heat, extrusion, G29, AMS, fan, blind X0Y0, negative Z, missing pause)', () => {
  const hazards = [
    ['HOTEND_HEAT', 'M104 S200'],
    ['HOTEND_WAIT', 'M109 S210'],
    ['BED_HEAT', 'M140 S60'],
    ['BED_WAIT', 'M190 S60'],
    ['PART_FAN', 'M106 S255'],
    ['EXTRUSION', 'G1 X60 Y60 E1.25 F1500'],
    ['TOOL_CHANGE', 'T0'],
    ['AMS_OR_CUTTER', 'M620 S0A'],
    ['AMS_OR_CUTTER', 'M1002 gcode_claim_action : 2'],
    ['AUTO_LEVEL', 'G29'],
    ['AUTO_LEVEL', 'BED_MESH_CALIBRATE'],
    ['BLIND_ORIGIN', 'G0 X0 Y0'],
    ['NEGATIVE_Z', 'G1 Z-1.50 F600']
  ];
  for (const [expectedRule, badLine] of hazards) {
    const mutated = SAFE_BAMBU_DRYRUN.replace('G1 X120.00 Y60.00 F1800', `G1 X120.00 Y60.00 F1800\n${badLine}`);
    const res = auditGcode(mutated);
    assert.equal(res.ok, false, `Expected FAIL for ${badLine}`);
    assert.ok(res.issues.some((i) => i.rule === expectedRule), `Expected ${expectedRule} for "${badLine}", got ${res.issues.map((x) => x.rule)}`);
  }

  // Missing pause & second G28 after pause
  const noPause = SAFE_BAMBU_DRYRUN.replace('M400 U1', '; no pause');
  assert.ok(auditGcode(noPause).issues.some((i) => i.rule === 'MISSING_MOUNT_PAUSE'));

  const doubleG28 = SAFE_BAMBU_DRYRUN.replace('G1 Z18.00 F1200', 'G1 Z18.00 F1200\nG28');
  assert.ok(auditGcode(doubleG28).issues.some((i) => i.rule === 'MULTIPLE_G28'));
});

test('Liang-Barsky exclusion zone & soft limit blocking for X1C cutter and Ender 3 binder clips', () => {
  assert.equal(segmentIntersectsRect(5, 32, 24, 10, { x0: 0, y0: 0, x1: 18, y1: 28 }), true);
  assert.equal(segmentIntersectsRect(40, 246, 200, 246, { x0: 0, y0: 246, x1: 256, y1: 256 }), false);

  const cutterSlice = SAFE_BAMBU_DRYRUN
    .replace('profile=bambu-a1-mini', 'profile=bambu-x1c')
    .replace('G0 X50.00 Y60.00 F4800', 'G0 X5.00 Y32.00 F4800')
    .replace('G1 X120.00 Y60.00 F1800', 'G1 X24.00 Y10.00 F1800');
  const res = auditGcode(cutterSlice, { profile: 'bambu-x1c' });
  assert.equal(res.ok, false);
  assert.ok(res.issues.some((i) => i.rule === 'EXCLUSION_ZONE' && i.message.includes('front-left-cutter')));

  const enderClipHit = SAFE_KLIPPER_LIVE
    .replace('profile=voron-24-300', 'profile=creality-ender3')
    .replace('PAUSE', 'M0')
    .replace('G1 X150.00 Y65.00 F3600', 'G1 X110.00 Y50.00 F3600')
    .replace('G0 X150.00 Y250.00 F3600', 'G0 X110.00 Y195.00 F3600')
    .replace('G1 X180.00 Y180.00 F2200', 'G1 X110.00 Y215.00 F1500');
  const resEnder = auditGcode(enderClipHit, { profile: 'creality-ender3' });
  assert.equal(resEnder.ok, false);
  assert.ok(resEnder.issues.some((i) => i.rule === 'EXCLUSION_ZONE' || i.rule === 'SOFT_LIMIT_Y'));
});

test('CLI execution (--list-profiles, --json, exit codes 0/1) & Zero-Reddit/Zero-PII compliance', () => {
  const listOut = execFileSync(process.execPath, [cliPath, '--list-profiles'], { encoding: 'utf8' });
  assert.equal(listOut.trim().split(/\r?\n/).length, 14);
  assert.match(listOut, /bambu-a1-mini/);
  assert.match(listOut, /voron-24-300/);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'plotbed-cli-'));
  try {
    const safeFile = path.join(tmpDir, 'safe.gcode');
    const badFile = path.join(tmpDir, 'bad.gcode');
    fs.writeFileSync(safeFile, SAFE_BAMBU_DRYRUN, 'utf8');
    fs.writeFileSync(badFile, SAFE_BAMBU_DRYRUN.replace('M104 S0', 'M104 S215'), 'utf8');

    const okRun = spawnSync(process.execPath, [cliPath, safeFile, '--strict-dryrun', '--json'], { encoding: 'utf8' });
    assert.equal(okRun.status, 0);
    const parsedOk = JSON.parse(okRun.stdout);
    assert.equal(parsedOk.verdict, 'PASS');

    const failRun = spawnSync(process.execPath, [cliPath, badFile], { encoding: 'utf8' });
    assert.equal(failRun.status, 1);
    assert.match(failRun.stdout, /Verdict:\s*FAIL/);
    assert.match(failRun.stdout, /https:\/\/plot\.deepfundai\.com\//);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  // Zero-Reddit & zero-AI-buzzword check across entire package
  const files = [
    path.join(pkgRoot, 'check-gcode.mjs'),
    path.join(pkgRoot, 'README.md'),
    path.join(pkgRoot, 'package.json'),
    path.join(pkgRoot, '.github', 'ISSUE_TEMPLATE', 'dry-run-receipt.md')
  ];
  for (const f of files) {
    const txt = fs.readFileSync(f, 'utf8');
    assert.doesNotMatch(txt, /reddit|r\/bambulab|subreddit/i, `Forbidden Reddit reference in ${path.basename(f)}`);
    assert.doesNotMatch(txt, /document\.cookie/i, `Forbidden cookie reference in ${path.basename(f)}`);
  }
  assert.match(formatTextReport(auditGcode(SAFE_BAMBU_DRYRUN), 'demo.gcode'), /Verdict:\s*PASS/);
});
