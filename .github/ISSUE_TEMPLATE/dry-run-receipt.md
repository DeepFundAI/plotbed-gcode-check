---
name: Zero-PII Z+15mm Dry-Run Receipt
about: Share an anonymous Z+15mm air dry-run result for your 3D printer model to help verify pen-holder clearances.
title: "[Dry-Run] <Printer Model> — PASS/FAIL"
labels: ["dry-run-receipt"]
---

<!--
PRIVACY NOTICE: Do NOT include your real name, email, home address, printer serial number,
cloud account ID, or private artwork filenames.
-->

### 1. Paste Your PlotBed Studio Zero-PII Dry-Run Receipt
*(Click **"Copy Dry-Run Receipt"** in https://plot.deepfundai.com/ and paste directly below.)*

```markdown
(Paste your Zero-PII Dry-Run Safety Receipt here)
```

### 2. Optional: `plotbed-gcode-check` CLI Audit Summary
*(If you scanned your `.gcode` locally with `node check-gcode.mjs file.gcode --profile <id>`, paste the summary lines here.)*

```text
Verdict: PASS / FAIL
Profile:
Min Plot Z:
```

### 3. Hardware Check (After Running Z+15mm in Mid-Air)
- [ ] Empty-head `G28` homed cleanly with **no pen mounted**
- [ ] Printer lifted to `Z >= 30mm` and paused cleanly (`M400 U1` / `M601` / `M0` / `PAUSE`)
- [ ] Pen holder cleared bed clips, cutter arm, LiDAR strip, and enclosure door
- [ ] End-of-plot vertical Z lift executed before final park move

### 4. Pen Mount / Offset Notes (Optional, Zero PII)
- **Open-source holder link or mount side** (front / left / right):
- **Measured pen offset** (`dx`, `dy` in mm, if adjusted):
- **Any clearance issue observed** (e.g. door interference, pause resume quirk):
