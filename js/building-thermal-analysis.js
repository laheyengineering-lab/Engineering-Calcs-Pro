(function (root) {
    "use strict";
    const M=root.BuildingThermalModel, P=root.BuildingThermalProject, U=root.BuildingThermalUnits;
    function study(m, spec) {
        const {kind,start,end,count,surfaceId,layerId}=spec;
        if (![start,end].every(Number.isFinite) || end<=start || !Number.isInteger(count) || count<2 || count>41)
            throw Error("Enter an increasing finite range and 2–41 samples.");
        if (!["thickness","infiltration"].includes(kind)) throw Error("Unknown study.");
        if (kind==="infiltration" && m.air.mode!=="separate") throw Error("Infiltration sensitivity requires separate outdoor-air streams.");
        const surface=m.surfaces.find(s=>s.id===surfaceId);
        const assembly=m.assemblies.find(a=>a.id===surface?.assembly);
        if (kind==="thickness" && !assembly) throw Error("Select an envelope surface.");
        const locate=a=>M.layerGroups(a).flat().find(l=>l.id===layerId && l.thickness!=null);
        if (kind==="thickness" && !locate(assembly)) throw Error("Select a material layer with a physical thickness.");
        const rows=[];
        for (let i=0;i<count;i++) {
            const f=i/(count-1), x=(1-f)*start+f*end, sample=P.clone(m);
            try {
                if (kind==="thickness") locate(sample.assemblies.find(a=>a.id===assembly.id)).thickness=x;
                else sample.air.rate=x;
                const r=M.solve(sample), row={x,heating:r.heating,net:r.net,air:r.air};
                if (kind==="thickness") {
                    const a=r.assemblies[surfaceId];
                    Object.assign(row,{r:a.r,u:a.u,component:r.components.find(c=>c.id===surfaceId).watts});
                } else row.infiltration=r.streams[0].watts;
                rows.push(row);
            } catch(err) {rows.push({x,heating:null,error:err.message});}
        }
        return rows;
    }
    function conditions(m) {
        return JSON.stringify([m.indoor,m.outdoor,...M.faces.map(id=>{const s=m.surfaces.find(s=>s.id===id);return [s.boundary,s.temperature];}),
            m.period.duration,m.period.supply,m.period.performance,m.air.density,m.air.specificHeat]);
    }
    const faceLabels={south:"South wall",east:"East wall",north:"North wall",west:"West wall",roof:"Roof / ceiling",floor:"Floor"};
    const current=c=>c.status==="solved"?c.result:null;
    const construction=a=>JSON.stringify([a.insideFilm,a.outsideFilm,a.paths.map(p=>p.fraction),
        M.layerGroups(a).map(layers=>layers.map(l=>l.resistance??[l.thickness,l.conductivity]))]);

    function surfaceComparison(c,base,id,q) {
        const assigned=model=>{
            const surface=model.surfaces.find(s=>s.id===id);
            return model.assemblies.find(a=>a.id===surface.assembly);
        };
        const assembly=assigned(c.model), original=assigned(base.model);
        const faces=M.faces.filter(face=>c.model.surfaces.find(s=>s.id===face).assembly===assembly.id);
        const response=current(c)?.assemblies[id];
        const scope=faces.length===1?"This surface only":"Shared by "+faces.map(face=>faceLabels[face]).join(", ");
        const thermal=response?"R "+q(response.r,"r")+" / U "+q(response.u,"u"):"R and U pending solve";
        const changes=[];
        if (assembly.id!==original.id) changes.push("Assignment changed");
        else if (assembly.name!==original.name) changes.push("Renamed");
        if (construction(assembly)!==construction(original)) changes.push("Construction changed");
        return [assembly.name+" · "+scope,thermal,...(changes.length?[changes.join(" · ")]:[])].join("\n");
    }

    function comparison(project,system) {
        const configs=project.configurations,base=configs.find(c=>c.id===project.baselineId), q=(v,k)=>U.quantity(v,k,system);
        const basis=conditions(base.model);
        const values=(label,fn)=>[label,...configs.map(fn)];
        const metric=(label,key,get)=>values(label,c=>q(get(c),key));
        function delta(label,key,get) {
            return values(label,c=>{
                const a=get(c), b=get(base);
                if (!Number.isFinite(a)||!Number.isFinite(b)) return "—";
                const change=a-b, percent=b===0?"": " ("+Number((change/Math.abs(b)*100).toPrecision(5))+"%)";
                return q(change,key)+percent;
            });
        }
        const rows=[
            values("Calculation",c=>current(c)?"Solved":c.status==="edited"?"Needs solve · edited":"Needs solve"),
            values("Design conditions",c=>conditions(c.model)===basis?"Baseline conditions":"Different conditions"),
            metric("Preliminary heating","power",c=>current(c)?.heating),delta("Heating change vs baseline","power",c=>current(c)?.heating),
            ...M.faces.map(id=>values(faceLabels[id]+" construction",c=>surfaceComparison(c,base,id,q))),
            metric("Indoor design","temperature",c=>c.model.indoor),metric("Outdoor design","temperature",c=>c.model.outdoor),
            ...M.faces.map(id=>values(id+" boundary",c=>{
                const s=c.model.surfaces.find(s=>s.id===id);return M.boundaries[s.boundary]+(s.boundary==="adiabatic"?"":" · "+q(s.temperature??c.model.outdoor,"temperature"));
            })),
            values("Length × width × height",c=>["length","width","height"].map(k=>q(c.model.geometry[k],"length")).join(" × ")),
            metric("Opening area","area",c=>M.geometry(c.model).openingArea),
            metric("Area-weighted whole-window U","u",c=>{
                const windows=c.model.openings.filter(o=>o.kind==="window");
                const area=windows.reduce((sum,o)=>sum+o.width*o.height,0);
                return area ? windows.reduce((sum,o)=>sum+(o.width*o.height/area)*o.u,0) : null;
            }),
            values("Outdoor-air input",c=>c.model.air.mode+" · "+q(c.model.air.rate,c.model.air.basis)),
            metric("Separate mechanical outdoor air","flow",c=>c.model.air.mode==="separate"?c.model.air.ventilation:null),
            metric("Sensible recovery","percent",c=>c.model.air.mode==="separate"?c.model.air.recovery:null),
            metric("Transmission","power",c=>current(c)?.transmission),metric("Air exchange","power",c=>current(c)?.air),
            metric("Constant-condition duration","duration",c=>c.model.period.duration),metric("Delivered heating energy","energy",c=>current(c)?.delivered),
            delta("Energy change vs baseline","energy",c=>current(c)?.delivered)
        ];
        return {caption:"Independent configurations",columns:["Quantity",...configs.map(c=>c.name+(c===base?" (baseline)":""))],rows};
    }

    // Keep the same comparison data in a fixed-width print schedule, even with eight alternatives.
    function reportComparison(project,system) {
        const {columns,rows}=comparison(project,system);
        const base=project.configurations.findIndex(c=>c.id===project.baselineId)+1;
        const always=["Calculation","Preliminary heating","Heating change vs baseline"];
        const envelopeRows=new Set(Object.values(faceLabels).map(face=>face+" construction"));
        const ordered=[base,...columns.slice(1).map((_,i)=>i+1).filter(i=>i!==base)];
        return {
            caption:"Independent configurations · baseline envelope and changes",
            columns:["Configuration","Quantity or surface","Value"],
            rows:ordered.flatMap(i=>rows.filter(([label,...cells])=>always.includes(label) ||
                (i===base ? envelopeRows.has(label) || cells.some(value=>value!==cells[base-1]) :
                    cells[i-1]!==cells[base-1])).map(row=>[columns[i],row[0],row[i].replaceAll("\n"," · ")]))
        };
    }
    root.BuildingThermalAnalysis={study,comparison,reportComparison};
})(typeof window!=="undefined"?window:globalThis);
