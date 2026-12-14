import { describe, it, expect } from 'vitest';
import { newHampshireWorkshop, thermalContext } from '../fixtures/building-thermal.js';

const ctx = thermalContext(), M = ctx.BuildingThermalModel, U = ctx.BuildingThermalUnits;
const near = (actual, expected) => {
    expect(Number.isFinite(actual)).toBe(true);
    expect(Math.abs(actual - expected)).toBeLessThanOrEqual(1e-9 + Math.abs(expected) * 1e-9);
};
const workshop = () => M.example();
const change = fn => { const m = workshop(); fn(m); return m; };
describe('independently evaluated rectangular workshop', () => {
    const r = M.solve(workshop());
    for (const [key, expected] of Object.entries({ footprint: 80, volume: 200, grossWalls: 90, openingArea: 14, opaqueWalls: 76, envelopeArea: 250 }))
        it(key, () => near(r.geometry[key], expected));
    for (const [key, expected] of Object.entries({wall: 838.23529411765, window: 576, door: 120, roof: 480, floor: 240}))
        it(key + ' transmission', () => near(r.groups[key], expected));
    for (const [key, expected] of Object.entries({transmission: 2254.23529411765, air: 1155.75, heating: 3409.98529411765,
        net: 3409.98529411765, intensity: 42.62481617647, inward: 0, gain: 0}))
        it(key, () => near(r[key], expected));
    it('air and constant-condition energy', () => {
        near(r.streams[0].flow, 1/36); near(r.streams[0].watts, 1005); near(r.streams[1].watts, 150.75);
        near(r.energy/3600000, 81.8396470588); near(U.fromSI(r.net, 'power', 'us'), 11635.3527904);
        near(r.components.reduce((a, c) => a+c.area, 0), 250);
    });
    it('200 mm upgrade', () => {
        const b = M.solve(M.example('upgrade'));
        near(b.assemblies.south.r, 5.22); near(b.groups.wall, 436.7816091954);
        near(b.heating, 3008.5316091954); near(r.heating-b.heating, 401.4536849222);
        near(100*(1-b.heating/r.heating), 11.7728861064);
    });
    it('parallel paths with a continuous gypsum layer and two films', () => {
        const a = M.solve(M.example('framing')).assemblies.south;
        near(a.paths[0].r, 2.72); near(a.paths[1].r, 79/75); near(a.u, 575/1264); near(a.r, 1264/575);
        near((a.u*2.72-1)*100, 23.7341772152);
        expect(a.paths[0].innerSurface).toBeGreaterThan(a.paths[1].innerSurface);
    });
    it('direct resistance, ordered film and layer interface temperatures', () => {
        const a = workshop().assemblies[0];
        const p = M.solveAssembly(a, 300, 272.8).paths[0];
        near(p.flux, 10); near(p.materialR, 2.55); near(p.innerSurface, 298.7);
        near(p.profile[0].temperature, 298.2); near(p.outerSurface, 273.2);
        near(p.profile[1].percent, 250/2.72);
        const roof = r.components.find(c=>c.id==='roof');
        near(roof.r, 5); near(roof.componentR, 1/16);
        near(ctx.computeInsulation({layers: [{resistance:5}]}).transmittance, roof.u);
        near(ctx.computeWallHeatTransfer({area:80,resistance:5,inside:293.15,outside:263.15,duration:3600}).heatRate,roof.watts);
    });
    it('US area resistance, U-factor, thickness and absolute temperature conversions', () => {
        near(U.toSI(1,'r','us'), .1761101836823); near(U.toSI(1,'u','us'), 5.6782633411);
        near(U.toSI(68,'temperature','us'), 293.15); near(U.toSI(4,'thickness','us'), .1016);
        near(U.fromSI(1005,'cp','us'), 0.2400401261106);
    });
});
describe('geometry, boundaries, gains and air-exchange accounting', () => {
    it('allows touching and a fully glazed opaque area of zero', () => {
        const m = M.example('empty'), o = workshop().openings[0];
        m.openings = [0, 5].map((x,i)=>({...o, id:'pane-'+i, x, sill:0, width:5, height:2.5}));
        const wall = M.solve(m).components.find(c=>c.id==='south');
        expect([wall.area,wall.watts,wall.componentR]).toEqual([0,0,null]);
    });
    it('propagates adiabatic wall to its openings and preserves material U', () => {
        const r = M.solve(change(m=>{m.surfaces[0].boundary='adiabatic';}));
        for (const id of ['south', 'window-1','door-1']) {
            const c = r.components.find(c=>c.id===id);
            expect([c.watts,c.h,c.delta]).toEqual([0,0,null]); expect(c.u).toBeGreaterThan(0);
        }
    });
    it('all zero, heating-only energy and mixed sign accounting', () => {
        const m = change(m=>{m.outdoor=m.indoor; m.surfaces[5].temperature=m.indoor;});
        let r = M.solve(m); near(r.net,0); expect(r.components.every(c=>c.outwardPercent===null)).toBe(true);
        m.outdoor += 30; r=M.solve(m); near(r.heating,0); expect(r.gain).toBeGreaterThan(0); near(r.delivered,0); expect(r.energy).toBeLessThan(0);
        m.surfaces[5].temperature -= 10; r=M.solve(m); near(r.outward,240); near(r.net,r.outward-r.inward);
        near(r.components.find(c=>c.id==='floor').outwardPercent,100);
    });
    it('total outdoor-air estimate replaces separate streams', () => {
        const m=change(m=>Object.assign(m.air,{mode:'total',basis:'flow',rate:160/3600,ventilation:0,recovery:0}));
        const r=M.solve(m); expect(r.streams).toHaveLength(1); near(r.air,1608);
    });
    it.each([[0,603],[.75,150.75],[1,0]])('mechanical recovery %s', (recovery, expected)=>{
        const r=M.solve(change(m=>Object.assign(m.air,{recovery,basis:'flow',rate:100/3600})));
        near(r.streams[0].watts,1005); near(r.streams[1].watts,expected);
    });
    it('zero flow, duration, shared and independently assigned assembly', ()=>{
        const m=change(m=>{Object.assign(m.air,{rate:0,ventilation:0}); m.period.duration=0; m.surfaces[0].assembly='floor-assembly';});
        const r=M.solve(m); near(r.air,0); near(r.energy,0); near(r.assemblies.south.r,1/.3); near(r.assemblies.north.r,2.72);
    });
    it.each([['cop',3],['efficiency',.8]])('purchased energy using %s',(supply,performance)=>{
        const r=M.solve(change(m=>Object.assign(m.period,{supply,performance}))); near(r.purchased,r.delivered/performance);
    });
    it('user criteria can fail or be unavailable on valid models', ()=>{
        const m=change(m=>{m.period.duration=null; Object.assign(m.requirements,{heating:3000,wallR:2,energy:0});});
        const r=M.solve(m); expect(r.energy).toBeNull();
        expect(r.requirements.map(c=>c.status)).toEqual(['Not met','Met','Unavailable']);
        near(r.requirements[0].margin,-409.98529411765);
    });
});
describe('rejection before use', ()=>{
    const invalid = [
        ['geometry change',m=>m.geometry.length=5], ['overlap',m=>m.openings[0].x=4], ['unknown parent',m=>m.openings[0].wall='roof'],
        ['duplicate identifier',m=>m.openings[0].id='gypsum'], ['assembly reference',m=>m.surfaces[0].assembly='absent'],
        ['wrong version',m=>m.version=2], ['unsupported boundary',m=>m.surfaces[0].boundary='ground'],
        ['temperature',m=>m.indoor=NaN], ['dimensions',m=>m.geometry.length=Infinity],
        ['overflow',m=>m.geometry.length=1e308], ['double layer basis',m=>m.assemblies[0].insideLayers[0].resistance=2],
        ['empty conductivity',m=>m.assemblies[0].insideLayers[0].conductivity=null], ['negative layer',m=>m.assemblies[0].insideLayers[0].thickness=-.01],
        ['bad opening U',m=>m.openings[0].u=0], ['fraction sum',m=>m.assemblies[0].paths[0].fraction=.9],
        ['negative fraction',m=>m.assemblies[0].paths[0].fraction=-1], ['negative flow',m=>m.air.rate=-1],
        ['invalid recovery',m=>m.air.recovery=1.2], ['ambiguous total',m=>m.air.mode='total'],
        ['air basis',m=>m.air.basis='ach50'], ['negative duration',m=>m.period.duration=-1],
        ['invalid efficiency',m=>Object.assign(m.period,{supply:'efficiency',performance:2})],
        ['invalid COP',m=>Object.assign(m.period,{supply:'cop',performance:0})]
    ];
    it.each(invalid)('%s',(_,fn)=>expect(()=>M.solve(change(fn))).toThrow());
});

it('accepts coincident decimal edges but rejects a measurable overlap', () => {
    const m=M.example('empty'), o=workshop().openings[0];
    m.geometry.length=.5;
    m.openings=[{...o,id:'first',x:.1,width:.2},{...o,id:'second',x:.3,width:.2}];
    expect(M.solve(m).geometry.openingArea).toBeCloseTo(.6,12);
    m.openings[1].x-=1e-8;
    expect(()=>M.solve(m)).toThrow(/overlaps/);
});

it('distinguishes physical envelope area from active transmission area', () => {
    const m=workshop();
    m.surfaces[0].boundary='adiabatic';
    const g=M.solve(m).geometry;
    near(g.envelopeArea,250);
    near(g.transmittingArea,225);
});

it('validates finite results even for reusable assemblies awaiting assignment', () => {
    const m=workshop();
    m.surfaces.forEach(s=>s.assembly='wall-assembly');
    m.assemblies[2].paths[0].layers[0].resistance=Number.MIN_VALUE;
    expect(()=>M.solve(m)).toThrow(/finite/);
});

it('new projects start with explicit reference constructions and no outdoor-air or period demand assumed', () => {
    const m=M.example('empty');
    expect(m.openings).toHaveLength(0);
    const r=M.solve(m);
    expect(r.air).toBe(0);
    expect(r.energy).toBeNull();
});

it('treats floating-point equality as zero design margin', () => {
    const m=workshop();
    m.requirements.wallR=2.72;
    expect(M.solve(m).requirements[0]).toMatchObject({status:'Met',margin:0});
    m.requirements.wallR+=1e-9;
    expect(M.solve(m).requirements[0].status).toBe('Not met');
});

describe('independent New Hampshire workshop UAT', () => {
    const base=newHampshireWorkshop(ctx), baseline=M.solve(base);
    const us=(value,key)=>U.fromSI(value,key,'us');
    const load=value=>us(value,'power');
    // Full-precision known answers come from building-thermal-reference.py.
    it('accounts for all areas, volume, envelope and independent outdoor air streams', () => {
        for (const [key,expected] of Object.entries({footprint:1200,grossWalls:1400,openingArea:213,opaqueWalls:1187}))
            near(us(baseline.geometry[key],'area'),expected);
        near(us(baseline.geometry.volume,'volume'),12000);
        for (const [kind,expected] of [['door',165],['window',48]])
            near(us(baseline.components.filter(c=>c.kind===kind).reduce((sum,c)=>sum+c.area,0),'area'),expected);
        for (const [kind,expected] of Object.entries({door:4364.25,window:792,wall:4352.3333333333,roof:2200,floor:2400}))
            near(load(baseline.groups[kind]),expected);
        near(us(baseline.streams[0].flow,'flow'),100);
        near(load(baseline.streams[0].watts),5934.1453496929);
        near(load(baseline.streams[1].watts),712.0974419631);
        near(load(baseline.heating),20754.8261249893);
        near(baseline.heating/1000,6.082639103689);
    });
    it('verifies independently altered infiltration and shared wall resistance', () => {
        const dry=structuredClone(base), insulated=structuredClone(base);
        dry.air.rate*=.5;
        insulated.assemblies.find(a=>a.id==='wall-assembly').paths[0].layers[0].resistance=U.toSI(25,'r','us');
        near(load(M.solve(dry).heating),17787.7534501429);
        near(load(M.solve(insulated).heating),19013.8927916560);
    });
    it('weights complete parallel paths by U in an independently assigned west wall', () => {
        const m=structuredClone(base), west=m.assemblies.find(a=>a.id==='wall-assembly');
        const local={...west,id:'west-local',paths:[20,5].map((r,i)=>({id:'test-path-'+i,name:'Path '+i,fraction:i===0?.75:.25,
            layers:[M.directLayer('test-layer-'+i,'Complete path',U.toSI(r,'r','us'))]}))};
        m.assemblies.push(local); m.surfaces.find(s=>s.id==='west').assembly=local.id;
        const solution=M.solve(m);
        near(us(solution.assemblies.west.u,'u'),.0875);
        near(us(solution.assemblies.west.r,'r'),80/7);
        near(load(solution.components.find(c=>c.id==='west').watts),1443.75);
        near(load(solution.heating),21098.5761249893);
    });
});
