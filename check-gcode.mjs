#!/usr/bin/env node
/**
 * plotbed-gcode-check — Zero-dependency offline G-code safety auditor for 3D printer pen plotting.
 * MIT License — Copyright (c) 2026 DeepFundAI / PlotBed Studio (https://plot.deepfundai.com/)
 */
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

export const VERSION = '1.0.0';

export const PRINTER_PROFILES = Object.freeze({
  'bambu-a1-mini': {
    name: 'Bambu Lab A1 Mini', firmware: 'bambu', pause: ['M400 U1'], bed: [180, 180, 180],
    soft: { minX: 4, maxX: 176, minY: 4, maxY: 172, minZ: 0, maxZ: 170 },
    exclusions: [
      { id: 'cutter-left-edge', reason: 'Left filament cutter trigger zone', x0: 0, y0: 0, x1: 12, y1: 24 },
      { id: 'rear-wiper-margin', reason: 'Rear nozzle wiper clearance', x0: 0, y0: 172, x1: 180, y1: 180 }
    ]
  },
  'bambu-a1': {
    name: 'Bambu Lab A1', firmware: 'bambu', pause: ['M400 U1'], bed: [256, 256, 256],
    soft: { minX: 4, maxX: 252, minY: 4, maxY: 246, minZ: 0, maxZ: 246 },
    exclusions: [
      { id: 'front-left-cutter', reason: '18x28mm filament cutter exclusion zone', x0: 0, y0: 0, x1: 18, y1: 28 },
      { id: 'rear-wiper-margin', reason: 'Rear wiper & purge clearance band', x0: 0, y0: 246, x1: 256, y1: 256 }
    ]
  },
  'bambu-p1p': {
    name: 'Bambu Lab P1P', firmware: 'bambu', pause: ['M400 U1'], bed: [256, 256, 256],
    soft: { minX: 4, maxX: 252, minY: 4, maxY: 246, minZ: 0, maxZ: 246 },
    exclusions: [
      { id: 'front-left-cutter', reason: '18x28mm front-left cutter zone', x0: 0, y0: 0, x1: 18, y1: 28 },
      { id: 'rear-poop-chute', reason: 'Rear purge chute & wiper strip', x0: 0, y0: 246, x1: 256, y1: 256 }
    ]
  },
  'bambu-p1s': {
    name: 'Bambu Lab P1S', firmware: 'bambu', pause: ['M400 U1'], bed: [256, 256, 256],
    soft: { minX: 4, maxX: 252, minY: 4, maxY: 246, minZ: 0, maxZ: 246 },
    exclusions: [
      { id: 'front-left-cutter', reason: '18x28mm front-left cutter zone', x0: 0, y0: 0, x1: 18, y1: 28 },
      { id: 'rear-poop-chute', reason: 'Rear purge chute & wiper strip', x0: 0, y0: 246, x1: 256, y1: 256 }
    ]
  },
  'bambu-x1c': {
    name: 'Bambu Lab X1 Carbon (X1C)', firmware: 'bambu', pause: ['M400 U1'], bed: [256, 256, 256],
    soft: { minX: 4, maxX: 252, minY: 4, maxY: 246, minZ: 0, maxZ: 246 },
    exclusions: [
      { id: 'front-left-cutter', reason: '18x28mm front-left cutter zone', x0: 0, y0: 0, x1: 18, y1: 28 },
      { id: 'rear-poop-chute', reason: 'Rear purge chute & wiper strip', x0: 0, y0: 246, x1: 256, y1: 256 },
      { id: 'front-lidar-strip', reason: 'Front LiDAR calibration strip', x0: 18, y0: 0, x1: 256, y1: 10 }
    ]
  },
  'prusa-mk4': {
    name: 'Prusa MK4 / MK4S', firmware: 'prusa', pause: ['M601'], bed: [250, 210, 220],
    soft: { minX: 4, maxX: 246, minY: 6, maxY: 206, minZ: 0, maxZ: 210 },
    exclusions: [
      { id: 'front-purge-line', reason: 'Front sheet edge / clip margin', x0: 0, y0: 0, x1: 250, y1: 6 }
    ]
  },
  'prusa-mini': {
    name: 'Prusa MINI / MINI+', firmware: 'prusa', pause: ['M601'], bed: [180, 180, 180],
    soft: { minX: 4, maxX: 176, minY: 6, maxY: 176, minZ: 0, maxZ: 170 },
    exclusions: [
      { id: 'front-edge-margin', reason: 'Front bed sheet & clip margin', x0: 0, y0: 0, x1: 180, y1: 6 }
    ]
  },
  'creality-ender3': {
    name: 'Creality Ender 3 / Pro / V2', firmware: 'marlin', pause: ['M0'], bed: [220, 220, 250],
    soft: { minX: 8, maxX: 212, minY: 10, maxY: 210, minZ: 0, maxZ: 240 },
    exclusions: [
      { id: 'front-binder-clips', reason: 'Front glass-bed binder clip strip', x0: 0, y0: 0, x1: 220, y1: 10 },
      { id: 'rear-binder-clips', reason: 'Rear glass-bed binder clip strip', x0: 0, y0: 210, x1: 220, y1: 220 }
    ]
  },
  'creality-k1-k1c': {
    name: 'Creality K1 / K1C (Klipper)', firmware: 'klipper', pause: ['PAUSE'], bed: [220, 220, 250],
    soft: { minX: 5, maxX: 215, minY: 5, maxY: 210, minZ: 0, maxZ: 240 },
    exclusions: [
      { id: 'front-door-margin', reason: 'Front door & plate handle clearance', x0: 0, y0: 0, x1: 220, y1: 5 },
      { id: 'rear-nozzle-wiper', reason: 'Rear silicone wiper & cable chain', x0: 0, y0: 210, x1: 220, y1: 220 }
    ]
  },
  'creality-ender3-v3-se-ke': {
    name: 'Creality Ender 3 V3 SE / KE', firmware: 'marlin/klipper', pause: ['M0', 'PAUSE'], bed: [220, 220, 240],
    soft: { minX: 6, maxX: 214, minY: 6, maxY: 214, minZ: 0, maxZ: 230 },
    exclusions: [
      { id: 'front-bed-edge', reason: 'Front PEI tab & edge margin', x0: 0, y0: 0, x1: 220, y1: 6 },
      { id: 'rear-cable-relief', reason: 'Rear heated-bed strain relief', x0: 0, y0: 214, x1: 220, y1: 220 }
    ]
  },
  'elegoo-neptune4': {
    name: 'Elegoo Neptune 4 / 4 Pro (Klipper)', firmware: 'klipper', pause: ['PAUSE'], bed: [225, 225, 265],
    soft: { minX: 6, maxX: 219, minY: 6, maxY: 219, minZ: 0, maxZ: 255 },
    exclusions: [
      { id: 'front-pei-tab', reason: 'Front magnetic PEI grab tab', x0: 0, y0: 0, x1: 225, y1: 6 },
      { id: 'rear-aux-fan', reason: 'Rear auxiliary cooling fan bar', x0: 0, y0: 219, x1: 225, y1: 225 }
    ]
  },
  'prusa-core-one': {
    name: 'Prusa CORE One', firmware: 'prusa', pause: ['M601'], bed: [250, 220, 270],
    soft: { minX: 5, maxX: 245, minY: 6, maxY: 214, minZ: 0, maxZ: 260 },
    exclusions: [
      { id: 'front-door-edge', reason: 'Front enclosure door & sheet edge', x0: 0, y0: 0, x1: 250, y1: 6 },
      { id: 'rear-chamber-vent', reason: 'Rear gantry & chamber vent strip', x0: 0, y0: 214, x1: 250, y1: 220 }
    ]
  },
  'voron-24-300': {
    name: 'Voron 2.4 (300mm · Klipper)', firmware: 'klipper', pause: ['PAUSE'], bed: [300, 300, 280],
    soft: { minX: 8, maxX: 292, minY: 8, maxY: 286, minZ: 0, maxZ: 270 },
    exclusions: [
      { id: 'front-doors-margin', reason: 'Front bed tab & door clearance', x0: 0, y0: 0, x1: 300, y1: 8 },
      { id: 'rear-z-endstop-wipe', reason: 'Rear nozzle brush / Z-endstop / probe dock', x0: 0, y0: 286, x1: 300, y1: 300 }
    ]
  },
  'custom-bed': {
    name: 'Custom 3D Printer Bed', firmware: 'generic', pause: ['M0', 'M400 U1', 'M601', 'PAUSE'], bed: [220, 220, 220],
    soft: { minX: 6, maxX: 214, minY: 6, maxY: 214, minZ: 0, maxZ: 210 },
    exclusions: []
  }
});

const HAZARD_RULES = [
  { id: 'HOTEND_HEAT', severity: 'FAIL', rx: /\bM10[49]\s+S(?!0(?:\.0+)?\b)/i, msg: 'Non-zero hotend heating detected (risk of melting pen/paper)' },
  { id: 'HOTEND_WAIT', severity: 'FAIL', rx: /\bM109\b/i, msg: 'M109 hotend temperature wait command detected' },
  { id: 'BED_HEAT', severity: 'FAIL', rx: /\bM1[49]0\s+S(?!0(?:\.0+)?\b)/i, msg: 'Non-zero heated bed command detected (warps paper/tape)' },
  { id: 'BED_WAIT', severity: 'FAIL', rx: /\bM190\b/i, msg: 'M190 bed temperature wait command detected' },
  { id: 'PART_FAN', severity: 'FAIL', rx: /\bM106\s+S(?!0(?:\.0+)?\b)/i, msg: 'Non-zero part cooling fan M106 (can lift/blow paper)' },
  { id: 'EXTRUSION', severity: 'FAIL', rx: /(?:^|\s)E[-+]?\d/i, msg: 'Extrusion axis token (E) detected in pen-plot G-code' },
  { id: 'TOOL_CHANGE', severity: 'FAIL', rx: /\bT\d+\b/i, msg: 'Tool/filament change command (Tn) detected' },
  { id: 'AMS_OR_CUTTER', severity: 'FAIL', rx: /\b(?:M62[01]|M1002)\b/i, msg: 'Bambu AMS / cutter / calibration macro (M620/M621/M1002) detected' },
  { id: 'AUTO_LEVEL', severity: 'FAIL', rx: /\b(?:G29|G34|BED_MESH_CALIBRATE|QUAD_GANTRY_LEVEL|Z_TILT_ADJUST)\b/i, msg: 'Auto bed leveling / gantry probing macro (crashes mounted pen)' },
  { id: 'BLIND_ORIGIN', severity: 'FAIL', rx: /\bG0?1?\s+X0(?:\.0+)?\s+Y0(?:\.0+)?\b/i, msg: 'Blind return to X0 Y0 (risk of hitting cutter/clips)' }
];

const PAUSE_RX = /^(M400\s+U1|M601|M0|M1|M25|PAUSE)\b/i;

export function segmentIntersectsRect(x1, y1, x2, y2, r) {
  const eps = 1e-6;
  const rx0 = r.x0 + eps, ry0 = r.y0 + eps, rx1 = r.x1 - eps, ry1 = r.y1 - eps;
  if (rx0 >= rx1 || ry0 >= ry1) return false;
  let t0 = 0, t1 = 1;
  const dx = x2 - x1, dy = y2 - y1;
  const checks = [[-dx, x1 - rx0], [dx, rx1 - x1], [-dy, y1 - ry0], [dy, ry1 - y1]];
  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-12) {
      if (q < 0) return false;
    } else {
      const t = q / p;
      if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; }
      else { if (t < t0) return false; if (t < t1) t1 = t; }
    }
  }
  return t0 <= t1;
}

export function auditGcode(gcodeText, opts = {}) {
  const rawLines = String(gcodeText ?? '').split(/\r?\n/);
  const issues = [];
  const warnings = [];
  let detectedProfileId = null;

  for (let i = 0; i < Math.min(rawLines.length, 10); i++) {
    const m = rawLines[i].match(/\bprofile=([a-z0-9-]+)/i);
    if (m && PRINTER_PROFILES[m[1]]) { detectedProfileId = m[1]; break; }
  }

  const profileId = opts.profile || detectedProfileId || null;
  if (opts.profile && !PRINTER_PROFILES[opts.profile]) {
    throw new Error(`Unknown profile "${opts.profile}". Run with --list-profiles to see all 14 profiles.`);
  }
  const profile = profileId ? PRINTER_PROFILES[profileId] : null;

  const codeLines = [];
  for (let idx = 0; idx < rawLines.length; idx++) {
    const stripped = rawLines[idx].replace(/;.*$/, '').trim();
    if (!stripped) continue;
    codeLines.push({ lineNo: idx + 1, cmd: stripped });
  }

  if (codeLines.length === 0) {
    issues.push({ rule: 'EMPTY_FILE', line: 1, cmd: '', message: 'No executable G-code commands found.' });
  }

  let hasM104Zero = false, hasM140Zero = false;
  let g28Lines = [], pauseLines = [], zClearBeforePause = false;
  let relativeMode = false;
  let curX = null, curY = null, curZ = null;
  let minPlotZ = Infinity, maxPlotZ = -Infinity;
  let motionCount = 0;
  let firstMotionAfterPause = null;
  let lastMotionIdx = -1;
  const motionHistory = [];

  for (let ci = 0; ci < codeLines.length; ci++) {
    const { lineNo, cmd } = codeLines[ci];

    for (const rule of HAZARD_RULES) {
      if (rule.rx.test(cmd)) {
        issues.push({ rule: rule.id, line: lineNo, cmd, message: rule.msg });
      }
    }

    if (/\bM104\s+S0(?:\.0+)?\b/i.test(cmd)) hasM104Zero = true;
    if (/\bM140\s+S0(?:\.0+)?\b/i.test(cmd)) hasM140Zero = true;
    if (/^G90\b/i.test(cmd)) relativeMode = false;
    if (/^G91\b/i.test(cmd)) relativeMode = true;
    if (/^G28\b/i.test(cmd)) {
      g28Lines.push({ lineNo, ci, cmd });
      curX = null; curY = null; curZ = null;
    }

    const pauseMatch = cmd.match(PAUSE_RX);
    if (pauseMatch) {
      pauseLines.push({ lineNo, ci, cmd: pauseMatch[1].toUpperCase() });
      continue;
    }

    if (/^G0*[01]\b/i.test(cmd)) {
      const mx = cmd.match(/\bX([-+]?\d+(?:\.\d+)?)/i);
      const my = cmd.match(/\bY([-+]?\d+(?:\.\d+)?)/i);
      const mz = cmd.match(/\bZ([-+]?\d+(?:\.\d+)?)/i);
      if (!mx && !my && !mz) continue;
      motionCount++;
      lastMotionIdx = ci;

      const prevX = curX, prevY = curY;
      const nx = mx ? (relativeMode && curX !== null ? curX + parseFloat(mx[1]) : parseFloat(mx[1])) : curX;
      const ny = my ? (relativeMode && curY !== null ? curY + parseFloat(my[1]) : parseFloat(my[1])) : curY;
      const nz = mz ? (relativeMode && curZ !== null ? curZ + parseFloat(mz[1]) : parseFloat(mz[1])) : curZ;

      if (mz && !Number.isFinite(nz)) {
        issues.push({ rule: 'INVALID_Z', line: lineNo, cmd, message: 'Non-finite Z coordinate.' });
      } else if (mz) {
        if (nz < -1e-4) {
          issues.push({ rule: 'NEGATIVE_Z', line: lineNo, cmd, message: `Negative Z (${nz.toFixed(2)}mm) risks crashing pen/nozzle into bed.` });
        }
        if (pauseLines.length === 0 && g28Lines.length > 0 && nz >= 30.0 - 1e-4) {
          zClearBeforePause = true;
        }
        if (pauseLines.length > 0) {
          if (nz < minPlotZ) minPlotZ = nz;
          if (nz > maxPlotZ) maxPlotZ = nz;
        }
      }

      if (pauseLines.length > 0 && !firstMotionAfterPause) {
        firstMotionAfterPause = { lineNo, cmd, hasZ: Boolean(mz), hasXY: Boolean(mx || my), z: nz };
      }

      if (profile) {
        const s = profile.soft;
        if (nx !== null && (nx < s.minX - 1e-3 || nx > s.maxX + 1e-3)) {
          issues.push({ rule: 'SOFT_LIMIT_X', line: lineNo, cmd, message: `X=${nx.toFixed(2)}mm outside ${profileId} soft limit [${s.minX}..${s.maxX}]` });
        }
        if (ny !== null && (ny < s.minY - 1e-3 || ny > s.maxY + 1e-3)) {
          issues.push({ rule: 'SOFT_LIMIT_Y', line: lineNo, cmd, message: `Y=${ny.toFixed(2)}mm outside ${profileId} soft limit [${s.minY}..${s.maxY}]` });
        }
        if (nz !== null && (nz < s.minZ - 1e-3 || nz > s.maxZ + 1e-3)) {
          issues.push({ rule: 'SOFT_LIMIT_Z', line: lineNo, cmd, message: `Z=${nz.toFixed(2)}mm outside ${profileId} soft limit [${s.minZ}..${s.maxZ}]` });
        }
        if (prevX !== null && prevY !== null && nx !== null && ny !== null && (mx || my)) {
          for (const z of profile.exclusions) {
            if (segmentIntersectsRect(prevX, prevY, nx, ny, z)) {
              issues.push({
                rule: 'EXCLUSION_ZONE', line: lineNo, cmd,
                message: `Segment (${prevX.toFixed(1)},${prevY.toFixed(1)})->(${nx.toFixed(1)},${ny.toFixed(1)}) enters ${profileId} exclusion "${z.id}" (${z.reason})`
              });
            }
          }
        }
      }

      motionHistory.push({ lineNo, ci, cmd, hasX: Boolean(mx), hasY: Boolean(my), hasZ: Boolean(mz), x: nx, y: ny, z: nz });
      curX = nx; curY = ny; curZ = nz;
    }
  }

  // Two-stage homing & pause checks
  if (!hasM104Zero || !hasM140Zero) {
    warnings.push({ rule: 'NO_EXPLICIT_ZERO_HEAT', message: 'Missing explicit M104 S0 and/or M140 S0 hard-lock at header.' });
  }
  if (g28Lines.length === 0) {
    issues.push({ rule: 'MISSING_G28', line: 1, cmd: '', message: 'Missing G28 empty-head homing before plot.' });
  } else if (g28Lines.length > 1) {
    issues.push({ rule: 'MULTIPLE_G28', line: g28Lines[1].lineNo, cmd: g28Lines[1].cmd, message: 'Multiple G28 homing commands detected (second G28 crashes mounted pen).' });
  }
  if (pauseLines.length === 0) {
    issues.push({ rule: 'MISSING_MOUNT_PAUSE', line: 1, cmd: '', message: 'Missing two-stage pen-mount pause (M400 U1 / M601 / M0 / PAUSE) after G28.' });
  } else {
    const firstPause = pauseLines[0];
    if (g28Lines.length > 0 && g28Lines[0].ci > firstPause.ci) {
      issues.push({ rule: 'G28_AFTER_PAUSE', line: g28Lines[0].lineNo, cmd: g28Lines[0].cmd, message: 'G28 occurs AFTER pause (pen already mounted — crash hazard).' });
    }
    if (!zClearBeforePause) {
      issues.push({ rule: 'NO_Z30_CLEARANCE', line: firstPause.lineNo, cmd: firstPause.cmd, message: 'No Z >= 30mm clearance lift detected between G28 and pen-mount pause.' });
    }
    if (profile && !profile.pause.includes(firstPause.cmd)) {
      warnings.push({ rule: 'PAUSE_FIRMWARE_MISMATCH', message: `Found pause "${firstPause.cmd}" but ${profileId} expects ${profile.pause.join(' or ')}.` });
    }
    if (!firstMotionAfterPause || !firstMotionAfterPause.hasZ || firstMotionAfterPause.hasXY) {
      issues.push({
        rule: 'NO_POST_PAUSE_Z_REASSERT',
        line: firstMotionAfterPause?.lineNo || firstPause.lineNo,
        cmd: firstMotionAfterPause?.cmd || '',
        message: 'First motion after pause must be an explicit Z-only re-assert before XY travel.'
      });
    }
  }

  // Safe park vertical lift check (last XY move must be preceded by vertical Z lift >= 30mm or zDraw+20)
  if (motionHistory.length >= 2) {
    const lastMove = motionHistory[motionHistory.length - 1];
    const prevMove = motionHistory[motionHistory.length - 2];
    if ((lastMove.hasX || lastMove.hasY) && (!prevMove.hasZ || prevMove.z === null || prevMove.z < 20)) {
      warnings.push({ rule: 'LOW_PARK_LIFT', message: `Final XY move at line ${lastMove.lineNo} lacks a high vertical Z lift (>=20mm) immediately before parking.` });
    }
  }

  const isDryRunZ15 = Number.isFinite(minPlotZ) && minPlotZ >= 15.0 - 1e-3;
  if (opts.strictDryRun && !isDryRunZ15) {
    issues.push({
      rule: 'NOT_Z15_DRYRUN',
      line: firstMotionAfterPause?.lineNo || 1,
      cmd: '',
      message: `Strict dry-run requires all post-pause Z >= 15.00mm (observed minPlotZ=${Number.isFinite(minPlotZ) ? minPlotZ.toFixed(2) : 'none'}mm).`
    });
  }

  return {
    ok: issues.length === 0,
    verdict: issues.length === 0 ? 'PASS' : 'FAIL',
    profileId,
    profileName: profile?.name || 'Generic (no profile bounds)',
    stats: {
      totalLines: rawLines.length,
      codeLines: codeLines.length,
      motionMoves: motionCount,
      g28Count: g28Lines.length,
      pauseCommands: pauseLines.map((p) => p.cmd),
      minPlotZ: Number.isFinite(minPlotZ) ? Number(minPlotZ.toFixed(2)) : null,
      maxPlotZ: Number.isFinite(maxPlotZ) ? Number(maxPlotZ.toFixed(2)) : null,
      detectedMode: Number.isFinite(minPlotZ) ? (isDryRunZ15 ? 'Z+15mm Dry-Run' : 'Live Plot') : 'Unknown'
    },
    issues,
    warnings
  };
}

export function formatTextReport(res, fileLabel) {
  const bar = '='.repeat(66);
  const out = [
    bar,
    `PlotBed G-code Safety Audit v${VERSION}  |  Verdict: ${res.verdict}`,
    bar,
    `File     : ${fileLabel}`,
    `Profile  : ${res.profileName}${res.profileId ? ` (${res.profileId})` : ''}`,
    `Mode     : ${res.stats.detectedMode} (minPlotZ=${res.stats.minPlotZ ?? 'n/a'}mm, maxPlotZ=${res.stats.maxPlotZ ?? 'n/a'}mm)`,
    `Homing   : G28 x${res.stats.g28Count} | Pause: ${res.stats.pauseCommands.join(', ') || 'NONE'} | Motions: ${res.stats.motionMoves}`,
    `Findings : ${res.issues.length} blocking issue(s), ${res.warnings.length} warning(s)`
  ];
  if (res.issues.length > 0) {
    out.push('', 'BLOCKING HAZARDS (DO NOT RUN ON PRINTER):');
    for (const iss of res.issues.slice(0, 20)) {
      out.push(`  [FAIL] Line ${iss.line} (${iss.rule}): ${iss.message}${iss.cmd ? `  >> ${iss.cmd}` : ''}`);
    }
    if (res.issues.length > 20) out.push(`  ... and ${res.issues.length - 20} more issue(s).`);
  }
  if (res.warnings.length > 0) {
    out.push('', 'WARNINGS:');
    for (const w of res.warnings) out.push(`  [WARN] (${w.rule}): ${w.message}`);
  }
  out.push(
    '',
    res.ok
      ? 'SAFE TO DRY-RUN: Always verify clearances with Z+15mm in mid-air first.'
      : 'FIX TIP: Generate verified 0-heat, 2-stage crash-safe pen-plotter G-code offline -> https://plot.deepfundai.com/',
    'Workbench: https://plot.deepfundai.com/ (100% browser local · zero cookies · free Z+15mm dry-run)',
    bar
  );
  return out.join('\n');
}

function runCli(argv) {
  const args = argv.slice(2);
  if (args.length === 0 || args.includes('-h') || args.includes('--help')) {
    console.log([
      `plotbed-gcode-check v${VERSION} — Offline 3D Printer Pen-Plotter G-code Safety Auditor`,
      '',
      'Usage:',
      '  node check-gcode.mjs <file.gcode|-> [--profile <id>] [--strict-dryrun] [--json]',
      '  node check-gcode.mjs --list-profiles',
      '',
      'Generate safe 0-heat 2-stage pen-plotter G-code offline: https://plot.deepfundai.com/'
    ].join('\n'));
    process.exit(0);
  }
  if (args.includes('-v') || args.includes('--version')) { console.log(VERSION); process.exit(0); }
  if (args.includes('--list-profiles')) {
    for (const [id, p] of Object.entries(PRINTER_PROFILES)) {
      console.log(`${id.padEnd(26)} ${p.name.padEnd(34)} ${p.bed.join('x')}mm  pause=${p.pause.join('/')}  zones=${p.exclusions.length}`);
    }
    process.exit(0);
  }

  let fileArg = null, profile = null, jsonOut = false, strictDryRun = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--profile' || a === '-p') { profile = args[++i]; }
    else if (a === '--json') { jsonOut = true; }
    else if (a === '--strict-dryrun') { strictDryRun = true; }
    else if (!fileArg) { fileArg = a; }
  }
  if (!fileArg) { console.error('Error: missing input .gcode file path.'); process.exit(2); }

  try {
    const text = fileArg === '-' ? fs.readFileSync(0, 'utf8') : fs.readFileSync(fileArg, 'utf8');
    const res = auditGcode(text, { profile, strictDryRun });
    console.log(jsonOut ? JSON.stringify(res, null, 2) : formatTextReport(res, fileArg));
    process.exit(res.ok ? 0 : 1);
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(2);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCli(process.argv);
}
