(function (root) {
    "use strict";
    const M=root.BuildingThermalModel, U=root.BuildingThermalUnits, A=root.BuildingThermalAnalysis;
    const table=(caption,columns,rows)=>({caption,columns,rows});
    function componentTable(m,r,system) {
        const value=(n,k)=>n===null?"—":U.fromSI(n,k,system);
        const heading=(label,k)=>label+" ("+U.unit(k,system)+")";
        const columns=["Component","Assembly / host","Boundary",heading("Gross","area"),heading("Net","area"),
            heading("R","r"),heading("U","u"),heading("Boundary","temperature"),heading("ΔT","delta"),heading("Load","power")];
        return table("Envelope balances · positive heat leaves the zone",columns,r.components.map(c=>{
            const o=m.openings.find(o=>o.id===c.id),s=m.surfaces.find(s=>s.id===(o?.wall||c.id));
            return [c.name,o?s.name:m.assemblies.find(a=>a.id===s.assembly).name,M.boundaries[s.boundary],value(c.gross,"area"),
                value(c.area,"area"),value(c.r,"r"),value(c.u,"u"),value(c.boundary,"temperature"),value(c.delta,"delta"),value(c.watts,"power")];
        }));
    }
    function snapshot(project,system="si") {
        const c=project.configurations.find(c=>c.id===project.activeId);
        if (!c?.result||c.status!=="solved") return null;
        const m=c.model,r=c.result,q=(v,k)=>U.quantity(v,k,system);
        const item=(label,value,key)=>key?{label,value:U.fromSI(value,key,system),unit:U.unit(key,system)}:{label,value};
        const inputs=[item("Project ID",project.id),item("Configuration",c.name),item("Configuration ID",c.id),item("Zone ID",m.id),
            ...["length","width","height"].map(k=>item("Building "+k,m.geometry[k],"length")),
            item("Floor area",r.geometry.footprint,"area"),item("Conditioned volume",r.geometry.volume,"volume"),
            item("Geometric envelope area",r.geometry.envelopeArea,"area"),item("Active transfer area",r.geometry.transmittingArea,"area"),
            item("Indoor design",m.indoor,"temperature"),item("Outdoor design",m.outdoor,"temperature"),
            item("Air accounting",m.air.mode==="total"?"Total outdoor air, unrecovered":"Separate additive infiltration and mechanical outdoor air"),
            item(m.air.mode==="total"?"Total outdoor-air input":"Operating infiltration",m.air.rate,m.air.basis),
            item("Air density",m.air.density,"density"),item("Air specific heat",m.air.specificHeat,"cp")];
        if (m.air.mode==="separate") inputs.push(item("Mechanical outdoor air",m.air.ventilation,"flow"),item("Sensible recovery",m.air.recovery,"percent"));
        if (m.period.duration!==null) inputs.push(item("Constant-condition duration",m.period.duration,"duration"));
        if (m.period.performance!==null) inputs.push(item("Heating "+m.period.supply,m.period.performance,"ratio"));
        const outputs=[item("Net sensible load (+ outward)",r.net,"power"),item("Preliminary heating requirement",r.heating,"power"),
            item("Net sensible gain",r.gain,"power"),item("Transmission",r.transmission,"power"),item("Air exchange",r.air,"power"),
            ...r.streams.map(s=>item(s.name,s.watts,"power")),item("Gross outward",r.outward,"power"),item("Gross inward",r.inward,"power"),
            item("Heating per floor area",r.intensity,"flux")];
        if(r.energy!==null) outputs.push(item("Signed period thermal energy",r.energy,"energy"),item("Delivered heating energy",r.delivered,"energy"));
        if(r.purchased!==null) outputs.push(item("Purchased heating energy",r.purchased,"energy"));
        r.requirements.forEach(req=>outputs.push(item(req.name+" · "+req.status,"Calculated "+q(req.actual,req.quantity)+" / limit "+q(req.limit,req.quantity)+" / margin "+q(req.margin,req.quantity))));
        const openingTable=table("Opening schedule · offsets from exterior lower left",["Opening","Wall","Left","Sill","Width","Height","Whole-product U","Property basis","Notes"],
            m.openings.map(o=>[o.name,o.wall,q(o.x,"length"),q(o.sill,"length"),q(o.width,"length"),q(o.height,"length"),q(o.u,"u"),o.source,o.notes]));
        const paths=[],layers=[];
        for(const a of m.assemblies) {
            const response=M.solveAssembly(a,m.indoor,m.indoor);
            for(const [i,path] of a.paths.entries()) paths.push([a.name,path.name,q(path.fraction,"percent"),q(a.insideFilm,"r"),q(a.outsideFilm,"r"),
                q(response.paths[i].r,"r"),q(response.r,"r"),q(response.u,"u")]);
            for(const [region,stack] of [["Continuous interior",a.insideLayers],...a.paths.map(p=>[p.name,p.layers]),["Continuous exterior",a.outsideLayers]])
                for(const [i,l] of stack.entries()) layers.push([a.name,region,i+1,l.name,q(l.thickness,"thickness"),q(l.conductivity,"k"),
                    q(l.resistance??l.thickness/l.conductivity,"r"),l.source,l.notes]);
        }
        const tables=[componentTable(m,r,system),openingTable,table("Complete thermal paths",["Assembly","Path","Area fraction","Inside film R","Outside film R","Path R","Effective R","Effective U"],paths),
            table("Construction schedule · interior to boundary",["Assembly","Region / path","Order","Layer","Thickness","Conductivity","Layer R","Property basis","Notes"],layers)];
        if(project.configurations.length>1) {
            const comparison=A.comparison(project,system);
            const keep=["Calculation","Design conditions","Preliminary heating","Heating change vs baseline","Delivered heating energy","Energy change vs baseline"];
            comparison.caption="Independent configurations · outcomes and differing inputs";
            comparison.rows=comparison.rows.filter(([label,first,...rest])=>keep.includes(label)||rest.some(value=>value!==first));
            tables.push(comparison);
        }
        const diagram={type:"calc-diagram",id:"building-thermal-studio",model:root.BuildingThermalReportGeometry.describe(m,system)};
        const s=m.surfaces.find(s=>s.id==="south"),p=r.assemblies.south.paths[0];
        const temperatures=[m.indoor,p.innerSurface,...p.profile.map(l=>l.temperature),s.temperature??m.outdoor];
        if(temperatures.length<=64 && s.boundary!=="adiabatic") diagram.companion={id:"building-thermal-path",model:{temperatures:temperatures.map(t=>U.fromSI(t,"temperature",system)),
            unit:U.unit("temperature",system),path:m.assemblies.find(a=>a.id===s.assembly).paths[0].name}};
        // At constant design conditions the slope of cumulative signed energy is net thermal power.
        const seconds=m.period.duration??3600;
        const points=(seconds===0?[0]:[0,.25,.5,.75,1]).map(f=>({x:seconds*f/3600,y:U.fromSI(r.net*(seconds*f),"energy",system)}));
        const assumptions=["One conditioned zone. Areas use rectangular thermal boundary dimensions. Windows and doors inherit the host boundary and use whole-product U.",
            "Positive heat leaves the zone. Parallel paths assume one-dimensional conduction through each complete path. Continuous layers and films occur once per path.",
            "Specified floor temperature represents an adjacent space. Ground coupling, thermal bridges, solar and latent gains, moisture, equipment sizing and annual weather are outside the model.",
            "Operating ACH is a design input. Recovery applies only to separate mechanical outdoor air. User design limits are preliminary project criteria."];
        if(project.description)assumptions.push("Application · "+project.description);
        if(project.notes)assumptions.push("Engineering notes · "+project.notes);
        return {calculatorId:"building-thermal-studio",calculatorName:"Building Thermal System Designer",path:"workflows/building-thermal.html",
            title:(project.title||"Building project")+" — "+c.name,inputs,outputs,tables,diagram,
            chart:{type:"line",title:m.period.duration===null?"Signed thermal energy over one illustrative design hour":"Signed thermal energy over the specified period",
                xLabel:"Elapsed time (h)",yLabel:"Net thermal energy ("+U.unit("energy",system)+")",points},
            equations:["R_p=R_{si}+\\sum_j R_j+R_{se},\\quad R_j=t_j/k_j\\ \\mathrm{or}\\ R_{j,\\mathrm{entered}}",
                "U=\\sum_p f_p/R_p,\\quad Q_{tr}=\\sum_i U_i A_i(T_{in}-T_{b,i})",
                m.air.mode==="total" ? "Q_{air}=\\rho c_p\\dot V_{total}(T_{in}-T_{out})" : "\\dot V_{inf}=n_{ACH}V/3600,\\quad Q_{air}=\\rho c_p[\\dot V_{inf}+(1-\\epsilon)\\dot V_{oa}](T_{in}-T_{out})",
                "Q_{net}=Q_{tr}+Q_{air},\\quad E_{thermal}=Q_{net}t,\\quad E_{delivered}=\\max(0,Q_{net})t"],
            assumptions,method:"Subtract opening areas from each host wall. Weight complete path transmittances, solve each thermal boundary independently, then add signed transmission and sensible outdoor-air loads."};
    }
    root.BuildingThermalReport={snapshot,componentTable};
})(window);
