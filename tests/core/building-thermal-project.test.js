import { describe,it,expect } from 'vitest';
import { thermalContext } from '../fixtures/building-thermal.js';

const ctx=thermalContext('building-thermal-project','building-thermal-analysis'),P=ctx.BuildingThermalProject,A=ctx.BuildingThermalAnalysis;
describe('independent thermal projects',()=>{
    it('round trips eight configurations and recalculates solved entries',()=>{
        const e=P.editor('workshop'),original=e.active(),copy=JSON.stringify(original.model);
        for(let i=1;i<=7;i++){e.duplicate();e.rename('Design '+i);e.edit(m=>{m.geometry.height+=i;});if(i%2===1)e.solve();}
        expect(()=>e.duplicate()).toThrow(/eight/);expect(JSON.stringify(original.model)).toBe(copy);
        e.baseline();const text=P.serialize(e.project),p=P.parse(text);
        expect(text).not.toMatch(/"result"|"units"|"selected"/);
        expect(p.configurations.map(c=>c.result?.net)).toEqual(e.project.configurations.map(c=>c.result?.net));
        expect(p.baselineId).toBe(e.active().id);expect(()=>e.remove()).toThrow(/baseline/);
        e.activate(original.id);e.remove();expect(e.project.configurations.length).toBe(7);
    });
    it('rejects invalid transactions atomically and keeps exactly 50 undo steps',()=>{
        const e=P.editor('workshop');const solved=e.active().result;
        expect(()=>e.edit(m=>{m.geometry.length=3;})).toThrow(/beyond/);
        expect(e.active().result).toBe(solved);expect(e.canUndo).toBe(false);
        for(let i=0;i<55;i++)e.edit(m=>{m.indoor+=.1;});
        for(let i=0;i<50;i++)expect(e.undo()).toBe(true);
        expect(e.undo()).toBe(false);e.redo();expect(e.active().result).toBeNull();
        e.duplicate();expect(e.canUndo||e.canRedo).toBe(false);
    });
    it('rejects malformed imports before modifying any prior state',()=>{
        const e=P.editor('workshop');const old=e.project;
        const edits=[x=>x.schemaVersion=8,x=>x.project.activeId='absent',x=>x.project.configurations.push(x.project.configurations[0]),
            x=>x.project.configurations[0].result={net:1},x=>x.project.configurations[0].model.openings[0].u=-1,
            x=>x.project.configurations[0].model.openings[0].width=99,x=>x.project.configurations[0].model.openings[0].x=4,
            x=>x.project.configurations[0].model.assemblies[0].paths[0].fraction=.7,x=>x.project.configurations[0].model.air.recovery=null];
        for(const fn of edits){const data=JSON.parse(P.serialize(old));fn(data);expect(()=>e.restore(JSON.stringify(data))).toThrow();expect(e.project).toBe(old);}
        for(const text of ['{','x'.repeat(P.MAX_BYTES+1),'あ'.repeat(P.MAX_BYTES/2)]) expect(()=>e.restore(text)).toThrow();
        e.restore(P.serialize(old));expect(e.canUndo).toBe(false);
    });
    it('requires equivalent boundary conditions and a nonzero baseline for relative comparisons',()=>{
        const e=P.editor('workshop');e.edit(m=>{m.indoor=240;});e.solve();e.duplicate();e.edit(m=>{m.indoor=290;});e.solve();
        const t=A.comparison(e.project,'si');
        expect(t.rows.find(r=>r[0]==='Design conditions').at(-1)).toBe('Different conditions');
        expect(t.rows.find(r=>r[0]==='Heating change vs baseline').at(-1)).not.toContain('%');
        e.loadExample('upgrade');expect(e.active().result.heating).toBeCloseTo(3008.531609,6);expect(e.canUndo).toBe(false);
    });
});
describe('sensitivity through complete independent solves',()=>{
    const m=ctx.BuildingThermalModel.example();
    it('changes exactly one shared layer and documents invalid samples',()=>{
        const before=JSON.stringify(m),rows=A.study(m,{kind:'thickness',start:0,end:.2,count:3,surfaceId:'south',layerId:'insulation'});
        expect(rows[0].error).toMatch(/thickness/); expect(rows[1].heating).toBeCloseTo(3409.985294,6);
        expect(rows[2].r).toBeCloseTo(5.22);expect(rows[2].heating).toBeCloseTo(3008.531609,6);
        expect(rows[2].component).toBeCloseTo(17*30/5.22);expect(JSON.stringify(m)).toBe(before);
    });
    it.each([['ach',1/3600],['flow',200/3600]])('keeps mechanical outdoor air fixed during a %s study',(basis,end)=>{
        const model=P.clone(m);model.air.basis=basis;
        const rows=A.study(model,{kind:'infiltration',start:0,end,count:3});
        expect(rows.map(r=>r.infiltration)).toEqual([0,1005,2010]);expect(rows[2].air).toBeCloseTo(2160.75,6);
        expect(rows[1].heating).toBeCloseTo(3409.985294,6);
    });
    it('rejects an invalid range and total-air infiltration study',()=>{
        expect(()=>A.study(m,{kind:'thickness',start:2,end:1,count:2})).toThrow(/range/);
        const total=P.clone(m);Object.assign(total.air,{mode:'total',ventilation:0,recovery:0});
        expect(()=>A.study(total,{kind:'infiltration',start:0,end:1,count:2})).toThrow(/separate/);
    });
});
