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
        return { get project() { return project; }, active, edit, solve,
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
    root.BuildingThermalProject = { editor, fresh, clone, freeze, uid, duplicateAssembly };
})(typeof window !== "undefined" ? window : globalThis);
