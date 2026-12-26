// Calculator preferences are separate from projects, reports and studio settings.
const WorkbenchPreferences = (() => {
    const key = "formulaFoundry.workbench.v1";
    const fresh = () => ({ length: "", recents: [], favorites: [], tools: {} });
    const isObject = (value) => value && typeof value === "object" && !Array.isArray(value);
    const validIds = new Set(calculators.filter((tool) => tool.status !== "coming-soon").map((tool) => tool.id));
    let state = fresh();
    let available = true;

    function storage() {
        return window.localStorage;
    }

    function load() {
        try {
            const saved = JSON.parse(storage().getItem(key));
            available = true;
            state = fresh();
            if (!isObject(saved)) return;
            if (["mm", "in"].includes(saved.length)) state.length = saved.length;
            for (const name of ["recents", "favorites"]) {
                if (Array.isArray(saved[name])) state[name] = [...new Set(saved[name].filter((id) => validIds.has(id)))];
            }
            if (isObject(saved.tools)) {
                for (const id of validIds) if (isObject(saved.tools[id])) state.tools[id] = saved.tools[id];
            }
        } catch (error) {
            if (!(error instanceof SyntaxError)) available = false;
        }
    }
    load();

    function save() {
        try {
            storage().setItem(key, JSON.stringify(state));
            available = true;
        } catch {
            available = false;
        }
    }

    function clear() {
        state = fresh();
        save();
    }

    function visit(id) {
        if (!validIds.has(id)) return;
        state.recents = [id, ...state.recents.filter((recent) => recent !== id)].slice(0, 8);
        save();
    }

    return { get state() { return state; }, get available() { return available; }, load, save, clear, visit };
})();
