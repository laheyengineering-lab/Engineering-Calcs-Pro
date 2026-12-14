import { createContext, runInContext } from 'node:vm';
import { readFileSync } from 'node:fs';

export const scripts = ['engineering-units', 'fluid-thermal-calculations', 'building-thermal-model', 'building-thermal-units'];
export function thermalContext(...extra) {
    const ctx = createContext({ Blob });
    ctx.window = ctx;
    for (const name of [...scripts, ...extra]) runInContext(readFileSync('js/' + name + '.js', 'utf8'), ctx);
    return ctx;
}

export function newHampshireWorkshop({BuildingThermalModel: M, BuildingThermalUnits: U}) {
    const inputs=JSON.parse(readFileSync(new URL('./building-thermal-new-hampshire.json',import.meta.url),'utf8'));
    const m=M.example('empty'), si=(value,quantity)=>U.toSI(value,quantity,'us');
    for (const key of Object.keys(m.geometry)) m.geometry[key]=si(inputs.geometry[key],'length');
    for (const key of ['indoor','outdoor']) m[key]=si(inputs.temperature[key],'temperature');
    Object.assign(m.surfaces.find(s=>s.id==='floor'),{boundary:'specified',temperature:si(inputs.temperature.floor,'temperature')});
    for (const [name,resistance] of Object.entries(inputs.resistance)) {
        const assembly=m.assemblies.find(a=>a.id===name+'-assembly');
        Object.assign(assembly,{insideFilm:0,outsideFilm:0,insideLayers:[]});
        assembly.paths[0].layers=[M.directLayer(name+'-complete-r','Complete assembly with films',si(resistance,'r'),'Independent UAT')];
    }
    m.openings=inputs.openings.map(o=>({...o,id:o.name.toLowerCase().replace(' ','-'),width:si(o.width,'length'),
        height:si(o.height,'length'),x:si(o.x,'length'),sill:si(o.sill,'length'),u:si(o.u,'u'),source:'Independent UAT',notes:''}));
    const a=inputs.air;
    Object.assign(m.air,{rate:si(a.infiltration,'ach'),ventilation:si(a.ventilation,'flow'),recovery:si(a.recovery,'percent'),
        density:a.density,specificHeat:a.specificHeat});
    return m;
}
