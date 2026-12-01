import React, { useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'

const groups = [
  { id: 'dose', label: 'Dose & volume', icon: '⚕', description: 'Turn an ordered dose into a volume.', workflows: ['injection', 'cumulative'] },
  { id: 'infusion', label: 'Infusions', icon: '▣', description: 'Prepare pump, syringe, and IV-bag work.', workflows: ['directCRI', 'syringeCRI', 'dexdomitorSyringe', 'fluidBag'] },
  { id: 'mix', label: 'Mix & prepare', icon: '⚗', description: 'Dilute, reconstitute, and prepare solutions.', workflows: ['dilutedInjection', 'reconstitution', 'percentage'] },
  { id: 'electrolyte', label: 'Electrolytes', icon: '◯', description: 'Work with mEq and electrolyte preparations.', workflows: ['electrolyte'] },
  { id: 'emergency', label: 'Emergency', icon: '✚', description: 'Calculate a clinician-ordered resuscitation volume.', workflows: ['cpr'] },
]

const workflows = {
  injection: { title: 'Draw up a dose', short: 'Injection', formula: 'mL = (weight × dose) ÷ strength', group: 'dose' },
  cumulative: { title: 'Add up repeated doses', short: 'Repeated doses', formula: 'Total mL = mL per dose × number of doses', group: 'dose' },
  directCRI: { title: 'Set a pump rate', short: 'Already-mixed infusion', formula: 'mL/hr = ordered amount/hr ÷ mixed strength', group: 'infusion' },
  syringeCRI: { title: 'Mix a pump syringe', short: 'Syringe infusion', formula: 'Required strength = ordered amount/hr ÷ pump rate', group: 'infusion' },
  dexdomitorSyringe: { title: 'Prepare a Dexdomitor syringe', short: 'Dexdomitor · 1 mL/hr', formula: 'Required strength = ordered amount/hr ÷ 1 mL/hr', group: 'infusion' },
  fluidBag: { title: 'Add to an IV bag', short: 'IV-bag additive', formula: 'Stock mL = V × (target − carrier) ÷ (stock − carrier)', group: 'infusion' },
  dilutedInjection: { title: 'Dilute an ordered dose', short: 'Dose + dilution', formula: 'Final mL = total ordered amount ÷ target strength', group: 'mix' },
  reconstitution: { title: 'Mix powder medicine', short: 'Powder reconstitution', formula: 'Strength = vial amount ÷ final vial volume', group: 'mix' },
  percentage: { title: 'Dilute a solution', short: 'Solution dilution', formula: 'C₁V₁ = C₂V₂', group: 'mix' },
  electrolyte: { title: 'Measure electrolytes', short: 'Electrolyte amount', formula: 'mEq = weight × ordered mEq/kg', group: 'electrolyte' },
  cpr: { title: 'Calculate an emergency dose', short: 'Ordered resuscitation volume', formula: 'mL = (weight × ordered dose) ÷ strength', group: 'emergency' },
}

const medications = [
  'Acepromazine', 'Alfaxalone', 'Aminocaproic acid', 'Amiodarone', 'Ampicillin', 'Ampicillin–sulbactam', 'Atipamezole', 'Atropine', 'Buprenorphine', 'Butorphanol', 'Calcium gluconate', 'Cefazolin', 'Dexamethasone SP', 'Dexmedetomidine', 'Dextrose', 'Diazepam', 'Diphenhydramine', 'Dobutamine', 'Dopamine', 'Enrofloxacin', 'Epinephrine', 'Esmolol', 'Famotidine', 'Fentanyl', 'Flumazenil', 'Furosemide', 'Glycopyrrolate', 'Hydromorphone', 'Hypertonic saline', 'Ketamine', 'Levetiracetam', 'Lidocaine', 'Magnesium sulfate', 'Mannitol', 'Maropitant', 'Methadone', 'Methocarbamol', 'Metoclopramide', 'Metronidazole IV', 'Midazolam', 'Morphine', 'N-acetylcysteine', 'Naloxone', 'Norepinephrine', 'Ondansetron', 'Pantoprazole', 'Phenobarbital', 'Potassium chloride', 'Propofol', 'Regular insulin', 'Sodium bicarbonate', 'Tranexamic acid', 'Vasopressin'
]

const units = [
  { id: 'mg', label: 'mg', dimension: 'mass', factor: 1, canonical: 'mg' },
  { id: 'mcg', label: 'mcg', dimension: 'mass', factor: 0.001, canonical: 'mg' },
  { id: 'g', label: 'g', dimension: 'mass', factor: 1000, canonical: 'mg' },
  { id: 'units', label: 'units', dimension: 'units', factor: 1, canonical: 'units' },
  { id: 'mEq', label: 'mEq', dimension: 'mEq', factor: 1, canonical: 'mEq' },
]

const emptyInput = {
  dose: '', doseUnit: 'mg', time: 'hr', concentration: '', concentrationUnit: 'mg',
  targetConcentration: '', targetUnit: 'mg', finalVolume: '', pumpRate: '', runHours: '',
  stockVolume: '', fluidRate: '', carrierPerLiter: '0', vialAmount: '', count: '1',
  dilutionBasis: 'concentration', stockPercent: '', targetPercent: '', electrolyteMode: 'infusion',
}

function unit(id) { return units.find((item) => item.id === id) ?? units[0] }
function number(value, label, allowZero = false) {
  const clean = String(value ?? '').trim().replace(',', '.')
  if (!/^\d+(?:\.\d+)?$|^\.\d+$/.test(clean)) throw new Error(`Enter a positive number for ${label}.`)
  const parsed = Number(clean)
  if (!Number.isFinite(parsed) || (allowZero ? parsed < 0 : parsed <= 0)) throw new Error(`Enter a ${allowZero ? 'zero or positive' : 'positive'} number for ${label}.`)
  return parsed
}
function fmt(value) {
  if (value === 0) return '0'
  if (Math.abs(value) < 0.000001 || Math.abs(value) >= 1e10) return value.toExponential(4).replace('+', '')
  return new Intl.NumberFormat('en-US', { maximumSignificantDigits: 8, useGrouping: false }).format(value)
}
function setLine(label, value, unitLabel) { return { label, value, unit: unitLabel, display: `${fmt(value)} ${unitLabel}` } }

function calculate(workflow, input, patient, medication) {
  const weight = number(patient.weight, 'patient weight')
  if (weight > 250) throw new Error('Confirm weight: this calculator supports up to 250 kg.')
  const dose = number(input.dose, 'ordered dose')
  const doseUnit = unit(input.doseUnit)
  const total = dose * doseUnit.factor * weight
  const canonical = doseUnit.canonical
  const rate = workflows[workflow].group === 'infusion' || (workflow === 'electrolyte' && input.electrolyteMode === 'infusion')
  const hourly = total * (rate && input.time === 'min' ? 60 : 1)
  const lines = []
  const math = [`${fmt(weight)} kg × ${fmt(dose)} ${doseUnit.label}/kg = ${fmt(total)} ${canonical}${rate ? `/${input.time}` : ''}`]
  const notes = [`Use the actual ${medication} product label and the veterinarian's order.`]
  const stockValue = () => number(input.concentration, 'product strength') * unit(input.concentrationUnit).factor

  if (medication === 'Potassium chloride' && rate && dose * (input.time === 'min' ? 60 : 1) > 0.5) {
    throw new Error('Potassium chloride exceeds 0.5 mEq/kg/hr. Confirm the order. Never administer KCl as a bolus.')
  }

  if (workflow === 'percentage') {
    const volume = number(input.finalVolume, 'final volume')
    let draw; let finalStrength; let strengthLabel
    if (input.dilutionBasis === 'percentage') {
      const stock = number(input.stockPercent, 'stock percentage')
      const target = number(input.targetPercent, 'target percentage')
      if (target > stock || stock > 100) throw new Error('Target percentage must not exceed stock percentage.')
      draw = volume * target / stock
      finalStrength = target * 10
      strengthLabel = 'mg/mL'
      math.push(`${fmt(target)}% × ${fmt(volume)} mL ÷ ${fmt(stock)}% = ${fmt(draw)} mL stock`)
    } else {
      const stock = stockValue()
      const target = number(input.targetConcentration, 'target strength') * unit(input.targetUnit).factor
      if (target > stock) throw new Error('Target strength must not exceed stock strength.')
      draw = volume * target / stock
      finalStrength = target
      strengthLabel = `${unit(input.targetUnit).canonical}/mL`
      math.push(`${fmt(target)} ${strengthLabel} × ${fmt(volume)} mL ÷ ${fmt(stock)} ${unit(input.concentrationUnit).canonical}/mL = ${fmt(draw)} mL stock`)
    }
    lines.push(setLine('Stock solution', draw, 'mL'), setLine('Diluent', volume - draw, 'mL'), setLine('Final concentration', finalStrength, strengthLabel), setLine('Final volume', volume, 'mL'))
    notes.push('Percentage mode is weight/volume only and does not select a compatible diluent.')
    return { lines, math, notes }
  }

  if (workflow === 'reconstitution') {
    const amount = number(input.vialAmount, 'total medicine in vial') * unit(input.concentrationUnit).factor
    const final = number(input.finalVolume, 'final reconstituted volume')
    const strength = amount / final
    const draw = total / strength
    lines.push(setLine('Volume per dose', draw, 'mL'), setLine('Drug per dose', total, canonical), setLine('Strength after mixing', strength, `${canonical}/mL`))
    math.push(`${fmt(amount)} ${canonical} ÷ ${fmt(final)} mL final vial volume = ${fmt(strength)} ${canonical}/mL`, `${fmt(total)} ${canonical} ÷ ${fmt(strength)} ${canonical}/mL = ${fmt(draw)} mL`)
    notes.push('Use the final volume after mixing, not only the amount of diluent added.')
    return { lines, math, notes }
  }

  if (workflow === 'dilutedInjection') {
    const stock = stockValue()
    const target = number(input.targetConcentration, 'target strength') * unit(input.targetUnit).factor
    if (target > stock) throw new Error('Target strength must not exceed stock strength.')
    const final = total / target
    const draw = final * target / stock
    lines.push(setLine('Medicine to draw', draw, 'mL'), setLine('Diluent', final - draw, 'mL'), setLine('Final volume', final, 'mL'), setLine('Final concentration', target, `${unit(input.targetUnit).canonical}/mL`))
    math.push(`${fmt(total)} ${canonical} ÷ ${fmt(target)} ${canonical}/mL = ${fmt(final)} mL final volume`)
    return { lines, math, notes }
  }

  const stock = stockValue()
  if (workflow === 'injection' || workflow === 'cpr' || workflow === 'cumulative') {
    const draw = total / stock
    lines.push(setLine('Volume per dose', draw, 'mL'), setLine('Drug per dose', total, canonical), setLine('Product strength', stock, `${canonical}/mL`))
    math.push(`${fmt(total)} ${canonical} ÷ ${fmt(stock)} ${canonical}/mL = ${fmt(draw)} mL`)
    if (workflow === 'cumulative') {
      const count = number(input.count, 'number of doses')
      if (!Number.isInteger(count) || count > 1000) throw new Error('Number of doses must be a whole number from 1 to 1000.')
      lines.push(setLine('Total volume', draw * count, 'mL'), setLine('Total medicine', total * count, canonical))
      notes.push('This adds identical planned doses. It does not track doses already given or choose timing.')
    }
    if (workflow === 'cpr') notes.push('Ordered-volume arithmetic only. Confirm the current protocol, rhythm, route, formulation, and timing.')
    return { lines, math, notes }
  }

  if (workflow === 'directCRI') {
    const pump = hourly / stock
    lines.push(setLine('Pump rate', pump, 'mL/hr'), setLine('Medicine delivered', hourly, `${canonical}/hr`))
    math.push(`${fmt(hourly)} ${canonical}/hr ÷ ${fmt(stock)} ${canonical}/mL = ${fmt(pump)} mL/hr`)
    notes.push('Use the final concentration of the already-mixed solution.')
    return { lines, math, notes }
  }

  if (workflow === 'electrolyte') {
    if (input.electrolyteMode === 'infusion') lines.push(setLine('Concentrate equivalent', hourly / stock, 'mL/hr'), setLine('Electrolyte per hour', hourly, 'mEq/hr'))
    else lines.push(setLine('Volume per dose', total / stock, 'mL'), setLine('Electrolyte per dose', total, 'mEq'))
    notes.push('Concentrate equivalent is not a direct pump setting for undiluted electrolyte. Prepare as ordered.')
    return { lines, math, notes }
  }

  if (workflow === 'fluidBag') {
    const finalVolume = number(input.finalVolume, 'final bag volume')
    const flow = number(input.fluidRate, 'fluid pump rate')
    const carrier = number(input.carrierPerLiter, 'carrier concentration', true) / 1000
    const required = hourly / flow
    if (required < carrier) throw new Error('The carrier already delivers more than the ordered amount. Confirm the order.')
    if (stock <= carrier || required > stock) throw new Error('Stock strength must exceed the carrier and final required strength.')
    const draw = finalVolume * (required - carrier) / (stock - carrier)
    lines.push(setLine('Stock to add', draw, 'mL'), setLine('Remove carrier first', draw, 'mL'), setLine('Final concentration', required, `${canonical}/mL`), setLine('Fluid pump rate', flow, 'mL/hr'), setLine('Bag duration', finalVolume / flow, 'hr'))
    math.push(`${fmt(hourly)} ${canonical}/hr ÷ ${fmt(flow)} mL/hr = ${fmt(required)} ${canonical}/mL`, `Final mL × (target − carrier) ÷ (stock − carrier) = ${fmt(draw)} mL`)
    notes.push('Assumes measured final volume, equal-volume replacement, and the same active ingredient in the carrier.')
    return { lines, math, notes }
  }

  const finalVolume = number(input.finalVolume, 'final syringe volume')
  let target; let orderedPump
  if (workflow === 'dexdomitorSyringe') orderedPump = 1
  if (input.syringeBasis === 'concentration') target = number(input.targetConcentration, 'target concentration') * unit(input.targetUnit).factor
  if (input.syringeBasis === 'pumpRate' || workflow === 'dexdomitorSyringe') { orderedPump = workflow === 'dexdomitorSyringe' ? 1 : number(input.pumpRate, 'syringe pump rate'); target = hourly / orderedPump }
  if (input.syringeBasis === 'duration') { const hours = number(input.runHours, 'syringe run time'); orderedPump = finalVolume / hours; target = hourly / orderedPump }
  if (input.syringeBasis === 'stockVolume') { const stockVolume = number(input.stockVolume, 'stock medicine volume'); if (stockVolume > finalVolume) throw new Error('Stock medicine volume must not exceed final syringe volume.'); target = stock * stockVolume / finalVolume }
  if (!target || target > stock) throw new Error('Required final strength must be positive and must not exceed stock strength.')
  const draw = finalVolume * target / stock
  const pump = hourly / target
  lines.push(setLine('Stock medicine', draw, 'mL'), setLine('Diluent', finalVolume - draw, 'mL'), setLine('Final concentration', target, `${canonical}/mL`), setLine('Pump rate', pump, 'mL/hr'), setLine('Syringe duration', finalVolume / pump, 'hr'))
  math.push(`${fmt(hourly)} ${canonical}/hr ÷ ${fmt(target)} ${canonical}/mL = ${fmt(pump)} mL/hr`, `${fmt(finalVolume)} mL × ${fmt(target)} ${canonical}/mL ÷ ${fmt(stock)} ${canonical}/mL = ${fmt(draw)} mL stock`)
  if (workflow === 'dexdomitorSyringe') notes.push('Dedicated 1 mL/hr arithmetic. Confirm the exact product strength, compatible diluent, and monitoring protocol.')
  return { lines, math, notes }
}

function App() {
  const [activeWorkflow, setActiveWorkflow] = useState('injection')
  const [species, setSpecies] = useState('Dog')
  const [patient, setPatient] = useState({ weight: '' })
  const [medication, setMedication] = useState('Fentanyl')
  const [input, setInput] = useState({ ...emptyInput })
  const [confirmed, setConfirmed] = useState(false)
  const [result, setResult] = useState(null)
  const [showMath, setShowMath] = useState(true)
  const [error, setError] = useState('')
  const [libraryOpen, setLibraryOpen] = useState(false)

  const group = groups.find((item) => item.workflows.includes(activeWorkflow))
  const selected = workflows[activeWorkflow]
  const update = (key, value) => { setInput((current) => ({ ...current, [key]: value })); setResult(null); setError('') }
  const selectWorkflow = (workflow) => { setActiveWorkflow(workflow); setInput({ ...emptyInput }); setConfirmed(false); setResult(null); setError(''); }
  const calculateNow = () => {
    try { setResult(calculate(activeWorkflow, input, patient, medication)); setError('') }
    catch (caught) { setResult(null); setError(caught.message) }
  }
  const medicationOptions = useMemo(() => medications, [])

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-mark"><span className="pulse-line" aria-hidden="true">⌁</span><div><strong>Veterinary ER</strong><span>Field calculator</span></div></div>
        <div className="topbar-actions"><span className="offline-status"><i /> Offline · local only</span><button className="text-button" onClick={() => setLibraryOpen(true)}>Medication library <span>53</span></button></div>
      </header>
      <main className="workspace">
        <aside className="sidebar" aria-label="Calculation tasks">
          <div className="sidebar-heading"><span>CALCULATORS</span><small>11 tools</small></div>
          {groups.map((item) => <section className="nav-group" key={item.id}><div className={`nav-group-title ${item.id === 'emergency' ? 'danger-text' : ''}`}><span>{item.icon}</span>{item.label}</div>{item.workflows.map((workflow) => <button key={workflow} className={`nav-task ${workflow === activeWorkflow ? 'selected' : ''} ${workflow === 'cpr' ? 'danger' : ''}`} onClick={() => selectWorkflow(workflow)}><span>{workflows[workflow].short}</span><small>{workflows[workflow].title}</small></button>)}</section>)}
          <button className="help-link" onClick={() => setLibraryOpen(true)}>ⓘ Sources, terms, and safety</button>
        </aside>
        <section className="main-column">
          <div className="hero-row"><div><p className="eyebrow">{group?.label.toUpperCase()}</p><h1>{selected.title}</h1><p className="hero-copy">{selected.short}. Enter the veterinarian’s order and the actual product label.</p></div><div className="formula-chip"><span>Formula</span><strong>{selected.formula}</strong></div></div>
          <section className="patient-strip"><div className="section-label"><span className="section-icon">🐾</span><div><strong>Patient</strong><small>Used in the calculation</small></div></div><div className="segmented" role="group" aria-label="Species"><button className={species === 'Dog' ? 'active' : ''} onClick={() => setSpecies('Dog')}>Dog</button><button className={species === 'Cat' ? 'active' : ''} onClick={() => setSpecies('Cat')}>Cat</button></div><label className="inline-field"><span>Weight</span><input value={patient.weight} onChange={(event) => { setPatient({ weight: event.target.value }); setResult(null); setError('') }} inputMode="decimal" placeholder="0.0" aria-label="Patient weight in kilograms" /><b>kg</b></label></section>
          <div className="calc-grid">
            <section className="panel form-panel"><div className="panel-heading"><div className="step-number">1</div><div><h2>Enter the order</h2><p>{selected.short} · {medication}</p></div></div><div className="form-stack"><Field label="Medication"><select value={medication} onChange={(event) => { setMedication(event.target.value); setResult(null); setError('') }}>{medicationOptions.map((name) => <option key={name}>{name}</option>)}</select></Field><Field label="Ordered dose" unit={`${input.doseUnit}/kg${selected.group === 'infusion' || activeWorkflow === 'electrolyte' ? `/${input.time}` : ''}`}><input value={input.dose} onChange={(event) => update('dose', event.target.value)} inputMode="decimal" placeholder="Enter the order" /></Field><div className="field-row"><Field label="Dose unit"><select value={input.doseUnit} onChange={(event) => { update('doseUnit', event.target.value); update('concentrationUnit', event.target.value); update('targetUnit', event.target.value) }}>{(activeWorkflow === 'electrolyte' ? units.filter((item) => item.id === 'mEq') : units).map((item) => <option key={item.id}>{item.id}</option>)}</select></Field>{(selected.group === 'infusion' || activeWorkflow === 'electrolyte') && <Field label="Time basis"><select value={input.time} onChange={(event) => update('time', event.target.value)}><option value="hr">per hour</option><option value="min">per minute</option></select></Field>}</div><WorkflowFields workflow={activeWorkflow} input={input} update={update} /></div><div className="label-confirm"><input type="checkbox" checked={confirmed} onChange={(event) => { setConfirmed(event.target.checked); setResult(null) }} /><span><strong>I checked the actual product label</strong><small>Strength, units, and active ingredient basis match the order.</small></span></div><button className="calculate-button" disabled={!confirmed} onClick={calculateNow}>Calculate answer <span>→</span></button>{error && <div className="error-box" role="alert"><strong>Check the inputs</strong><span>{error}</span></div>}</section>
            <section className="panel result-panel"><div className="panel-heading result-heading"><div className="result-symbol">=</div><div><h2>Result</h2><p>Read the primary answer first.</p></div></div>{result ? <ResultCard result={result} showMath={showMath} setShowMath={setShowMath} /> : <EmptyResult />}</section>
          </div>
          <div className="safety-banner"><span className="safety-icon">✓</span><div><strong>Arithmetic only</strong><p>This tool does not choose a dose, route, compatible diluent, or administration time. Independently check the order and calculated answer before use.</p></div></div>
        </section>
      </main>
      {libraryOpen && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setLibraryOpen(false) }}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="library-title"><div className="modal-title"><div><p className="eyebrow">REFERENCE</p><h2 id="library-title">Medication library</h2></div><button className="close-button" onClick={() => setLibraryOpen(false)} aria-label="Close">×</button></div><p className="modal-copy">Use the exact product named in the veterinarian’s order. These are arithmetic tools, not prescribing recommendations.</p><div className="library-list">{medications.map((name) => <span key={name}>{name}</span>)}</div><button className="calculate-button" onClick={() => setLibraryOpen(false)}>Done</button></section></div>}
    </div>
  )
}

function Field({ label, unit: unitLabel, children }) { return <label className="field"><span>{label}</span><div className="control-wrap">{children}{unitLabel && <b>{unitLabel}</b>}</div></label> }

function WorkflowFields({ workflow, input, update }) {
  if (workflow === 'reconstitution') return <><div className="field-row"><Field label="Medicine in whole vial" unit={input.concentrationUnit}><input value={input.vialAmount} onChange={(event) => update('vialAmount', event.target.value)} inputMode="decimal" placeholder="Vial amount" /></Field><Field label="Final vial volume" unit="mL"><input value={input.finalVolume} onChange={(event) => update('finalVolume', event.target.value)} inputMode="decimal" placeholder="After mixing" /></Field></div><p className="field-note">Use the final liquid volume after mixing, not only the amount of diluent added.</p></>
  if (workflow === 'percentage') return <><div className="basis-toggle"><button className={input.dilutionBasis === 'percentage' ? 'active' : ''} onClick={() => update('dilutionBasis', 'percentage')}>% w/v</button><button className={input.dilutionBasis === 'concentration' ? 'active' : ''} onClick={() => update('dilutionBasis', 'concentration')}>Amount / mL</button></div>{input.dilutionBasis === 'percentage' ? <div className="field-row"><Field label="Stock solution" unit="% w/v"><input value={input.stockPercent} onChange={(event) => update('stockPercent', event.target.value)} inputMode="decimal" placeholder="Stronger" /></Field><Field label="Target solution" unit="% w/v"><input value={input.targetPercent} onChange={(event) => update('targetPercent', event.target.value)} inputMode="decimal" placeholder="Weaker" /></Field></div> : <div className="field-row"><Field label="Stock strength" unit={`${input.concentrationUnit}/mL`}><input value={input.concentration} onChange={(event) => update('concentration', event.target.value)} inputMode="decimal" placeholder="On label" /></Field><Field label="Target strength" unit={`${input.targetUnit}/mL`}><input value={input.targetConcentration} onChange={(event) => update('targetConcentration', event.target.value)} inputMode="decimal" placeholder="After mixing" /></Field></div>}<Field label="Final volume" unit="mL"><input value={input.finalVolume} onChange={(event) => update('finalVolume', event.target.value)} inputMode="decimal" placeholder="Total after mixing" /></Field><p className="field-note">Percent mode is weight/volume only. Confirm the same solute and compatible diluent with the protocol.</p></>
  if (workflow === 'dilutedInjection') return <><div className="field-row"><Field label="Stock strength" unit={`${input.concentrationUnit}/mL`}><input value={input.concentration} onChange={(event) => update('concentration', event.target.value)} inputMode="decimal" placeholder="On label" /></Field><Field label="Target strength" unit={`${input.targetUnit}/mL`}><input value={input.targetConcentration} onChange={(event) => update('targetConcentration', event.target.value)} inputMode="decimal" placeholder="After mixing" /></Field></div><p className="field-note">This prepares an ordered quantity; it does not select a route, rate, or diluent.</p></>
  if (workflow === 'fluidBag') return <><div className="field-row"><Field label="Stock strength" unit={`${input.concentrationUnit}/mL`}><input value={input.concentration} onChange={(event) => update('concentration', event.target.value)} inputMode="decimal" placeholder="On label" /></Field><Field label="Final bag volume" unit="mL"><input value={input.finalVolume} onChange={(event) => update('finalVolume', event.target.value)} inputMode="decimal" placeholder="Measured final" /></Field></div><div className="field-row"><Field label="Fluid pump rate" unit="mL/hr"><input value={input.fluidRate} onChange={(event) => update('fluidRate', event.target.value)} inputMode="decimal" placeholder="Ordered rate" /></Field><Field label="Carrier amount" unit={`${input.doseUnit}/L`}><input value={input.carrierPerLiter} onChange={(event) => update('carrierPerLiter', event.target.value)} inputMode="decimal" placeholder="0 if none" /></Field></div><p className="field-note">The result assumes equal-volume replacement: remove stock volume from the carrier, then add the same volume of stock.</p></>
  if (workflow === 'electrolyte') return <><Field label="Concentrate strength" unit="mEq/mL"><input value={input.concentration} onChange={(event) => update('concentration', event.target.value)} inputMode="decimal" placeholder="On label" /></Field><div className="basis-toggle"><button className={input.electrolyteMode === 'infusion' ? 'active' : ''} onClick={() => update('electrolyteMode', 'infusion')}>Infusion</button><button className={input.electrolyteMode === 'dose' ? 'active' : ''} onClick={() => update('electrolyteMode', 'dose')}>Single dose</button></div><p className="field-note">Concentrate equivalent is not a direct pump setting for undiluted electrolyte.</p></>
  if (workflow === 'directCRI') return <Field label="Strength of already-mixed medicine" unit={`${input.concentrationUnit}/mL`}><input value={input.concentration} onChange={(event) => update('concentration', event.target.value)} inputMode="decimal" placeholder="Final strength" /></Field>
  if (workflow === 'syringeCRI' || workflow === 'dexdomitorSyringe') return <><div className="field-row"><Field label="Stock strength" unit={`${input.concentrationUnit}/mL`}><input value={input.concentration} onChange={(event) => update('concentration', event.target.value)} inputMode="decimal" placeholder="On label" /></Field><Field label="Final syringe volume" unit="mL"><input value={input.finalVolume} onChange={(event) => update('finalVolume', event.target.value)} inputMode="decimal" placeholder="Total syringe" /></Field></div>{workflow === 'syringeCRI' && <><div className="basis-toggle"><button className={input.syringeBasis === 'concentration' ? 'active' : ''} onClick={() => update('syringeBasis', 'concentration')}>Final strength</button><button className={input.syringeBasis === 'pumpRate' ? 'active' : ''} onClick={() => update('syringeBasis', 'pumpRate')}>Pump rate</button><button className={input.syringeBasis === 'duration' ? 'active' : ''} onClick={() => update('syringeBasis', 'duration')}>Run time</button><button className={input.syringeBasis === 'stockVolume' ? 'active' : ''} onClick={() => update('syringeBasis', 'stockVolume')}>Stock volume</button></div>{input.syringeBasis === 'concentration' && <Field label="Target final strength" unit={`${input.targetUnit}/mL`}><input value={input.targetConcentration} onChange={(event) => update('targetConcentration', event.target.value)} inputMode="decimal" placeholder="After mixing" /></Field>}{input.syringeBasis === 'pumpRate' && <Field label="Ordered syringe pump rate" unit="mL/hr"><input value={input.pumpRate} onChange={(event) => update('pumpRate', event.target.value)} inputMode="decimal" placeholder="Ordered rate" /></Field>}{input.syringeBasis === 'duration' && <Field label="Ordered run time" unit="hr"><input value={input.runHours} onChange={(event) => update('runHours', event.target.value)} inputMode="decimal" placeholder="Hours" /></Field>}{input.syringeBasis === 'stockVolume' && <Field label="Ordered stock medicine volume" unit="mL"><input value={input.stockVolume} onChange={(event) => update('stockVolume', event.target.value)} inputMode="decimal" placeholder="Stock volume" /></Field>}</>}{workflow === 'dexdomitorSyringe' && <div className="fixed-rate"><span>Fixed clinic pump setting</span><strong>1 mL/hr</strong><small>Enter the ordered dose, actual product strength, and final syringe volume.</small></div>}</>
  return <Field label="Product strength" unit={`${input.concentrationUnit}/mL`}><input value={input.concentration} onChange={(event) => update('concentration', event.target.value)} inputMode="decimal" placeholder="Read the actual label" /></Field>
}

function ResultCard({ result, showMath, setShowMath }) { return <div className="result-content"><div className="primary-result"><span>{result.lines[0].label}</span><strong>{result.lines[0].display}</strong></div><div className="result-lines">{result.lines.slice(1).map((line) => <div className="result-line" key={line.label}><span>{line.label}</span><strong>{line.display}</strong></div>)}</div><div className="result-notes">{result.notes.map((note) => <p key={note}>ⓘ {note}</p>)}</div><button className="math-toggle" onClick={() => setShowMath((value) => !value)}><span>Show the math</span><b>{showMath ? '−' : '+'}</b></button>{showMath && <div className="math-block">{result.math.map((line) => <code key={line}>{line}</code>)}</div>}</div> }
function EmptyResult() { return <div className="empty-result"><div className="empty-icon">=</div><h3>Your answer will appear here</h3><p>Enter the order, confirm the actual product label, then calculate.</p><div className="check-list"><span>✓ Units stay visible</span><span>✓ Math can be reviewed</span><span>✓ No dose is chosen automatically</span></div></div> }

createRoot(document.getElementById('root')).render(<App />)
