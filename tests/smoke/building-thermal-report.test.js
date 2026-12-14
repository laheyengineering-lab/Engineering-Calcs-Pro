import { readFileSync } from 'node:fs';
import { afterAll,expect,it } from 'vitest';
import { loadCore } from '../helpers/browser-test-utils.js';
import { newHampshireWorkshop, scripts } from '../fixtures/building-thermal.js';

const {document,window:w}=loadCore([...scripts,'engineering-diagram','calculator-diagrams','diagram-renderers-loads','diagram-renderers-fasteners',
    'diagram-renderers-structural','beam-section-properties','beam-deflection-diagram','expansion-diagrams','report-builder','building-thermal-project',
    'building-thermal-diagram','building-thermal-report-diagram','building-thermal-analysis','building-thermal-report'].map(k=>'js/'+k+'.js'));
afterAll(()=>w.close());
it('preserves an immutable report with numerical assembly and opening schedules, a chart and two static figures',()=>{
    const e=w.BuildingThermalProject.editor('framing'), api=w.FormulaFoundryReport, R=w.BuildingThermalReport;
    e.duplicate();e.edit(m=>{m.requirements.heating=3000;});e.solve();
    const saved=api.addSnapshot(R.snapshot(e.project,'us'));
    expect(saved.ok,saved.error).toBe(true);expect(saved.entry.tables).toHaveLength(5);
    expect(JSON.stringify(saved.entry)).toMatch(/Not met/);
    const legacy=JSON.parse(readFileSync('tests/fixtures/project-report-before-graphics-2.json','utf8'));
    legacy.entries.push(saved.entry);
    const parsed=api.parseProjectJSON(JSON.stringify(legacy));
    expect(parsed.ok,parsed.error).toBe(true);
    const entry=parsed.project.entries.at(-1);
    expect(entry.chart.points.at(-1).x).toBe(24);
    for(const g of [entry.diagram,entry.diagram.companion]){
        const svg=w.FormulaFoundryCalculatorDiagrams.render(document,g.id,g.model);
        expect(svg.outerHTML).not.toMatch(/NaN|Infinity|data-object|bt-selected|tabindex/);
    }
    const old=JSON.stringify(api.store.load().entries);
    e.edit(m=>{m.air.rate=0;});expect(R.snapshot(e.project)).toBeNull();
    expect(JSON.stringify(api.store.load().entries)).toBe(old);
    legacy.entries.at(-1).diagram.model.rectangles[0][2]=999;
    expect(api.parseProjectJSON(JSON.stringify(legacy)).ok).toBe(false);
});

it('captures total outdoor air with its own governing equation and basis',()=>{
    const e=w.BuildingThermalProject.editor('workshop');
    e.edit(m=>Object.assign(m.air,{mode:'total',basis:'flow',rate:160/3600,ventilation:0,recovery:0}));
    e.solve();
    const saved=w.BuildingThermalReport.snapshot(e.project);
    expect(saved.equations.join(' ')).toContain('V_{total}');
    expect(saved.inputs.find(i=>i.label==='Total outdoor-air input').value).toBe(160);
    expect(saved.outputs.find(i=>i.label==='Total outdoor air').value).toBe(1608);
});

it('captures current surface traceability without publishing an inactive stale solution',()=>{
    const P=w.BuildingThermalProject, U=w.BuildingThermalUnits, report=w.BuildingThermalReport, api=w.FormulaFoundryReport;
    const e=P.editor('empty');
    e.edit(m=>Object.assign(m,newHampshireWorkshop(w)));e.solve();
    const baseline=e.active().id;
    e.duplicate();e.rename('West improvement');
    e.edit(m=>{
        const local=P.duplicateAssembly(m,m.surfaces.find(s=>s.id==='west'));
        local.paths[0].layers[0].resistance=U.toSI(20,'r','us');
    });e.solve();
    e.activate(baseline);e.duplicate();e.rename('Stale study');e.solve();
    e.edit(m=>{m.air.rate*=.5;});
    e.activate(baseline);
    const saved=api.addSnapshot(report.snapshot(e.project,'us'));
    expect(saved.ok,saved.error).toBe(true);
    const rows=saved.entry.tables.at(-1).rows;
    const get=(config,key)=>rows.find(([name,label])=>name===config&&label===key)?.[2];
    expect(get('Baseline (baseline)','West wall construction')).toMatch(/R 15 /);
    expect(get('West improvement','West wall construction')).toMatch(/This surface only.*R 20 .*Assignment changed/);
    expect(get('West improvement','Heating change vs baseline')).toMatch(/-275 BTU\/h/);
    expect(get('Stale study','Calculation')).toBe('Needs solve · edited');
    for (const key of ['Preliminary heating','Heating change vs baseline','Transmission','Air exchange'])
        expect(get('Stale study',key)).toBe('—');
    expect(get('Stale study','West wall construction')).toContain('R and U pending solve');
    const frozen=JSON.stringify(saved.entry.tables);
    e.edit(m=>{m.assemblies[0].paths[0].layers[0].resistance=U.toSI(25,'r','us');});e.solve();
    const roundTrip=api.parseProjectJSON(JSON.stringify(api.store.load()));
    expect(roundTrip.ok,roundTrip.error).toBe(true);
    expect(JSON.stringify(roundTrip.project.entries.at(-1).tables)).toBe(frozen);
});
