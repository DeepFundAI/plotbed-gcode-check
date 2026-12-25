# `plotbed-gcode-check`

Zero-dependency offline **G-code safety auditor** for 3D printer pen plotting (MIT License).

Scan any `.gcode` file locally before putting it on an SD card or sending it to Bambu Studio / PrusaSlicer / Mainsail / Fluidd / OctoPrint — catch hidden hotend heat, bed heat, extruder `E` moves, `G29`/`BED_MESH_CALIBRATE`, Bambu AMS/cutter macros, negative `Z` bed crashes, missing two-stage pen-mount pauses, and exclusion-zone collisions.

> Need crash-safe, zero-heat, two-stage pen plotter G-code generated directly in your browser (100% local, zero cookies, free full-bed `Z+15mm` dry-run & A6 live plot)?
> Open **[PlotBed Studio](https://plot.deepfundai.com/)**.

---

## Quick Start (Zero Dependencies · Node 18+)

```bash
# 1) Audit any G-code file (generic zero-heat / zero-extrusion / 2-stage homing audit)
node check-gcode.mjs my-plot.gcode

# 2) Audit with hardware soft-limits & Liang-Barsky exclusion-zone collision checks
node check-gcode.mjs my-plot.gcode --profile bambu-a1-mini

# 3) Enforce Z+15mm air dry-run safety (fails if any post-pause Z < 15.0 mm)
node check-gcode.mjs my-plot.gcode --profile bambu-x1c --strict-dryrun

# 4) Machine-readable JSON output for CI or scripts
node check-gcode.mjs my-plot.gcode --profile voron-24-300 --json

# 5) List all 14 built-in printer safety profiles
node check-gcode.mjs --list-profiles
```

Exit codes: `0` = **PASS**, `1` = **FAIL (hazard found)**, `2` = CLI/file error.

---

## What It Catches

| Check | Blocked Pattern / Condition | Why It Matters |
| :--- | :--- | :--- |
| **Zero Hotend Heat** | `M104 S>0`, `M109` | Prevents melting plastic pen mounts and scorching paper |
| **Zero Bed Heat** | `M140 S>0`, `M190` | Prevents curling paper or loosening painter's tape |
| **Zero Extrusion** | Any `E` token on motion/reset lines | Stops accidental filament extrusion or stepper grinding |
| **Zero AMS / Tool Change** | `T0..Tn`, `M620`, `M621`, `M1002` | Prevents Bambu cutter arm / purge chute crashes |
| **Zero Auto-Leveling** | `G29`, `G34`, `BED_MESH_CALIBRATE`, `QUAD_GANTRY_LEVEL` | Prevents driving a mounted pen tip into the build plate |
| **Zero Part Fan** | `M106 S>0` | Prevents lifting lightweight paper or envelopes mid-plot |
| **Two-Stage Homing** | Single `G28` → `Z >= 30mm` → Pause (`M400 U1`/`M601`/`M0`/`PAUSE`) → explicit `Z` re-assert | Homes empty toolhead first so pen never crashes during homing |
| **Z Safety & Safe Park** | Blocks `Z < 0`; verifies vertical `Z` lift before park; blocks blind `G0/G1 X0 Y0` | Prevents bed gouging and dragging pen across clips/cutter |
| **Profile Exclusion Zones** | Liang-Barsky segment check against printer `softLimits` & `exclusionZones` | Catches diagonal travel/draw strokes slicing through cutter, LiDAR, or binder clips |

---

## 14-Printer Safety Matrix (`plotbed-profiles/1.1`)

| Profile ID | Printer Model | Bed (mm) | Pause Cmd | Default Pen Offset `(dx, dy)` | Exclusion / Keep-Out Zones |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `bambu-a1-mini` | Bambu Lab A1 Mini | 180×180×180 | `M400 U1` | `(0, -26)` | Left cutter `[0..12, 0..24]`, rear wiper `Y:172..180` |
| `bambu-a1` | Bambu Lab A1 | 256×256×256 | `M400 U1` | `(0, -28)` | Front-left cutter `[0..18, 0..28]`, rear wiper `Y:246..256` |
| `bambu-p1p` | Bambu Lab P1P | 256×256×256 | `M400 U1` | `(0, -32)` | Front-left cutter `[0..18, 0..28]`, rear chute `Y:246..256` |
| `bambu-p1s` | Bambu Lab P1S | 256×256×256 | `M400 U1` | `(0, -32)` | Front-left cutter `[0..18, 0..28]`, rear chute `Y:246..256` |
| `bambu-x1c` | Bambu Lab X1 Carbon | 256×256×256 | `M400 U1` | `(0, -34)` | Cutter `[0..18, 0..28]`, LiDAR `[18..256, 0..10]`, rear chute |
| `prusa-mk4` | Prusa MK4 / MK4S | 250×210×220 | `M601` | `(+35, 0)` | Front sheet / clip strip `Y:0..6` |
| `prusa-mini` | Prusa MINI / MINI+ | 180×180×180 | `M601` | `(+30, 0)` | Front sheet / clip margin `Y:0..6` |
| `prusa-core-one` | Prusa CORE One | 250×220×270 | `M601` | `(+34, 0)` | Front door `Y:0..6`, rear vent `Y:214..220` |
| `creality-ender3` | Ender 3 / Pro / V2 | 220×220×250 | `M0` | `(-38, -12)` | Front clips `Y:0..10`, rear clips `Y:210..220` |
| `creality-ender3-v3-se-ke` | Ender 3 V3 SE / KE | 220×220×240 | `M0` / `PAUSE` | `(-34, -10)` | Front PEI tab `Y:0..6`, rear cable `Y:214..220` |
| `creality-k1-k1c` | Creality K1 / K1C | 220×220×250 | `PAUSE` | `(0, -32)` | Front door `Y:0..5`, rear wiper `Y:210..220` |
| `elegoo-neptune4` | Elegoo Neptune 4 / Pro | 225×225×265 | `PAUSE` | `(-36, -14)` | Front PEI tab `Y:0..6`, rear aux fan `Y:219..225` |
| `voron-24-300` | Voron 2.4 (300mm) | 300×300×280 | `PAUSE` | `(0, -36)` | Front door `Y:0..8`, rear brush/probe dock `Y:286..300` |
| `custom-bed` | Custom 3D Printer | 220×220×220 | Any | `(0, 0)` | User-defined soft limits `[6..214, 6..214]` |

---

## 3-Step `Z+15mm` Air Dry-Run Workflow

1. **Generate & Audit**: Open [PlotBed Studio](https://plot.deepfundai.com/), select your printer, click **1-Click Calib Z+15mm**, and optionally verify the downloaded `.gcode` locally:
   ```bash
   node check-gcode.mjs plotbed-bambu-a1-mini-calib-dryrun-z15.gcode --profile bambu-a1-mini --strict-dryrun
   ```
2. **Two-Stage Empty-Head Homing**: Start the print **with NO pen mounted**. The printer runs `G28`, lifts to `Z30`, moves to the front mount point, and pauses (`M400 U1` / `M601` / `M0` / `PAUSE`). Clip your pen holder onto the toolhead and resume.
3. **Verify Mid-Air Clearance & Share Receipt**: Confirm the pen tip traces the calibration card 15 mm above the build plate without touching clips, cutter arm, LiDAR strip, or enclosure doors. Click **Copy Dry-Run Receipt** in PlotBed Studio and open a [Zero-PII Dry-Run Receipt issue](.github/ISSUE_TEMPLATE/dry-run-receipt.md) to help calibrate community presets.

---

## Support & Disclaimer

- Support: `support@deepfundai.com`
- Independent open-source tool under the MIT License; not affiliated with or endorsed by Bambu Lab, Prusa Research, Creality, Elegoo, or Voron Design.
