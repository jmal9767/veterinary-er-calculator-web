# Veterinary ER Calculator Web

A dark, touch-friendly web companion for the Veterinary ER Calculator. It organizes common emergency-medicine calculation workflows into clear task groups and shows the inputs, result, and calculation math together.

## Run locally

```bash
npm install
npm run dev
```

Create a production build with:

```bash
npm run build
```

## Scope and safety

This project is an educational and workflow companion. It does not diagnose patients, choose drug doses, replace a veterinarian's judgment, or validate a drug order against a current product label. Always verify the selected protocol, concentration, route, units, and calculated result before use.

The calculation engine is intentionally explicit: patient weight, ordered dose, concentration, fluid volume, and rate are entered by the user. The app does not silently select a dose or drug concentration.

## Included workflows

- Dose and volume: injection dose, cumulative dose, CRI dose
- Infusions: direct CRI, syringe CRI, Dexdomitor syringe, fluid bag
- Mix and prepare: diluted injection, reconstitution, percentage conversion
- Electrolytes: sodium and potassium replacement planning
- Emergency: CPR timer and cycle planning

The companion mirrors the native SwiftUI app's field-first design language while remaining responsive on desktop and mobile browsers.
