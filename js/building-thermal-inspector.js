(function (root) {
    "use strict";
    const M = root.BuildingThermalModel, U = root.BuildingThermalUnits;
    const esc = value => String(value ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
    const options = (pairs,value) => pairs.map(([id,name])=>'<option value="'+esc(id)+'"'+(id===value?" selected":"")+'>'+esc(name)+'</option>').join("");
    const btn = (action,label,disabled=false) => '<button type="button" data-action="'+action+'"'+(disabled?' disabled':'')+'>'+esc(label)+'</button>';
    const format = n => Number(n.toPrecision(12));
    function field(label, scope, key, value, quantity, units, optional = false) {
        const symbol = quantity ? U.unit(quantity,units) : "";
        const display = quantity && value != null ? format(U.fromSI(value,quantity,units)) : value;
        return '<label class="bt-field"><span>'+esc(label)+'</span><span class="bt-control'+(symbol.length>10?' bt-long-unit':'')+'"><input data-scope="'+scope+'" data-key="'+key+
            '"'+(quantity?' type="number" step="any" data-quantity="'+quantity+'"':' type="text"')+(optional?' data-optional="true"':'')+
            ' value="'+esc(display)+'">'+(symbol?'<small>'+esc(symbol)+'</small>':'')+'</span></label>';
    }
    function select(label,scope,key,pairs,value) {
        return '<label class="bt-field"><span>'+esc(label)+'</span><select data-scope="'+scope+'" data-key="'+key+'">'+options(pairs,value)+'</select></label>';
    }
    function read(input,units) {
        if (!input.dataset.quantity) return input.value.trim();
        if (!input.value.trim()) {
            if (input.dataset.optional && !input.validity.badInput) return null;
            throw Error("Enter a finite number.");
        }
        const n = Number(input.value);
        if (!Number.isFinite(n)) throw Error("Enter a finite number.");
        if (input.dataset.scope==="air" && input.dataset.key==="recovery" && (n<0 || n>100))
            throw Error("Enter sensible recovery from 0% to 100%.");
        return U.toSI(n,input.dataset.quantity,units);
    }
    const facts = pairs => '<dl class="bt-facts">'+pairs.map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join("")+'</dl>';
    const note = txt => '<p class="bt-help">'+esc(txt)+'</p>';
    function selected(m,v) {
        const surface = m.surfaces.find(s=>s.id===v.surface) || m.surfaces[0];
        const assembly = m.assemblies.find(a=>a.id===surface.assembly);
        const path = assembly.paths.find(p=>p.id===v.path) || assembly.paths[0];
        const groups = { inside:assembly.insideLayers, path:path.layers, outside:assembly.outsideLayers };
        const list = groups[v.group] || path.layers;
        const layer = list.find(l=>l.id===v.layer) || list[0];
        return {surface,assembly,path,groups,list,layer,opening:m.openings.find(o=>o.id===v.selected)};
    }
    function properties(c,v) {
        const m = c.model, r = c.result, u = v.units, q = (n,k)=>U.quantity(n,k,u);
        const {surface:s, opening:o, assembly:a} = selected(m,v);
        const component = r?.components.find(c=>c.id===v.selected);
        const transfer = [["Conductance (UA)",q(component?.h,"conductance")],["Overall component R",q(component?.componentR,"overallR")],
            ["Signed heat transfer",q(component?.watts,"power")]];
        const f = (label,scope,key,value,type,optional)=>field(label,scope,key,value,type,u,optional);
        if (v.selected==="building") {
            const g = M.geometry(m);
            return {heading:"Conditioned zone",html:["length","width","height"].map(k=>f(k==="height"?"Conditioned height":k[0].toUpperCase()+k.slice(1),
                "geometry",k,m.geometry[k],"length")).join("")+f("Indoor design","model","indoor",m.indoor,"temperature")+
                f("Outdoor design","model","outdoor",m.outdoor,"temperature")+facts([["Footprint",q(g.footprint,"area")],["Conditioned volume",q(g.volume,"volume")],["Geometric envelope",q(g.envelopeArea,"area")],["Active transfer area",q(r?.geometry.transmittingArea,"area")]])};
        }
        if (v.selected==="air") {
            const a=m.air, total=a.mode==="total";
            return {heading:"Air exchange",html:select("Outdoor-air accounting","air","mode",[["separate","Separate infiltration + ventilation"],["total","Total outdoor air (both streams)"]],a.mode)+
                select("Rate basis","air","basis",[["ach","Operating air changes"],["flow","Volumetric flow"]],a.basis)+
                f(total?"Total outdoor air":"Operating infiltration","air","rate",a.rate,a.basis)+
                (total?note("Total outdoor air includes both contributions. The entire stream uses outdoor temperature without recovery."):
                    f("Separate mechanical outdoor air","air","ventilation",a.ventilation,"flow")+f("Mechanical sensible recovery","air","recovery",a.recovery,"percent")+
                    note("Separate streams add. Recovery applies to mechanical outdoor air only. Exclude recirculation. Use operating leakage, not ACH50."))+
                f("Air density","air","density",a.density,"density")+f("Specific heat","air","specificHeat",a.specificHeat,"cp")+
                facts([["Air-exchange heat transfer",q(r?.air,"power")]])};
        }
        if (o) {
            return {heading:o.name,html:f("Opening name","opening","name",o.name)+select("Parent wall","opening","wall",
                m.surfaces.filter(s=>M.walls.includes(s.id)).map(s=>[s.id,s.name]),o.wall)+
                [["Width","width"],["Height","height"],["Left offset","x"],["Sill height","sill"]].map(([label,k])=>f(label,"opening",k,o[k],"length")).join("")+
                f("Whole-product U","opening","u",o.u,"u")+f("Property basis","opening","source",o.source)+f("Notes","opening","notes",o.notes)+
                facts(transfer)+
                '<div class="bt-actions">'+btn("move","Reposition on wall")+btn("remove-opening","Delete opening")+'</div>'};
        }
        const wall=M.walls.includes(s.id), gross=wall?M.span(m.geometry,s.id)*m.geometry.height:M.geometry(m).footprint;
        const open=m.openings.filter(o=>o.wall===s.id).reduce((n,o)=>n+o.width*o.height,0);
        const response=M.solveAssembly(a,m.indoor,m.indoor);
        return {heading:s.name,html:f("Surface name","surface","name",s.name)+select("Assembly","surface","assembly",m.assemblies.map(a=>[a.id,a.name]),s.assembly)+
            select("Thermal boundary","surface","boundary",Object.entries(M.boundaries),s.boundary)+
            (s.temperature!==null?f("Boundary temperature","surface","temperature",s.temperature,"temperature"):note(s.boundary==="outdoor"?"Tracks outdoor design temperature.":"Excluded from transmission heat transfer."))+
            facts([["Gross area",q(gross,"area")],...(wall?[["Openings",q(open,"area")]]:[]),["Net area",q(gross-open,"area")],
                ["Effective R",q(response.r,"r")],["Effective U",q(response.u,"u")],...transfer])+
            '<a href="#construction">Edit construction ↓</a>'};
    }
    function construction(c,v) {
        const m=c.model,u=v.units,{surface,assembly:a,path:p,groups,layer:l,list}=selected(m,v);
        const shared=m.surfaces.filter(s=>s.assembly===a.id);
        const result=c.result?.assemblies[surface.id], response=result || M.solveAssembly(a,m.indoor,m.indoor);
        const pr=response.paths.find(row=>row.id===p.id), profile=pr.profile.find(row=>row.id===l?.id);
        const f=(label,scope,key,value,type)=>field(label,scope,key,value,type,u);
        const q=(n,k)=>U.quantity(n,k,u);
        const index=list.indexOf(l);
        const rows = list.map((layer,i)=>'<button data-layer="'+esc(layer.id)+'" aria-pressed="'+(l===layer)+'">'+(i+1)+' · '+esc(layer.name)+'</button>').join("");
        const metrics=facts([["Effective assembly R",q(response.r,"r")],["Effective U",q(response.u,"u")],["Selected path R",q(pr.r,"r")]]);
        return '<div class="bt-scope"><div><strong>'+esc(a.name)+'</strong><p>'+esc((shared.length>1?"Shared edits affect ":"Assigned to ")+shared.map(s=>s.name).join(", ")+".")+'</p></div>'+
            btn("local","Duplicate for this surface")+'</div><div class="bt-section-grid"><div><div id="sectionDrawing"></div>'+
            '<p class="bt-help">Layer widths are illustrative. Each row is a complete path. Face temperatures refer to the boundary side of each layer.</p>'+metrics+
            '<details class="bt-details"><summary>Assembly and film properties</summary><div class="bt-fields">'+f("Assembly name","assembly","name",a.name)+
            f("Interior surface R","assembly","insideFilm",a.insideFilm,"r")+f("Exterior surface R","assembly","outsideFilm",a.outsideFilm,"r")+'</div>'+note("A whole-assembly R that already includes films uses zero additional film resistance.")+'</details>'+
            '<div class="bt-fields">'+select("Thermal path","view","path",a.paths.map(p=>[p.id,p.name]),p.id)+
            f("Path name","path","name",p.name)+(a.paths.length>1?f("Area fraction","path","fraction",p.fraction,"percent"):"")+'</div>'+
            (a.paths.length>1?note("Fraction edits balance against "+(a.paths.find(other=>other!==p)?.name)+". Shared continuous layers span every path."):"")+
            '<div class="bt-actions">'+btn("add-path","Add parallel path")+btn("remove-path","Remove path",a.paths.length<2)+'</div></div>'+
            '<div class="bt-layer-editor"><h3>Layer properties</h3>'+select("Construction region","view","group",
                [["inside","Continuous · interior"],["path","Selected path"],["outside","Continuous · exterior"]],v.group)+
            '<div class="bt-layer-list" role="group" aria-label="Select layer">'+rows+'</div><div class="bt-actions">'+btn("add-layer","Add layer")+
            btn("copy-layer","Duplicate",!l)+btn("up-layer","Move up",index<1)+btn("down-layer","Move down",index<0||index===list.length-1)+btn("remove-layer","Remove",!l)+'</div>'+
            (l?'<div class="bt-fields">'+f("Layer name","layer","name",l.name)+select("Layer basis","layer","method",[["material","Thickness and conductivity"],["direct","Direct resistance"]],l.resistance!=null?"direct":"material")+
                (l.resistance!=null?f("Effective layer R","layer","resistance",l.resistance,"r"):
                    select("Reference material","layer","preset",[["","Manual or current values"],...M.materials.map((p,i)=>[String(i),p.name])],"")+
                    f("Layer thickness","layer","thickness",l.thickness,"thickness")+f("Conductivity","layer","conductivity",l.conductivity,"k"))+
                f("Property source / basis","layer","source",l.source)+f("Layer notes","layer","notes",l.notes)+'</div>'+
                facts([["Layer R",q(profile.resistance,"r")],["Share of selected path R",Number(profile.percent.toPrecision(4))+"%"]]):note("Add a layer in this region to edit it."))+'</div></div>'+
            (result?'<details class="bt-details"><summary>Interface temperatures · '+esc(p.name)+'</summary>'+facts([["Indoor air",q(m.indoor,"temperature")],
                ["Inside surface",q(pr.innerSurface,"temperature")],...pr.profile.map(row=>[Object.values(groups).flat().find(l=>l.id===row.id).name+" · outer face",q(row.temperature,"temperature")]),
                ["Boundary",surface.boundary==="adiabatic"?"Adiabatic":q(surface.temperature??m.outdoor,"temperature")]])+'</details>':"");
    }
    root.BuildingThermalInspector={esc,options,btn,field,select,facts,note,read,selected,properties,construction};
})(window);
