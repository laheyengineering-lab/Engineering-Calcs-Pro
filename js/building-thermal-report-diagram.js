// The report renderer reads captured geometry and profile samples only.
(function (root) {
    "use strict";
    const registry=root.FormulaFoundryCalculatorDiagrams, D=root.FormulaFoundryDiagram, T=registry.T;
    const walls=["south","east","north","west"];
    function describe(m,units) {
        return {...m.geometry,units,rectangles:m.openings.map(o=>[o.x,o.sill,o.width,o.height]),
            hosts:m.openings.map(o=>walls.indexOf(o.wall)),doors:m.openings.map(o=>Number(o.kind==="door"))};
    }
    function valid(v) {
        if (![v.length,v.width,v.height].every(n=>n>0) || !v.units || !v.rectangles || !v.hosts || !v.doors ||
            v.rectangles.length!==v.hosts.length || v.hosts.length!==v.doors.length) return false;
        const earlier=[];
        return v.rectangles.every(([x,sill,width,height],i)=>{
            const index=v.hosts[i], opening={x,sill,width,height,wall:walls[index]};
            if (!Number.isInteger(index) || !opening.wall || ![0,1].includes(v.doors[i]) ||
                x<0 || sill<0 || width<=0 || height<=0 || !root.BuildingThermalModel.contained(v,opening) ||
                earlier.some(other=>root.BuildingThermalModel.overlaps(other,opening))) return false;
            earlier.push(opening);
            return true;
        });
    }
    registry.register("building-thermal-studio",{title:"Building envelope",caption:"Southeast axonometric. Opening dimensions and hosts are recorded in the schedule.",
        schema:{length:T.pos(),width:T.pos(),height:T.pos(),units:T.pick(["si","us"]),rectangles:T.rows(64,4),hosts:T.nums(64),doors:T.nums(64)},validate:valid,
        build(doc,v) {
            if (!valid(v)) return D.scene(doc,{size:[600,160],label:"Invalid envelope geometry"}).svg;
            const openings=v.rectangles.map(([x,sill,width,height],i)=>({x,sill,width,height,wall:walls[v.hosts[i]],kind:v.doors[i]?"door":"window"}));
            return root.BuildingThermalDiagram.building(doc,{geometry:v,openings},{static:true,units:v.units});
        }});
    registry.register("building-thermal-path",{title:"Assembly temperature section",caption:"South wall, first complete path, interior to boundary. Intermediate stations are the inside surface and successive layer faces. Horizontal spacing is illustrative.",
        schema:{temperatures:T.nums(64),unit:T.pick(["°C","°F"]),path:T.str(64)},
        validate:v=>v.temperatures?.length>=4 && v.unit && !!v.path,
        build(doc,v) {
            const g=D.scene(doc,{size:[700,144],label:"Captured interface temperatures",className:"bt-drawing"});
            const t=v.temperatures||[]; if(t.length<2) return g.svg;
            const min=Math.min(...t),max=Math.max(...t);
            const points=t.map((n,i)=>[48+604*i/(t.length-1),max===min?81:106-(n-min)/(max-min)*54]);
            g.text(20,22,"South wall · "+v.path+" · "+v.unit,{cls:"bt-path-name"});
            g.polyline(points,"ff-outline");
            points.forEach(([x,y],i)=>{g.circle(x,y,3,"ff-pivot");if(i===0||i===t.length-1||t.length<9) g.text(x,y-8,String(Number(t[i].toFixed(2))),{anchor:"middle",cls:"bt-path-name"});});
            g.text(22,132,"Indoor air",{cls:"bt-path-name"});g.text(677,132,"Boundary",{anchor:"end",cls:"bt-path-name"});
            return g.svg;
        }});
    root.BuildingThermalReportGeometry={describe};
})(window);
