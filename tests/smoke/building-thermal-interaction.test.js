import { afterEach, beforeEach, expect, it } from 'vitest';
import { loadCalculatorPage } from '../helpers/browser-test-utils.js';
import { scripts } from '../fixtures/building-thermal.js';

let w,doc;
const el=s=>doc.querySelector(s);
const click=s=>el(s).click();
const value=(scope,key)=>el('[data-scope="'+scope+'"][data-key="'+key+'"]');
function change(input,val,commit=true) {
    input.value=val;
    input.dispatchEvent(new w.Event('input',{bubbles:true}));
    if(commit) input.dispatchEvent(new w.Event('change',{bubbles:true}));
}
beforeEach(()=>{
    const page=loadCalculatorPage('workflows/building-thermal.html',
        [...scripts,'engineering-diagram','building-thermal-project','building-thermal-diagram','building-thermal-inspector','building-thermal-page'].map(k=>'js/'+k+'.js'));
    w=page.window;doc=page.document;
});
afterEach(()=>w.close());
it('selects schematic surfaces and commits pending edits before switching',()=>{
    el('#canvas [data-object="east"]').dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
    expect(el('#inspectorHeading').textContent).toBe('East wall');
    change(value('surface','name'),'East bay',false);
    click('#objects [data-object="floor"]');
    expect(el('#objects [data-object="east"]').textContent).toBe('East bay');
    expect(el('#view').value).toBe('floor');
    expect(el('#modelStatus').textContent).toContain('revised');
    click('#undo'); expect(el('#objects [data-object="east"]').textContent).toBe('East wall');
    click('#redo'); expect(el('#objects [data-object="east"]').textContent).toBe('East bay');
});
it('places repeated openings, rejects intersections and keeps the original geometry after invalid resize',()=>{
    click('#objects [data-object="west"]'); click('[data-place="window"]');
    const count=()=>doc.querySelectorAll('#objects [data-object]').length;
    const n=count();click('[data-action="place"]'); click('[data-action="place"]');
    expect(count()).toBe(n+2);
    change(value('placement','x'),0);click('[data-action="place"]');
    expect(el('#feedback').textContent).toMatch(/overlaps/);expect(count()).toBe(n+2);
    click('[data-action="cancel"]');click('#objects [data-object="building"]');
    change(value('geometry','length'),2);
    expect(el('#feedback').textContent).toMatch(/beyond/);expect(value('geometry','length').value).toBe('10');
});
it('selects and reorders layers, isolates an assembly and edits a parallel path',()=>{
    expect(el('#assemblyBody').textContent).toMatch(/Shared edits affect South wall, East wall/);
    click('[data-action="local"]');
    expect(el('#assemblyBody').textContent).toMatch(/Assigned to South wall/);
    click('[data-action="add-layer"]');
    change(value('layer','name'),'Board');
    click('[data-action="up-layer"]');
    expect(el('.bt-layer-list button').textContent).toContain('Board');
    click('[data-action="remove-layer"]');
    click('[data-action="add-path"]');
    expect(value('path','fraction').value).toBe('15');
    change(value('layer','conductivity'),'.12');
    expect(el('#assemblyBody').textContent).toContain('2.19826');
    change(el('#units'),'us'); expect(el('#modelStatus').textContent).toMatch(/revised/);
    click('#solve');change(el('#units'),'si'); expect(el('#modelStatus').textContent).toBe('Solved');
    click('#objects [data-object="east"]');
    expect(el('#assemblyBody').textContent).toContain('2.72');
});

it('keeps native field undo and cancels temporary placement without a physical edit',()=>{
    click('[data-place="door"]');
    change(value('placement','x'),5);
    doc.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
    expect(el('#placement').hidden).toBe(true);
    expect(el('#undo').disabled).toBe(true);
    click('#objects [data-object="building"]');change(value('geometry','length'),11);
    value('geometry','width').dispatchEvent(new w.KeyboardEvent('keydown',{key:'z',ctrlKey:true,bubbles:true}));
    expect(value('geometry','length').value).toBe('11');
    el('#objects button').dispatchEvent(new w.KeyboardEvent('keydown',{key:'z',ctrlKey:true,bubbles:true}));
    expect(value('geometry','length').value).toBe('10');
});
it('converts outdoor-air accounting once, preserves physical flow, and restores independent streams on undo',()=>{
    click('#objects [data-object="air"]');
    change(value('air','basis'),'flow'); expect(value('air','rate').value).toBe('100');
    change(value('air','mode'),'total');expect(value('air','rate').value).toBe('160');
    expect(value('air','ventilation')).toBeNull();expect(value('air','recovery')).toBeNull();
    click('#undo');expect(value('air','ventilation').value).toBe('60');
    expect(value('air','recovery').value).toBe('75');
});
