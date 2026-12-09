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
        const scale = Math.min((W-(view.compact?104:148))/(l+.64*w),(H-104)/(.23*l+.42*w+h));
        const fullWidth = scale*(l+.64*w), fullHeight = scale*(.23*l+.42*w+h);
        const ox = (W-fullWidth)/2, oy = (H-fullHeight)/2+scale*(h+.42*w)-3;
        const p = (x,y,z) => [ox + scale*(x+.64*y), oy + scale*(.23*x-.42*y-z)];
        const south = (x,z) => p(x,0,z), east = (x,z) => p(l,x,z);
        facade(g,"south",south,l,h,m.openings,view);
        facade(g,"east",east,w,h,m.openings,view);
        const roof = target(g,"roof","Select roof or ceiling",view);
        roof.polygon([p(0,0,h),p(l,0,h),p(l,w,h),p(0,w,h)],"bt-face bt-roof");
        for (let i=1; i<14; i++) roof.line(...p(l*i/14,0,h),...p(l*i/14,w,h),"bt-roof-seam");
        const q = n => U.quantity(n,"length",view.units,4);
        g.dimension(...p(0,0,0),...p(l,0,0),q(l),{offset:20});
        g.dimension(...p(l,0,0),...p(l,w,0),q(w),{offset:21});
        // Place the vertical dimension on the left, away from the depth dimension.
        g.dimension(...p(0,0,0),...p(0,0,h),q(h),{offset:-11});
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
        const W = view.compact ? 410 : 740, H = 64 + 68*a.paths.length;
        const g = scene(doc,W,H,"Assembly thermal paths, interior to boundary. Layer widths illustrative.",view);
        text(g,12,21,"INTERIOR","bt-drawing-key","start"); text(g,W-12,21,"BOUNDARY","bt-drawing-key","end");
        const groups = M.layerGroups(a), maxPathLayers = Math.max(1,...a.paths.map(p=>p.layers.length));
        const count = a.insideLayers.length + maxPathLayers + a.outsideLayers.length;
        const band = (W-40)/count;
        function layer(l,x,y,w,n) {
            const part = target(g,l.id,"Select "+l.name,view,"layer");
            part.rect(x,y,w,32,"bt-face bt-layer bt-material-"+(n%4));
            const hatch = g.hatchPattern();
            part.el("rect",{x,y,width:w,height:32,fill:"url(#"+hatch+")",opacity:.5});
            const label = l.name.length > w/7 ? l.name.slice(0,Math.max(0,Math.floor(w/7)-1))+"…" : l.name;
            if (w>24) text(part,x+w/2,y+21,label,"bt-layer-label");
        }
        a.paths.forEach((p,i) => {
            const y = 48 + i*68;
            text(g,20,y-7,p.name+" · "+U.quantity(p.fraction,"percent"),"bt-path-name","start");
            let x=20;
            for (const l of groups[0]) { layer(l,x,y,band,0); x+=band; }
            const pathWidth = maxPathLayers*band;
            p.layers.forEach((l,j)=>layer(l,x+j*pathWidth/p.layers.length,y,pathWidth/p.layers.length,j+1+i));
            x += pathWidth;
            for (const l of a.outsideLayers) { layer(l,x,y,band,3); x+=band; }
        });
        const flux = view.response?.paths.find(p=>p.id===view.path)?.flux;
        if (Number.isFinite(flux)) {
            const label = flux===0 ? "Zero heat flux" : flux>0 ? "Heat flow → boundary" : "Heat flow ← interior";
            text(g,W/2,H-9,label+" · "+U.quantity(Math.abs(flux),"flux",view.units,4),"bt-path-name");
        }
        return g.svg;
    }
    root.BuildingThermalDiagram = { building, elevation, section, wallPoint };
})(window);
