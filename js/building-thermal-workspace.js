(function (root) {
    "use strict";
    const M=root.BuildingThermalModel,P=root.BuildingThermalProject,I=root.BuildingThermalInspector,U=root.BuildingThermalUnits;
    const A=root.BuildingThermalAnalysis,R=root.BuildingThermalReport;
    const $=id=>document.getElementById(id);
    const cellText=value=>typeof value==="number"?Number(value.toPrecision(6)):value;
    function tableHTML(table,ids) {
        return '<div class="bt-scroll" tabindex="0" role="region" aria-label="'+I.esc(table.caption)+'"><table><caption>'+I.esc(table.caption)+
            '</caption><thead><tr>'+table.columns.map(col=>'<th scope="col">'+I.esc(col)+'</th>').join("")+'</tr></thead><tbody>'+
            table.rows.map((row,i)=>'<tr>'+row.map((cell,j)=>j===0?'<th scope="row">'+(ids?'<button data-object="'+I.esc(ids[i])+'">'+I.esc(cell)+'</button>':I.esc(cell))+'</th>':'<td>'+I.esc(cellText(cell))+'</td>').join("")+'</tr>').join("")+
            '</tbody></table></div>';
    }
    function results(c,units) {
        if (!c.result) return "";
        const r=c.result,m=c.model,q=(n,k,d)=>U.quantity(n,k,units,d),items=[...r.components,...r.streams];
        const dominant=items.reduce((a,b)=>a.watts>=b.watts?a:b);
        const groups=[["Opaque walls","wall"],["Windows","window"],["Doors","door"],["Roof / ceiling","roof"],["Floor","floor"],
            ...r.streams.map(s=>[s.name,s.id])].map(([name,id])=>{
                const group=items.filter(c=>c.kind===id||c.id===id);
                const out=group.reduce((sum,c)=>sum+Math.max(0,c.watts),0);
                const gain=group.reduce((sum,c)=>sum+Math.max(0,-c.watts),0);
                return {name,id,out,gain};
            }).sort((a,b)=>b.out-a.out);
        const breakdown='<h3>Heat-transfer contributions</h3><p class="bt-help">Percentages use gross outward heat. Inward gains are listed separately.</p><div class="bt-bars">'+groups.map(g=>{
            const percent=r.outward?g.out/r.outward*100:0;
            return '<div class="bt-bar-row"><strong>'+I.esc(g.name)+'</strong><span class="bt-track"><i style="width:'+percent+'%"></i></span><span>'+
                I.esc(q(g.out,"power",4))+' out'+(r.outward?' · '+Number(percent.toFixed(1))+'%':'')+(g.gain?' / '+I.esc(q(g.gain,"power",4))+' in':'')+'</span></div>';
        }).join("")+'</div>';
        const cards=[["Preliminary heating",q(r.heating,"power",10)],["Transmission · signed",q(r.transmission,"power")],["Air exchange · signed",q(r.air,"power")],
            ["Heating / floor area",q(r.intensity,"flux")],["Gross outward",q(r.outward,"power")],["Gross inward gain",q(r.inward,"power")]];
        const summary='<div class="bt-result-grid">'+cards.map(([k,n])=>'<div><small>'+I.esc(k)+'</small><strong>'+I.esc(n)+'</strong></div>').join("")+'</div>';
        const observations=[];
        if(r.outward>0) observations.push(dominant.name+" is the largest outward component at "+q(dominant.watts,"power")+" ("+Number(dominant.outwardPercent.toFixed(1))+"% of gross outward heat).");
        if(m.air.mode==="separate" && m.air.ventilation>0 && m.air.recovery>0) {
            const recovered=m.air.density*m.air.specificHeat*m.air.ventilation*(m.indoor-m.outdoor)*m.air.recovery;
            observations.push("Sensible recovery reduces the magnitude of mechanical outdoor-air heat transfer by "+q(Math.abs(recovered),"power")+".");
        }
        if(r.inward>0 && r.outward>0) observations.push("Simultaneous outward losses and inward gains produce a signed net load of "+q(r.net,"power")+".");
        const energy=r.energy===null?"":I.facts([["Constant-condition duration",q(m.period.duration,"duration")],["Signed thermal energy",q(r.energy,"energy")],
            ["Delivered heating energy",q(r.delivered,"energy")],...(r.purchased!==null?[["Purchased energy · "+m.period.supply,q(r.purchased,"energy")]]:[])]);
        const requirements=r.requirements.length?tableHTML({caption:"User design criteria",columns:["Criterion","Calculated","Limit","Margin","Status"],
            rows:r.requirements.map(c=>[c.name,q(c.actual,c.quantity),q(c.limit,c.quantity),q(c.margin,c.quantity),c.status])}):"";
        return summary+'<p class="bt-load-reading">Signed net sensible load <strong>'+I.esc(q(r.net,"power",10))+'</strong> · net heat gain '+I.esc(q(r.gain,"power"))+'</p>'+
            '<div class="bt-result-split"><div>'+breakdown+'</div><div><h3>Design observations</h3>'+observations.map(line=>'<p>'+I.esc(line)+'</p>').join("")+energy+'</div></div>'+
            requirements+tableHTML(R.componentTable(m,r,units),r.components.map(c=>c.id))+
            tableHTML({caption:"Outdoor-air balance",columns:["Stream","Outdoor flow","Temperature difference","Signed heat transfer"],
                rows:r.streams.map(s=>[s.name,q(s.flow,"flow"),q(m.indoor-m.outdoor,"delta"),q(s.watts,"power")])},r.streams.map(()=>"air"));
    }
    function attach(app) {
        const {editor,v,render,resetView,finish,tell,sync}=app,cfg=editor.active;
        let dirty=false,lastModel=null,lastUnits=null,lastResult=null,loadNumber=0;
        const q=(value,key)=>U.quantity(value,key,v.units);
        try {
            const saved=localStorage.getItem(P.STORAGE_KEY);
            if(saved) {editor.restore(saved);$("saveStatus").textContent="Loaded the locally saved project.";}
        } catch(err) {$("saveStatus").textContent="Local project unavailable. "+err.message;}
        function guarded(fn,reset=false) {
            if(!finish()) return;
            try {fn();dirty=true;if(reset) resetView();else render();}
            catch(err) {tell(err.message,true);}
        }
        function confirmReplace() {return !dirty||confirm("Replace the current unsaved project?");}
        function showStudyInputs(resetRange=true) {
            const m=cfg().model, thickness=$("studyKind").value==="thickness";
            const chosen=$("studySurface").value||v.surface;
            $("studySurface").innerHTML=I.options(m.surfaces.map(s=>[s.id,s.name]),chosen);
            const s=m.surfaces.find(s=>s.id===$("studySurface").value);
            const a=m.assemblies.find(a=>a.id===s.assembly);
            const materials=[["Interior",a.insideLayers],...a.paths.map(p=>[p.name,p.layers]),["Exterior",a.outsideLayers]].flatMap(([name,ls])=>
                ls.filter(l=>l.thickness!=null).map(l=>({layer:l,label:name+" · "+l.name})));
            const previous=$("studyLayer").value,selected=materials.find(({layer})=>layer.id===previous)||
                materials.find(({layer})=>layer.id===v.layer)||materials[0];
            $("studyLayer").innerHTML=I.options(materials.map(({layer,label})=>[layer.id,label]),selected?.layer.id);
            $("studyLayerLabel").hidden=$("studySurfaceLabel").hidden=!thickness;
            const key=thickness?"thickness":m.air.basis;
            $("startUnit").textContent=$("endUnit").textContent="("+U.unit(key,v.units)+")";
            $("studyBasis").textContent=thickness?(selected?"This layer changes for "+m.surfaces.filter(s=>s.assembly===a.id).map(s=>s.name).join(", ")+".":"Choose a surface with a material layer."):
                m.air.mode==="total"?"Select separate outdoor-air accounting to study uncontrolled infiltration.":"Mechanical outdoor flow and sensible recovery stay fixed.";
            const n=thickness?selected?.layer.thickness:m.air.rate;
            if(resetRange) {
                const defaultEnd=thickness ? .1 : (m.air.basis==="ach" ? 1/3600 : .05);
                const end=n>0 ? n*2 : defaultEnd;
                $("studyStart").value=Number(U.fromSI(thickness && n>0?n*.5:0,key,v.units).toPrecision(7));
                $("studyEnd").value=Number(U.fromSI(end,key,v.units).toPrecision(7));
            }
            $("runStudy").disabled=thickness?!selected:m.air.mode!=="separate";
            $("studyOutput").replaceChildren();
        }
        for(const id of ["studyKind","studySurface","studyLayer"]) $(id).onchange=()=>showStudyInputs();
        for(const id of ["studyStart","studyEnd","studyCount"]) $(id).oninput=()=>$("studyOutput").replaceChildren();
        $("runStudy").onclick=()=>{
            if(!finish()) return;
            const m=cfg().model,kind=$("studyKind").value,thickness=kind==="thickness",key=thickness?"thickness":m.air.basis;
            try {
                const read=id=>$(id).value.trim()?U.toSI($(id).valueAsNumber,key,v.units):NaN;
                const rows=A.study(m,{kind,surfaceId:$("studySurface").value,layerId:$("studyLayer").value,start:read("studyStart"),end:read("studyEnd"),count:$("studyCount").valueAsNumber});
                const label=thickness?"Layer thickness":"Operating infiltration",out=$("studyOutput");
                out.replaceChildren(root.FormulaFoundryChart.createLineChart(document,{title:label+" sensitivity",xLabel:label+" ("+U.unit(key,v.units)+")",
                    yLabel:"Preliminary heating ("+U.unit("power",v.units)+")",points:rows.map(r=>({x:U.fromSI(r.x,key,v.units),y:r.error?null:U.fromSI(r.heating,"power",v.units)}))}));
                const fields=thickness?[["assembly R","r","r"],["effective U","u","u"],["selected surface","component","power"]]:
                    [["infiltration","infiltration","power"],["air exchange","air","power"]];
                out.insertAdjacentHTML("beforeend",tableHTML({caption:label+" sensitivity",columns:[label,...fields.map(f=>f[0]),"Heating requirement","Sample"],
                    rows:rows.map(row=>[q(row.x,key),...fields.map(([,k,type])=>q(row[k],type)),q(row.heating,"power"),row.error||"Valid"])}));
            } catch(err) {$("studyOutput").textContent=err.message;}
        };
        $("duplicate").onclick=()=>guarded(()=>editor.duplicate(),true);
        $("baseline").onclick=()=>guarded(()=>editor.baseline());
        $("deleteConfig").onclick=()=>{if(confirm("Delete this independent alternative?"))guarded(()=>editor.remove(),true);};
        $("configSelect").onchange=e=>{const id=e.target.value;guarded(()=>editor.activate(id),true);};
        $("configName").onchange=e=>guarded(()=>editor.rename(e.target.value));
        for(const [id,key] of [["projectTitle","title"],["projectDescription","description"],["projectNotes","notes"]])
            $(id).onchange=e=>guarded(()=>{editor.project[key]=e.target.value;});
        $("newProject").onclick=()=>{if(finish()&&confirmReplace()) {editor.reset();dirty=true;resetView();$("saveStatus").textContent="New project with an empty opening schedule.";}};
        $("save").onclick=()=>{
            if(!finish())return;
            try {localStorage.setItem(P.STORAGE_KEY,P.serialize(editor.project));dirty=false;$("saveStatus").textContent="Saved locally in this browser.";}
            catch(err) {$("saveStatus").textContent="Local save failed. "+err.message;}
        };
        function replace(source,message) {
            P.parse(source);
            if(!confirmReplace())return;
            editor.restore(source);dirty=false;resetView();$("saveStatus").textContent=message;
        }
        $("reload").onclick=()=>{
            if(!finish())return;
            try {const source=localStorage.getItem(P.STORAGE_KEY);if(!source)throw Error("No local Building Thermal project.");replace(source,"Reloaded the local project.");}
            catch(err){$("saveStatus").textContent=err.message;}
        };
        $("export").onclick=()=>{
            if(!finish())return;
            try {
                const url=URL.createObjectURL(new Blob([P.serialize(editor.project)],{type:"application/json"}));
                const a=document.createElement("a");a.href=url;a.download="building-thermal-project.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
            } catch(err){$("saveStatus").textContent=err.message;}
        };
        $("import").onclick=()=>$("projectFile").click();
        $("projectFile").onchange=async e=>{
            const file=e.target.files?.[0],serial=++loadNumber;e.target.value="";
            if(!file||!finish())return;
            try {if(file.size>P.MAX_BYTES)throw Error("Project exceeds 2 MiB.");
                const source=await file.text();if(serial===loadNumber)replace(source,"Imported project. Solved configurations were recalculated.");}
            catch(err){$("saveStatus").textContent="Import rejected. "+err.message;}
        };
        $("addReport").onclick=()=>{
            if(!finish())return;
            try {
                const entry=R.snapshot(editor.project,v.units);
                if(!entry)throw Error("Solve this configuration first.");
                const result=root.FormulaFoundryReport.addSnapshot(entry);
                $("reportStatus").textContent=result.ok?(result.persisted?"Analysis added to Project Reports.":"Analysis added for this session. Export the report to retain it."):result.error;
            } catch(err){$("reportStatus").textContent=err.message;}
        };
        $("thermalExamples").onclick=e=>{
            const kind=e.target.closest("[data-example]")?.dataset.example;
            if(kind && finish() && (!dirty||confirm("Load the worked example into the active configuration?"))) {
                editor.loadExample(kind);dirty=true;resetView();$("model").scrollIntoView();tell("Worked example loaded and solved.");
            }
        };
        function state(pending) {
            $("addReport").disabled=pending||!cfg().result;
            $("comparisonTable").hidden=$("studyOutput").hidden=pending;
        }
        function display() {
            const c=cfg(), p=editor.project,m=c.model, changed=lastModel!==m || lastUnits!==v.units;
            const spec=m.period, f=(label,scope,key,n,type)=>I.field(label,scope,key,n,type,v.units,true);
            sync($("periodFields"),'<p class="bt-help">Hold all design conditions constant for the entered duration. For purchased energy, enter an efficiency or a COP. Setting one replaces the other.</p><div class="bt-config-row">'+
                f("Operating duration","period","duration",spec.duration,"duration")+f("Heating efficiency","supply","efficiency",spec.supply==="efficiency"?spec.performance:null,"percent")+
                f("Heat-pump COP","supply","cop",spec.supply==="cop"?spec.performance:null,"ratio")+'</div>');
            sync($("requirementFields"),Object.entries(M.criteria).map(([k,[label,type]])=>f(label,"requirements",k,m.requirements[k],type)).join(""));
            $("configSelect").innerHTML=I.options(p.configurations.map(c=>[c.id,c.name+(c.id===p.baselineId?" · baseline":"")]),p.activeId);
            $("configName").value=c.name;$("duplicate").disabled=p.configurations.length>=8;
            $("deleteConfig").disabled=$("baseline").disabled=p.activeId===p.baselineId;
            for(const [id,key] of [["projectTitle","title"],["projectDescription","description"],["projectNotes","notes"]]) $(id).value=p[key];
            if(p.configurations.length<2) $("comparisonTable").innerHTML=I.note("Duplicate the baseline to compare an independent design.");
            else {
                const comparison=A.comparison(p,v.units);
                $("comparisonTable").innerHTML=
                    I.note("Construction rows show each surface’s assembly and the surfaces that share it. Changes use the selected baseline. R, U and loads require a current solution.")+
                    '<h3 class="bt-comparison-title">'+I.esc(comparison.caption)+'</h3>'+tableHTML(comparison);
            }
            if(changed||lastResult!==c.result) $("resultBody").innerHTML=results(c,v.units);
            if(changed)showStudyInputs();
            if(!c.result)$("reportStatus").textContent="Solve the current model to capture the analysis.";
            else if(changed||lastResult!==c.result)$("reportStatus").textContent="Current analysis ready to capture.";
            lastModel=m;lastResult=c.result;lastUnits=v.units;
        }
        return {render:display,state,changed(){dirty=true;}};
    }
    root.BuildingThermalWorkspace={attach};
})(window);
