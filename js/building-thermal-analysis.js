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
            values("Calculation",c=>c.status),values("Design conditions",c=>conditions(c.model)===basis?"Baseline conditions":"Different conditions"),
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
            metric("South wall R","r",c=>c.result?.assemblies.south.r),metric("South wall U","u",c=>c.result?.assemblies.south.u),
            metric("Roof / ceiling U","u",c=>c.result?.assemblies.roof.u),
            values("Outdoor-air input",c=>c.model.air.mode+" · "+q(c.model.air.rate,c.model.air.basis)),
            metric("Separate mechanical outdoor air","flow",c=>c.model.air.mode==="separate"?c.model.air.ventilation:null),
            metric("Sensible recovery","percent",c=>c.model.air.mode==="separate"?c.model.air.recovery:null),
            metric("Transmission","power",c=>c.result?.transmission),metric("Air exchange","power",c=>c.result?.air),
            metric("Preliminary heating","power",c=>c.result?.heating),delta("Heating change vs baseline","power",c=>c.result?.heating),
            metric("Constant-condition duration","duration",c=>c.model.period.duration),metric("Delivered heating energy","energy",c=>c.result?.delivered),
            delta("Energy change vs baseline","energy",c=>c.result?.delivered)
        ];
        return {caption:"Independent configurations",columns:["Quantity",...configs.map(c=>c.name+(c===base?" (baseline)":""))],rows};
    }
    root.BuildingThermalAnalysis={study,comparison};
})(typeof window!=="undefined"?window:globalThis);
