(function () {
    "use strict";
    const M=BuildingThermalModel, P=BuildingThermalProject, I=BuildingThermalInspector, D=BuildingThermalDiagram, U=BuildingThermalUnits;
    const $=id=>document.getElementById(id), editor=P.editor("workshop"), config=editor.active;
    const v={selected:"south",surface:"south",orientation:"axon",units:"si",heat:false,group:"path",path:"cavity",layer:"insulation"};
    const viewKey="formulaFoundry.buildingThermalStudioView";
    try {
        const saved=JSON.parse(localStorage.getItem(viewKey));
        if (["si","us"].includes(saved?.units)) v.units=saved.units;
        if (M.faces.includes(saved?.orientation)) v.selected=v.surface=v.orientation=saved.orientation;
    } catch {}
    function saveView() {
        try { localStorage.setItem(viewKey,JSON.stringify({units:v.units,orientation:v.orientation})); } catch {}
    }
    function orient(next) {
        if (v.orientation===next) return;
        v.orientation=next;
        saveView();
    }
    let pending=null, placement=null, services=null, inlineFeedback=null, placementTrigger=null;
    const invalidDraftFields=new Map();
    const modelEditPending=()=>pending && !["placement","view"].includes(pending.dataset.scope);
    const compact=()=> $("canvas").clientWidth<540;
    const q=(n,k,d)=>U.quantity(n,k,v.units,d);
    const object=(id,name)=>'<button data-object="'+I.esc(id)+'" aria-pressed="'+(id===v.selected)+'">'+I.esc(name)+'</button>';
    function tell(message,error=false) {
        $("feedback").textContent=message; $("feedback").classList.toggle("bt-error",error);
    }
    function reject(err,scope) {
        const conflict=err.openingConflict, attempted=placement?placement.move:v.selected;
        let message=err.message;
        if (conflict) {
            if (scope==="geometry") message+=" Move or resize the opening before changing this dimension.";
            else if (conflict.edge==="right") message+=" Reduce the left offset or width.";
            else if (conflict.edge==="top") message+=" Reduce the sill height or opening height.";
            else message+=" Change the position or dimensions to leave this opening clear.";
        }
        if (["placement","opening","geometry","air"].includes(scope)) {
            const highlight=conflict && {...conflict,
                highlight:conflict.otherId && (!attempted || conflict.openingId===attempted)?conflict.otherId:conflict.openingId};
            inlineFeedback={region:scope==="placement"?"placement":"property",message:"Edit rejected. "+message,error:true,conflict:highlight};
            tell("");
        } else tell(message,true);
    }
    function renderFeedback() {
        for (const region of ["placement","property"]) {
            const status=$(region+"Status"), feedback=inlineFeedback?.region===region?inlineFeedback:null;
            if (status.textContent!==(feedback?.message??"")) status.textContent=feedback?.message??"";
            status.classList.toggle("bt-error",Boolean(feedback?.error));
        }
    }
    // Keep the active input and pointer targets mounted when committing a scalar with Tab or a click.
    function sync(host, html) {
        const template=document.createElement("template"); template.innerHTML=html;
        function children(parent,fresh) {
            const nodes=[...fresh.childNodes];
            for (const [i,node] of nodes.entries()) {
                const old=parent.childNodes[i];
                if (!old) { parent.appendChild(node.cloneNode(true)); continue; }
                if (old.nodeName!==node.nodeName || old.nodeType!==node.nodeType) { old.replaceWith(node.cloneNode(true)); continue; }
                if (node.nodeType===3) { if (old.data!==node.data) old.data=node.data; continue; }
                for (const attr of [...old.attributes]) if (!node.hasAttribute(attr.name)) old.removeAttribute(attr.name);
                for (const attr of node.attributes) if (old.getAttribute(attr.name)!==attr.value) old.setAttribute(attr.name,attr.value);
                if (old.id!=="sectionDrawing") children(old,node);
                if (["INPUT","SELECT"].includes(old.tagName) && old.value!==node.value) old.value=node.value;
            }
            while (parent.childNodes.length>nodes.length) parent.lastChild.remove();
        }
        children(host,template.content);
    }
    function reconcile() {
        const m=config().model;
        if (!["building","air",...M.faces,...m.openings.map(o=>o.id)].includes(v.selected)) v.selected=v.surface;
        const s=I.selected(m,v);
        v.surface=s.surface.id; v.path=s.path.id; v.layer=s.layer?.id??null;
    }
    function state() {
        const c=config(), r=c.result, editing=modelEditPending();
        $("modelStatus").textContent=editing?"Editing property":r?"Solved":c.status==="draft"?"Ready to solve":"Solve revised model";
        $("modelStatus").dataset.solved=!!r&&!editing;
        $("resultStatus").textContent=editing?"Finish the current edit to review results.":r?"Steady-state sensible heat transfer at the specified design conditions.":"Solve the current configuration to view thermal results.";
        $("resultBody").hidden=Boolean(editing||!r);
        $("heatView").disabled=Boolean(editing||!r);
        $("undo").disabled=!editor.canUndo;
        $("redo").disabled=!editor.canRedo;
        services?.state(Boolean(editing));
    }
    function draw() {
        const c=config(), m=c.model, axon=v.orientation==="axon", view={...v,placement,conflict:inlineFeedback?.conflict,
            invalidPlacement:inlineFeedback?.region==="placement" && inlineFeedback.error,
            compact:compact(),result:modelEditPending()?null:c.result};
        $("canvas").replaceChildren(axon?D.building(document,m,view):D.elevation(document,m,v.orientation,view));
        const heat=v.heat && !!view.result;
        $("heatLegend").hidden=!heat;
        if (heat) {
            const selected=c.result.components.find(component=>component.id===v.selected);
            const share=selected?.outwardPercent;
            $("heatShare").textContent=selected ? selected.name+" · "+q(selected.watts,"power",5)+(share==null?"":" · "+Number(share.toFixed(1))+"% of gross outward heat") :
                "Whole-zone net · "+q(c.result.net,"power",5);
        }
        $("drawingTitle").textContent=axon?"Southeast axonometric":m.surfaces.find(s=>s.id===v.orientation).name+(M.walls.includes(v.orientation)?" · exterior elevation":" · plan");
        $("conditions").textContent="Inside "+q(m.indoor,"temperature",4)+"  /  Outside "+q(m.outdoor,"temperature",4);
        $("drawingCaption").textContent=placement?"Dashed outline shows the uncommitted opening":v.heat&&c.result?"Arrows show signed component heat transfer":"Select a face or opening to inspect";
        $("drawingScale").textContent=axon?"Parallel projection":"Proportional view";
        $("heatView").setAttribute("aria-pressed",String(v.heat&&!!c.result));
        $("model").classList.toggle("bt-placing",!!placement);
    }
    function drawSection() {
        const c=config(), s=I.selected(c.model,v);
        $("sectionDrawing").replaceChildren(D.section(document,s.assembly,{...v,compact:$("sectionDrawing").clientWidth<520,
            response:modelEditPending()?null:c.result?.assemblies[s.surface.id]}));
    }
    function renderPlacement() {
        $("placement").hidden=!placement;
        if (!placement) return;
        const p=placement, move=!!p.move;
        const field=(label,key,type)=>I.field(label,"placement",key,p[key],type,v.units);
        const wall=config().model.surfaces.find(s=>s.id===p.wall);
        $("placementTitle").textContent=(move?"Reposition "+p.name:"Place "+p.kind)+" · "+wall.name;
        sync($("placementFields"),
            field("Left offset","x","length")+field("Sill height","sill","length")+field("Width","width","length")+field("Height","height","length")+
            field("Whole-product U","u","u")+field("Product U basis","source"));
        for (const [key,value] of invalidDraftFields) {
            const input=$("placementFields").querySelector('[data-key="'+key+'"]');
            input.value=value;
            input.setAttribute("aria-invalid","true");
            input.setAttribute("aria-describedby","placementStatus");
        }
        sync($("placementActions"),I.btn("place",move?"Apply move":"Place "+p.kind)+
            I.btn("cancel",move?"Cancel move":p.placed?"Finish placement":"Cancel placement"));
    }
    function render() {
        reconcile();
        const c=config(),m=c.model,r=c.result,surfaces=m.surfaces.map(s=>[s.id,s.name]);
        $("projectLabel").textContent=editor.project.title+" / "+c.name;
        $("view").innerHTML=I.options([["axon","Axonometric"],...surfaces],v.orientation);
        $("units").value=v.units;
        $("assemblySurface").innerHTML=I.options(surfaces,v.surface);
        sync($("objects"),[["building","Zone geometry"],...surfaces,...m.openings.map(o=>[o.id,o.name]),["air","Air exchange"]].map(([id,name])=>object(id,name)).join(""));
        const inspection=I.properties(c,v);
        $("inspectorHeading").textContent=inspection.heading; sync($("propertyForm"),inspection.html);
        const detail=$("assemblyBody").querySelectorAll("details");
        const opened=[...detail].map(el=>el.open);
        sync($("assemblyBody"),I.construction(c,v));
        $("assemblyBody").querySelectorAll("details").forEach((el,i)=>el.open=opened[i]||false);
        const headline=r&&!modelEditPending()?(v.units==="si"?Number((r.heating/1000).toFixed(3))+" kW":q(r.heating,"power",5)):"Awaiting solve";
        $("modelMetrics").innerHTML=[["Heating requirement",headline],["Floor area",q(M.geometry(m).footprint,"area")],
            ["Opening area",q(M.geometry(m).openingArea,"area")]].map(([k,n])=>'<div><small>'+k+'</small><strong>'+I.esc(n)+'</strong></div>').join("");
        renderPlacement(); renderFeedback(); draw(); drawSection(); state();
        if (services) services.render();
        else $("resultBody").textContent=r?"Preliminary heating requirement · "+q(r.heating,"power",10):"";
    }
    function setSelection(id,orientation=true) {
        const m=config().model,o=m.openings.find(o=>o.id===id);
        v.selected=id;
        if (o || M.faces.includes(id)) {
            v.surface=o?o.wall:id;
            if (orientation && (v.orientation!=="axon" || !["south","east","roof"].includes(v.surface))) orient(v.surface);
        }
        if (orientation && (id==="air" || id==="building")) orient("axon");
        placement=null;inlineFeedback=null;
    }
    function resetView() {
        pending=null;v.heat=false;v.group="path";v.path=null;v.layer=null;
        setSelection(v.orientation==="axon"?"south":v.orientation,false); render();
    }
    function commit(fn) {
        if (editor.edit(fn)) { v.heat=false; services?.changed(); }
    }
    function assign(m,scope,key,value) {
        const {surface,assembly,path,layer,opening}=I.selected(m,v);
        if (scope==="surface" && key==="boundary") {
            surface.boundary=value;
            surface.temperature=["adiabatic","outdoor"].includes(value)?null:surface.temperature??m.outdoor;
        } else if (scope==="air" && key==="basis") {
            if (value!==m.air.basis) {
                const volume=M.geometry(m).volume;
                m.air.rate=value==="flow"?m.air.rate*volume:m.air.rate/volume;
                m.air.basis=value;
            }
        } else if (scope==="air" && key==="mode") {
            if (value==="total") {
                m.air.rate += m.air.ventilation/(m.air.basis==="ach"?M.geometry(m).volume:1);
                m.air.ventilation=0; m.air.recovery=0;
            }
            m.air.mode=value;
        } else if (scope==="supply") {
            m.period.supply=value===null?"delivered":key;
            m.period.performance=value;
        } else if (scope==="layer" && key==="method") {
            if (value==="direct") {
                layer.resistance=layer.thickness/layer.conductivity; delete layer.thickness; delete layer.conductivity;
            } else {
                const k=M.materials[0].conductivity;
                layer.thickness=layer.resistance*k; layer.conductivity=k; delete layer.resistance;
                layer.name=M.materials[0].name; layer.source=M.materials[0].source;
            }
        } else if (scope==="layer" && key==="preset") {
            if (value!=="") Object.assign(layer,M.materials[Number(value)]);
        } else if (scope==="path" && key==="fraction") {
            const balance=assembly.paths.find(other=>other.id!==path.id);
            balance.fraction=Number((balance.fraction+path.fraction-value).toPrecision(14)); path.fraction=value;
        } else {
            const target={model:m,geometry:m.geometry,surface,opening,air:m.air,layer,assembly,path,period:m.period,requirements:m.requirements}[scope];
            if (!target || !Object.hasOwn(target,key)) throw Error("Unknown engineering field.");
            target[key]=value;
            if (scope==="opening" && key==="u" || scope==="layer" && ["conductivity","resistance"].includes(key))
                target.source="User-entered property. Verify against the specified construction.";
        }
    }
    function finish() {
        if (!pending) return true;
        const input=pending,{scope,key}=input.dataset; pending=null;
        try {
            const value=I.read(input,v.units);
            if (scope==="placement") {
                invalidDraftFields.delete(key);
                if (key==="u" && placement.u!==value) placement.source="User-entered whole-product U.";
                placement[key]=value;
            }
            else if (scope==="view") { v[key]=value; v.layer=null; }
            else commit(m=>assign(m,scope,key,value));
            if (scope==="opening" && key==="wall") {v.surface=value;orient(value);}
            if (scope==="placement" && invalidDraftFields.size) {
                inlineFeedback={region:"placement",message:"Correct the highlighted fields before confirming.",error:true};
            } else inlineFeedback=null;
            render(); tell(""); return true;
        } catch(err) {
            if (scope==="placement") invalidDraftFields.set(key,input.value);
            reject(err,scope); render(); return false;
        }
    }
    const main=$("main");
    main.addEventListener("input",e=>{
        if (!e.target.dataset.scope) return;
        pending=e.target; state();
        if (modelEditPending()) {
            $("modelMetrics").firstElementChild.lastElementChild.textContent="Editing";
            if (v.heat) draw();
        }
    });
    main.addEventListener("change",e=>{
        if (!e.target.dataset.scope) return;
        pending=e.target; finish();
    });
    function chooseLayer(id,pathId) {
        if (pathId) v.path=pathId;
        const {assembly}=I.selected(config().model,v);
        if (assembly.insideLayers.some(l=>l.id===id)) v.group="inside";
        else if (assembly.outsideLayers.some(l=>l.id===id)) v.group="outside";
        else {
            const p=assembly.paths.find(p=>p.layers.some(l=>l.id===id));
            if (!p) return;
            v.path=p.id;v.group="path";
        }
        v.layer=id;
    }
    function startPlacement(kind,trigger,move=false) {
        const m=config().model, s=I.selected(m,v);
        const wall=move?s.opening.wall:M.walls.includes(v.surface)?v.surface:"south";
        const width=kind==="door"?1:1.2, height=kind==="door"?2:1;
        placement=move?{...s.opening,move:s.opening.id}:{kind,wall,x:0,sill:kind==="door"?0:.8,width,height,u:kind==="door"?2:1.6,
            source:"Illustrative whole-product U, workshop Example A."};
        invalidDraftFields.clear();
        placementTrigger=trigger;inlineFeedback=null;
        v.surface=wall;orient(wall);v.selected=move?s.opening.id:wall;
        tell("");
    }
    function commitPlacement() {
        if (invalidDraftFields.size) throw Error("Correct the highlighted fields before confirming.");
        const {kind,wall,x,sill,width,height,u,source,move}=placement;
        const id=move||P.uid();
        commit(m=>{
            if (move) {
                const o=m.openings.find(o=>o.id===id);
                Object.assign(o,{x,sill,width,height,u,source});
            } else {
                const number=m.openings.filter(o=>o.kind===kind).length+1;
                m.openings.push({id,kind,wall,x,sill,width,height,u,name:(kind==="door"?"Door ":"Window ")+number,
                    source,notes:""});
            }
        });
        v.selected=id;
        if (move) {placement=null;inlineFeedback=null;tell("Opening repositioned.");}
        else {
            placement.x=Number((x+width).toPrecision(12));
            placement.placed=true;
            inlineFeedback={region:"placement",message:"Opening placed. Choose another location or finish placement."};
        }
    }
    function action(k) {
        if (k==="place") { commitPlacement();return; }
        if (k==="cancel") { placement=null;inlineFeedback=null;tell("Placement finished.");return; }
        commit(m=>{
            const {surface,assembly:a,path:p,layer:l,list,opening:o}=I.selected(m,v), index=list.indexOf(l);
            if (k==="local") { P.duplicateAssembly(m,surface);v.layer=null;v.path=null; }
            else if (k==="remove-opening") { m.openings.splice(m.openings.indexOf(o),1);v.selected=o.wall;placement=null; }
            else if (k==="add-layer" || k==="copy-layer") {
                const next=k==="copy-layer"?{...l,id:P.uid()}:M.materialLayer(P.uid(),M.materials[0].name,.0127,M.materials[0].conductivity,M.materials[0].source);
                list.splice(index+1,0,next);v.layer=next.id;
            } else if (k==="remove-layer") {
                list.splice(index,1);
                v.layer=list[Math.min(index,list.length-1)]?.id ?? null;
            }
            else if (k==="up-layer" || k==="down-layer") list.splice(index+(k==="up-layer"?-1:1),0,list.splice(index,1)[0]);
            else if (k==="add-path") {
                const next={...p,id:P.uid(),name:"Secondary path",fraction:p.fraction*.15,layers:p.layers.map(l=>({...l,id:P.uid()}))};
                p.fraction-=next.fraction; a.paths.push(next);v.path=next.id;v.group="path";v.layer=null;
            } else if (k==="remove-path") {
                const balance=a.paths.find(s=>s!==p);balance.fraction+=p.fraction; a.paths.splice(a.paths.indexOf(p),1);v.path=balance.id;
            } else throw Error("Unknown modeling operation.");
        });
    }
    main.addEventListener("pointerdown",e=>{
        if (pending && e.target.closest("svg[data-wall],svg [data-object],svg [data-layer]")) e.preventDefault();
    });
    main.addEventListener("click",e=>{
        const svg=e.target.closest("#canvas svg"), point=placement&&svg?D.wallPoint(svg,e):null;
        const el=e.target.closest("[data-place],[data-action],[data-object],[data-layer]");
        if (!point && !el) return;
        const data={...el?.dataset};
        if (!finish()) return;
        try {
            if (point) {
                Object.assign(placement,point);
                invalidDraftFields.delete("x");invalidDraftFields.delete("sill");
                inlineFeedback=invalidDraftFields.size?{region:"placement",message:"Correct the highlighted fields before confirming.",error:true}:null;
            }
            else if (data.place) startPlacement(data.place,el);
            else if (data.action==="move") startPlacement(I.selected(config().model,v).opening.kind,el,true);
            else if (data.action) action(data.action);
            else if (data.layer) chooseLayer(data.layer,data.pathId);
            else if (data.object) {
                setSelection(data.object);
                if (el?.closest("#resultBody")) $("model").scrollIntoView();
            }
            render();
            if (data.place||data.action==="move") $("placementFields").querySelector("input").focus();
            else if (data.action==="cancel" || (data.action==="place"&&!placement)) placementTrigger?.focus({preventScroll:true});
        } catch(err) {reject(err,data.action==="place"?"placement":null);render();}
    });
    function travel(direction) {
        if (!finish() || !editor[direction]()) return;
        placement=null;inlineFeedback=null;v.heat=false;services?.changed();render();tell(direction==="undo"?"Model edit undone.":"Model edit restored.");
    }
    $("undo").onclick=()=>travel("undo"); $("redo").onclick=()=>travel("redo");
    document.addEventListener("keydown",e=>{
        if ($("studio-palette")?.open || e.defaultPrevented) return;
        if (e.key==="Escape" && (pending||placement)) {
            e.preventDefault();
            const wasPlacing=!!placement;
            pending=null;placement=null;inlineFeedback=null;render();tell("Uncommitted edit cancelled.");
            if (wasPlacing) placementTrigger?.focus({preventScroll:true});
            return;
        }
        if (e.key==="Enter" && e.target.matches("input[data-scope]")) { e.preventDefault();finish();return; }
        if ((e.key==="Enter"||e.key===" ") && e.target.matches("g[data-object],g[data-layer]")) {
            e.preventDefault();const {object,layer}=e.target.dataset;
            if (finish()) {if (object) setSelection(object);else chooseLayer(layer,e.target.dataset.pathId);render();
                const attr=object?"data-object":"data-layer";main.querySelector('svg ['+attr+'="'+(object||layer)+'"]')?.focus();}
            return;
        }
        if (e.target.closest("input,textarea,select,[contenteditable=true]")||!(e.ctrlKey||e.metaKey)||e.altKey) return;
        const key=e.key.toLowerCase();
        if (key==="z"||key==="y") {e.preventDefault();travel(key==="y"||e.shiftKey?"redo":"undo");}
    });
    $("analysisForm").onsubmit=e=>{
        e.preventDefault(); if (!finish()) return;
        try {editor.solve(); inlineFeedback=null;services?.changed();render();tell("Current configuration solved.");} catch(err) {tell(err.message,true);}
    };
    $("units").onchange=e=>{const value=e.target.value;if(finish()){v.units=value;saveView();render();}};
    $("view").onchange=e=>{const value=e.target.value;if(finish()){
        placement=null;inlineFeedback=null;orient(value);
        if(value!=="axon")setSelection(value,false);
        render();
    }};
    $("assemblySurface").onchange=e=>{const value=e.target.value;if(finish()){setSelection(value);render();}};
    $("heatView").onclick=()=>{if(finish()){v.heat=!v.heat;render();}};
    if (window.BuildingThermalWorkspace) services=BuildingThermalWorkspace.attach({editor,v,render,resetView,finish,commit,tell,setSelection,sync});
    render();
    if (window.ResizeObserver) {
        let lastWidth=0;
        new ResizeObserver(([entry])=>{const w=entry.contentRect.width;if(w!==lastWidth){lastWidth=w;draw();drawSection();}}).observe($("canvas"));
    }
})();
