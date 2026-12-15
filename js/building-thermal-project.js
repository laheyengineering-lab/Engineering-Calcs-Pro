// One validated model replacement per committed edit. View state has no physical history.
(function (root) {
    "use strict";
    const M = root.BuildingThermalModel;
    const clone = value => JSON.parse(JSON.stringify(value));
    const uid = () => "BT-" + (root.crypto?.randomUUID?.() || Date.now().toString(36) + "-" + Math.random().toString(36).slice(2));
    function freeze(value) {
        if (value && typeof value === "object" && !Object.isFrozen(value)) {
            Object.values(value).forEach(freeze);
            Object.freeze(value);
        }
        return value;
    }
    function fresh(kind = "empty") {
        const id = uid(), model = freeze(M.example(kind));
        const result = kind === "empty" ? null : freeze(M.solve(model));
        return { id: uid(), title: kind === "empty" ? "Building project" : "Conditioned workshop", description: "", notes: "",
            activeId: id, baselineId: id, configurations: [{ id, name: "Baseline", model, result, status: result ? "solved" : "draft" }] };
    }
    const STORAGE_KEY = "formulaFoundry.buildingThermalStudioProject", MAX_BYTES = 2 * 1024 * 1024;
    const fields = (o, keys) => o && typeof o === "object" && !Array.isArray(o) && Object.keys(o).length === keys.length && keys.every(k=>Object.hasOwn(o,k));
    const short = (v,n) => typeof v === "string" && v.length <= n;
    function size(source) {
        if (typeof source !== "string" || source.length > MAX_BYTES || new Blob([source]).size > MAX_BYTES)
            throw Error("Building Thermal projects must fit within 2 MiB.");
        return source;
    }
    function serialize(project) {
        return size(JSON.stringify({workflowId:"building-thermal-studio",schemaVersion:1,modelVersion:1,
            project:{...project,configurations:project.configurations.map(({id,name,model,status})=>({id,name,model,status}))}},null,2));
    }
    function parse(source) {
        size(source);
        let envelope;
        try { envelope=JSON.parse(source); } catch { throw Error("Invalid Building Thermal project JSON."); }
        if (!fields(envelope,["workflowId","schemaVersion","modelVersion","project"]) || envelope.workflowId!=="building-thermal-studio" ||
            envelope.schemaVersion!==1 || envelope.modelVersion!==1) throw Error("Unsupported workflow or schema version.");
        const p=envelope.project;
        if (!fields(p,["id","title","description","notes","activeId","baselineId","configurations"]) || !M.validId(p.id) ||
            !short(p.title,100) || !short(p.description,400) || !short(p.notes,800) || !Array.isArray(p.configurations) ||
            !p.configurations.length || p.configurations.length>8) throw Error("Invalid project metadata or configuration count.");
        const ids=new Set();
        for (const c of p.configurations) {
            if (!fields(c,["id","name","model","status"]) || !M.validId(c.id) || ids.has(c.id) || !short(c.name,70) ||
                !c.name.trim() || !["edited","draft","solved"].includes(c.status)) throw Error("Invalid or duplicate configuration.");
            ids.add(c.id);
            const checked=M.solve(c.model);
            c.result=c.status==="solved"?freeze(checked):null;
            freeze(c.model);
        }
        if (!ids.has(p.activeId) || !ids.has(p.baselineId)) throw Error("Unknown active or baseline configuration.");
        return p;
    }
    function editor(kind) {
        let project = fresh(kind);
        const past = [], future = [];
        const active = () => project.configurations.find(c => c.id === project.activeId);
        function clearHistory() { past.length = future.length = 0; }
        function apply(model) { Object.assign(active(), { model, result: null, status: "edited" }); }
        function edit(fn) {
            const old = active().model, next = clone(old);
            fn(next);
            // Check derived quantities too, before admitting a transaction or discarding a current result.
            M.solve(next);
            if (JSON.stringify(next) === JSON.stringify(old)) return false;
            past.push(old);
            if (past.length > 50) past.shift();
            future.length = 0;
            apply(freeze(next));
            return true;
        }
        function travel(from, to) {
            if (!from.length) return false;
            to.push(active().model);
            apply(from.pop());
            return true;
        }
        function solve() {
            const c = active();
            c.result = freeze(M.solve(c.model));
            c.status = "solved";
            return c.result;
        }
        function activate(id) {
            if (!project.configurations.some(c=>c.id===id)) throw Error("Unknown configuration.");
            project.activeId=id; clearHistory();
        }
        function duplicate() {
            if (project.configurations.length>=8) throw Error("A project supports up to eight alternatives.");
            const c=active(), id=uid();
            project.configurations.push({id,name:c.name.slice(0,62)+" (copy)",model:freeze(clone(c.model)),status:"draft",result:null});
            activate(id);
        }
        function rename(name) {
            if (!short(name,70) || !name.trim()) throw Error("Enter a configuration name of 1–70 characters.");
            active().name=name.trim();
        }
        function remove() {
            if (project.activeId===project.baselineId) throw Error("Choose another baseline before deleting this configuration.");
            project.configurations=project.configurations.filter(c=>c.id!==project.activeId);
            activate(project.baselineId);
        }
        function loadExample(kind) {
            const model=M.example(kind);
            Object.assign(active(),{model:freeze(model),status:"draft",result:null});clearHistory();solve();
        }
        return { activate, duplicate, rename, remove, loadExample, baseline() { project.baselineId=project.activeId; },
            reset() { project=fresh();clearHistory(); }, restore(source) { project=parse(source);clearHistory(); },
            get project() { return project; }, active, edit, solve,
            get canUndo() { return !!past.length; }, get canRedo() { return !!future.length; },
            undo: () => travel(past, future), redo: () => travel(future, past) };
    }
    function duplicateAssembly(m, surface) {
        const copy = clone(m.assemblies.find(a => a.id === surface.assembly));
        copy.id = uid(); copy.name = copy.name.slice(0, 52) + " (local)";
        for (const path of copy.paths) path.id = uid();
        for (const group of M.layerGroups(copy)) for (const layer of group) layer.id = uid();
        m.assemblies.push(copy);
        surface.assembly = copy.id;
        return copy;
    }
    root.BuildingThermalProject = { editor, fresh, clone, freeze, uid, duplicateAssembly, STORAGE_KEY, MAX_BYTES, parse, serialize };
})(typeof window !== "undefined" ? window : globalThis);
