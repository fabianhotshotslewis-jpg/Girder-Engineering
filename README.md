# GIRDER — Construction Engineering

Structural and site engineering calculations for construction projects. One design code per project (ACI 318 / ASCE 7, BS 8110, or Eurocode 2), chosen from the contract or the project location and locked once calculations are saved.

- `index.html` — the whole app (built from `src/` with `python3 src/build.py`)
- `desktop/` — Windows app (Electron). It updates itself from `index.html` on the main branch.
- `.github/workflows/` — Windows build (tag `v*`) and Android APK build (tag `apk-*`)

GIRDER is a calculation aid. Final designs must be signed off by a registered engineer.
