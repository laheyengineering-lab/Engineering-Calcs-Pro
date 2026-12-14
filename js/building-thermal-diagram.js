// Shared engineering drawing primitives serve the editable view and static report.
(function (root) {
    "use strict";
    const D = root.FormulaFoundryDiagram, M = root.BuildingThermalModel, U = root.BuildingThermalUnits;
    function target(g, id, label, view, type = "object") {
        if (view.static) return g.group("bt-part");
        const selected = type === "layer" ? view.layer === id : view.selected === id;
        return g.group("bt-part" + (selected ? " bt-selected" : ""), { ["data-" + type]: id, tabindex: 0,
            role: "button", "aria-label": label, "aria-pressed": selected });
    }
    const text = (g, x, y, value, cls = "bt-label", anchor = "middle") => g.text(x, y, value, {cls, anchor});
    function scene(doc, w, h, label, view) {
        const g = D.scene(doc, {size: [w,h], label, title: label, className: "bt-drawing"});
        if (!view.static) g.svg.setAttribute("role", "group");
        return g;
    }
    // Opening positions are measured left-to-right looking at each wall from outside.
    function facade(g, wall, point, length, height, openings, view) {
        const corners = (x, z, w, h) => [point(x,z), point(x+w,z), point(x+w,z+h), point(x,z+h)];
        const face = target(g, wall, "Select " + wall + " wall", view);
        face.polygon(corners(0,0,length,height), "bt-face bt-" + wall);
        for (let i = 1; i < 20; i++) {
            const x = length * i / 20;
            face.line(...point(x,0),...point(x,height),"bt-seam");
        }
        face.line(...point(0,height*.96),...point(length,height*.96),"bt-rim");
        face.line(...point(0,height*.05),...point(length,height*.05),"bt-rim");
        for (const o of openings.filter(o => o.wall === wall)) {
            const part = target(g, o.id, "Select " + o.name, view);
            if (view.conflict?.highlight===o.id) {
                part.parent.classList.add("bt-conflicting-opening");
                part.parent.setAttribute("aria-label",o.name+" · opening conflict");
            }
            part.polygon(corners(o.x,o.sill,o.width,o.height), "bt-face bt-" + o.kind);
            const inner = (fx,fz) => point(o.x + fx*o.width,o.sill + fz*o.height);
            if (o.kind === "window") {
                part.line(...inner(.5,0),...inner(.5,1),"bt-mullion");
                part.line(...inner(.06,.68),...inner(.34,.96),"bt-glint");
                part.line(...inner(.59,.15),...inner(.8,.36),"bt-glint");
            } else {
                part.line(...inner(.1,.12),...inner(.1,.92),"bt-rim");
                part.line(...inner(.1,.92),...inner(.91,.92),"bt-rim");
                part.circle(...inner(.78,.48),2,"bt-handle");
            }
        }
    }
    function heatArrow(g, x, y, dx, dy, component, system) {
        if (!component) return;
        const v = component.watts, start = [x,y], end = [x+dx,y+dy];
        const a = v < 0 ? end : start, b = v < 0 ? start : end;
        const label = U.quantity(Math.abs(v),"power",system,3) + (v ? (v > 0 ? " out" : " in") : "");
        const group = g.group("bt-thermal-arrow " + (v < 0 ? "bt-inward" : "bt-outward"));
        if (v) group.arrow(...a,...b,{kind:"flow"});
        text(group,end[0],end[1] + (dy > 0 ? 15 : -6),label,"bt-heat-label");
    }
    function building(doc, m, view = {}) {
        const {length:l,width:w,height:h} = m.geometry;
        const W = view.compact ? 410 : 760, H = view.compact ? 302 : 334;
        const g = scene(doc,W,H,"Axonometric building envelope viewed from the southeast",view);
        const scale = Math.min((W-(view.compact?128:148))/(l+.64*w),(H-104)/(.23*l+.42*w+h));
        const fullWidth = scale*(l+.64*w), fullHeight = scale*(.23*l+.42*w+h);
        const ox = (W-fullWidth)/2+(view.compact?7:0), oy = (H-fullHeight)/2+scale*(h+.42*w)-3;
        const p = (x,y,z) => [ox + scale*(x+.64*y), oy + scale*(.23*x-.42*y-z)];
        const south = (x,z) => p(x,0,z), east = (x,z) => p(l,x,z);
        if (view.selected==="building" && !view.static) {
            g.polygon([p(0,0,0),p(l,0,0),p(l,w,0),p(0,w,0)],"bt-zone-outline");
        }
        facade(g,"south",south,l,h,m.openings,view);
        facade(g,"east",east,w,h,m.openings,view);
        const roof = target(g,"roof","Select roof or ceiling",view);
        roof.polygon([p(0,0,h),p(l,0,h),p(l,w,h),p(0,w,h)],"bt-face bt-roof");
        for (let i=1; i<14; i++) roof.line(...p(l*i/14,0,h),...p(l*i/14,w,h),"bt-roof-seam");
        const q = n => U.quantity(n,"length",view.units,4);
        const dimensions=target(g,"building","Select building geometry",view);
        dimensions.dimension(...p(0,0,0),...p(l,0,0),(view.static?"":"S · ")+q(l),{offset:20});
        dimensions.dimension(...p(l,0,0),...p(l,w,0),(view.static?"":"E · ")+q(w),{offset:21});
        // Place the vertical dimension on the left, away from the depth dimension.
        dimensions.dimension(...p(0,0,0),...p(0,0,h),q(h),{offset:-11});
        if (!view.static) {
            const air=target(g,"air","Inspect outdoor air exchange",view);
            air.rect(8,6,view.selected==="air" && view.result ? 155 : 127,25,"bt-face bt-air-box",{rx:3});
            const inbound=view.result?.air<0;
            air.arrow(inbound?30:14,19,inbound?14:30,19,{kind:"flow"});
            const readout=view.selected==="air" && view.result?"Air · "+U.quantity(view.result.air,"power",view.units,4):"Air exchange";
            text(air,38,23,readout,"bt-path-name","start");
        }
        if (view.heat && view.result) {
            const row = id => view.result.components.find(c=>c.id===id);
            heatArrow(g,...p(l*.50,w*.54,h),0,-30,row("roof"),view.units);
            heatArrow(g,...p(l*.43,0,h*.5),-12,23,row("south"),view.units);
            heatArrow(g,...p(l,w*.50,h*.5),15,20,row("east"),view.units);
        }
        return g.svg;
    }
    function elevation(doc, m, face, view) {
        const W = view.compact ? 410 : 760, H = view.compact ? 302 : 334;
        const wall = M.walls.includes(face), l = wall ? M.span(m.geometry,face) : m.geometry.length;
        const h = wall ? m.geometry.height : m.geometry.width;
        const g = scene(doc,W,H,face + (wall ? " exterior wall elevation" : " plan"),view);
        const scale = Math.min((W-124)/l,(H-94)/h), x0 = (W-l*scale)/2+8, z0 = (H+h*scale)/2-5;
        const p = (x,z) => [x0+x*scale,z0-z*scale];
        if (wall) facade(g,face,p,l,h,m.openings,view);
        else target(g,face,"Select "+face,view).rect(x0,z0-h*scale,l*scale,h*scale,"bt-face bt-"+face);
        g.dimension(...p(0,0),...p(l,0),U.quantity(l,"length",view.units),{offset:20});
        g.dimension(...p(0,0),...p(0,h),U.quantity(h,"length",view.units),{offset:-12});
        if (view.heat) heatArrow(g,...p(l*.5,h*.52),0,-23,view.result?.components.find(c=>c.id===face),view.units);
        if (view.placement && wall) {
            const o=view.placement, coords=[o.x,o.sill,o.width,o.height].map(n=>n*scale);
            if (coords.every(Number.isFinite) && o.width>0 && o.height>0) {
                const [x,y]=p(o.x,o.sill+o.height);
                if ([x,y].every(Number.isFinite)) g.rect(x,y,o.width*scale,o.height*scale,
                    "bt-opening-draft"+(view.invalidPlacement?" bt-invalid-draft":""));
            }
        }
        if (wall && view.conflict?.wall===face && view.conflict.edge) {
            const start=view.conflict.edge==="top"?p(0,h):p(l,0);
            g.line(...start,...p(l,h),"bt-conflicting-edge");
        }
        if (wall) Object.assign(g.svg.dataset,{x0,z0,scale,wall:face});
        return g.svg;
    }
    function wallPoint(svg, event) {
        if (!svg?.dataset.wall || !svg.getScreenCTM()) return null;
        const p = svg.createSVGPoint(); p.x = event.clientX; p.y = event.clientY;
        const local = p.matrixTransform(svg.getScreenCTM().inverse());
        const {x0,z0,scale} = svg.dataset;
        return { x: Number(((local.x-x0)/scale).toFixed(4)), sill: Number(((z0-local.y)/scale).toFixed(4)) };
    }
    function section(doc, a, view) {
        const maxColumns = a.insideLayers.length + Math.max(1,...a.paths.map(p=>p.layers.length)) + a.outsideLayers.length;
        const W = Math.max(view.compact ? 400 : 600, maxColumns*116+40), H = 66 + 118*a.paths.length;
        const g = scene(doc,W,H,"Assembly paths from interior to boundary. Layer thickness is bounded for legibility.",view);
        if (maxColumns>3) g.svg.style.minWidth = (maxColumns*108)+"px";
        text(g,16,22,"INTERIOR","bt-drawing-key","start");
        text(g,W-16,22,"BOUNDARY","bt-drawing-key","end");
        // Bound the drawn widths so thin membranes and directly entered resistances remain selectable.
        const weight = l => l.thickness ? Math.max(1,Math.min(2.6,Math.sqrt(l.thickness/.025))) : 1.3;
        const sum = stack => stack.reduce((v,l)=>v+weight(l),0);
        const middle = Math.max(1,...a.paths.map(p=>sum(p.layers)));
        const scale = (W-36)/(sum(a.insideLayers)+middle+sum(a.outsideLayers));
        function layer(l,x,y,width,region,path,commonIndex) {
            const part = target(g,l.id,"Select "+l.name+" in "+path.name,view,"layer");
            part.parent.dataset.pathId = path.id;
            const code = l.resistance!=null ? 3 : region==="path" ? 1+commonIndex%2 : 0;
            part.rect(x,y,width,48,"bt-face bt-layer bt-material-"+code);
            if (code===1 || code===2) {
                for (let i=0;i<Math.floor(width/14);i++) {
                    const left=x+3+i*14;
                    part.polyline([[left,y+43],[left+6,y+30],[left+1,y+17],[left+7,y+5]],"bt-fiber");
                }
            } else part.el("rect",{x,y,width,height:48,fill:"url(#"+g.hatchPattern()+")",opacity:.55});
            const limit=Math.max(2,Math.floor(width/7.5));
            const label=l.name.length>limit?l.name.slice(0,limit-1)+"…":l.name;
            text(part,x+width/2,y+22,label,"bt-layer-label");
            text(part,x+width/2,y+39,l.resistance!=null?"Direct R":U.quantity(l.thickness,"thickness",view.units,4),"bt-layer-value");
            const r=l.resistance??l.thickness/l.conductivity;
            text(g,x+width/2,y+65,"R "+Number(U.fromSI(r,"r",view.units).toPrecision(4)),"bt-path-name");
            const profile=view.response?.paths.find(p=>p.id===path.id)?.profile.find(record=>record.id===l.id);
            if (profile) text(g,x+width/2,y+81,"Face "+U.quantity(profile.temperature,"temperature",view.units,4),"bt-path-name");
        }
        a.paths.forEach((p,i)=>{
            const y=52+i*118;
            text(g,18,y-8,p.name+" · "+U.quantity(p.fraction,"percent")+" of area","bt-path-name","start");
            let x=18;
            const stack=(layers,factor,region)=>layers.forEach(l=>{
                const w=weight(l)*factor;
                layer(l,x,y,w,region,p,i);
                x+=w;
            });
            stack(a.insideLayers,scale,"common");
            const middleStart=x;
            if (p.layers.length) stack(p.layers,middle*scale/sum(p.layers),"path");
            x=middleStart+middle*scale;
            stack(a.outsideLayers,scale,"common");
        });
        const flux=view.response?.paths.find(p=>p.id===view.path)?.flux;
        const legend="Layer R · "+U.unit("r",view.units);
        text(g,16,H-10,legend,"bt-path-name","start");
        if (Number.isFinite(flux)) {
            const sign=flux===0?"Zero flux":flux>0?"Outward →":"← Inward";
            text(g,W-16,H-10,sign+" "+U.quantity(Math.abs(flux),"flux",view.units,4),"bt-path-name","end");
        }
        return g.svg;
    }
    root.BuildingThermalDiagram = { building, elevation, section, wallPoint };
})(window);
