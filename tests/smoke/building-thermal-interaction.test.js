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
function open(beforeScripts) {
    const page=loadCalculatorPage('workflows/building-thermal.html',
        [...scripts,'engineering-diagram','building-thermal-project','building-thermal-diagram','building-thermal-inspector','building-thermal-page'].map(k=>'js/'+k+'.js'),
        beforeScripts);
    w=page.window;doc=page.document;
}
beforeEach(()=>open());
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
    expect(el('#placementStatus').textContent).toMatch(/overlaps/);expect(count()).toBe(n+2);
    expect(el('#canvas .bt-conflicting-opening')).not.toBeNull();
    click('[data-action="cancel"]');click('#objects [data-object="building"]');
    change(value('geometry','length'),2);
    expect(el('#propertyStatus').textContent).toMatch(/beyond/);expect(value('geometry','length').value).toBe('10');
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

it('preserves solved results and history on rejected drafts and exact opening edits',()=>{
    const original=el('#modelMetrics').textContent;
    click('[data-place="door"]');
    change(value('placement','x'),1);click('[data-action="place"]');
    expect(el('#placementStatus').textContent).toMatch(/overlaps South window 1/);
    expect(el('#canvas [data-object="window-1"]').classList.contains('bt-conflicting-opening')).toBe(true);
    change(value('placement','x'),10);click('[data-action="place"]');
    expect(el('#placementStatus').textContent).toMatch(/right edge of the south wall/);
    expect(value('placement','x').value).toBe('10');
    expect(el('#canvas .bt-conflicting-edge')).not.toBeNull();
    change(value('placement','x'),'');click('[data-action="place"]');
    expect(value('placement','x').value).toBe('');
    expect(value('placement','x').getAttribute('aria-invalid')).toBe('true');
    click('[data-action="cancel"]');
    expect(doc.activeElement).toBe(el('[data-place="door"]'));
    click('#objects [data-object="door-1"]');change(value('opening','x'),1);
    expect(el('#propertyStatus').textContent).toMatch(/overlaps South window 1/);
    expect(value('opening','x').value).toBe('8');
    expect(el('#modelMetrics').textContent).toBe(original);
    expect(el('#undo').disabled).toBe(true);
    expect(el('#redo').disabled).toBe(true);
});

it.each(['si','us'])('validates the displayed recovery percentage in %s',units=>{
    change(el('#units'),units);click('#objects [data-object="air"]');
    for (const percent of [0,100,70]) {
        change(value('air','recovery'),percent);
        expect(value('air','recovery').value).toBe(String(percent));
        expect(el('#propertyStatus').textContent).toBe('');
    }
    click('#solve');
    const original=el('#modelMetrics').textContent;
    for (const percent of [-1,110]) {
        change(value('air','recovery'),percent);
        expect(value('air','recovery').value).toBe('70');
        expect(el('#propertyStatus').textContent).toContain('0% to 100%');
        expect(el('#modelMetrics').textContent).toBe(original);
    }
});

it('restores browser-local display preferences independently from physical undo',()=>{
    const memory=new Map();
    const load=()=>{
        w.close();
        open(win=>Object.defineProperty(win,'localStorage',{value:{
            getItem:key=>memory.get(key)??null,
            setItem:(key,text)=>memory.set(key,text)
        }}));
    };
    load();
    change(el('#units'),'us');change(el('#view'),'east');
    expect(el('#modelStatus').textContent).toBe('Solved');
    expect(el('#undo').disabled).toBe(true);
    load();
    expect(el('#units').value).toBe('us');expect(el('#view').value).toBe('east');
    expect(el('#inspectorHeading').textContent).toBe('East wall');
    change(el('#units'),'si');change(el('#view'),'floor');load();
    expect(el('#units').value).toBe('si');expect(el('#view').value).toBe('floor');
    const key='formulaFoundry.buildingThermalStudioView';
    for (const invalid of ['{','{"orientation":"unknown","units":5}']) {
        memory.set(key,invalid);load();
        expect(el('#units').value).toBe('si');expect(el('#view').value).toBe('axon');
    }
});

it('remains operable when browser preference storage throws',()=>{
    w.close();
    open(win=>Object.defineProperty(win,'localStorage',{get(){throw Error('Storage unavailable.');}}));
    expect(el('#units').value).toBe('si');expect(el('#view').value).toBe('axon');
    change(el('#units'),'us');change(el('#view'),'east');
    expect(el('#units').value).toBe('us');expect(el('#view').value).toBe('east');
    expect(el('#modelStatus').textContent).toBe('Solved');
});
