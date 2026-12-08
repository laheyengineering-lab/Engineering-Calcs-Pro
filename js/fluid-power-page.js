(function () {
    "use strict";
    const P = window.FluidPowerProject, M = window.FluidPowerModel, I = window.FluidPowerInspector;
    const D = window.FluidPowerDiagram, R = window.FluidPowerResults;
    const $ = id => document.getElementById(id);
    let editor = P.editor();
    const config = () => editor.active();
    let selected = "cylinder", cursor = 0, frame = 0, pending = null, dirty = false;
    let studyModel = null, studyUnits = null;
    const form = $("propertyForm");
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    function tell(message, error = false) {
        $("feedback").textContent = message;
        $("feedback").dataset.error = String(error);
    }
    try {
        const saved = localStorage.getItem(P.STORAGE_KEY);
        if (saved) editor.restore(saved);
        else {
            editor.loadExample("hydraulic");
            editor.project.title = "Hydraulic indexing slide";
        }
    } catch (e) { $("saveStatus").textContent = "Local project unavailable. " + e.message; }

    function addSelectors(host, collection) {
        for (const id of Object.keys(collection)) {
            const b = document.createElement("button"); b.type = "button"; b.dataset.select = id;
            host.append(b);
        }
    }
    addSelectors($("objects"), I.components); addSelectors($("designTools"), I.design); addSelectors($("stages"), I.stages);
    const selectors = [...document.querySelectorAll("[data-select]")];
    const modelButtons = [...document.querySelectorAll("[data-mode]")];
    function paused() {
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        $("play").hidden = false; $("pause").hidden = true;
        $("play").textContent = reduced?.matches ? "Next stage" : "▶ Play";
        $("previewPlay").textContent = reduced?.matches ? "Next stage" : "Play cycle";
        $("previewPlay").setAttribute("aria-label", reduced?.matches ? "Step through cycle preview" : "Play cycle preview");
    }
    function state() {
        const c = config(), r = c.result;
        const failures = r?.requirements.filter(req => req.status === "not met").length || 0;
        const status = pending ? "Editing" : c.status === "solved" ? (failures ? "unmet" : "solved") : c.status;
        $("modelStatus").dataset.state = status;
        $("modelStatus").textContent = pending ? "Editing property" : r
            ? "Solved" + (failures ? " · " + failures + " unmet" : "") : c.status === "draft" ? "Ready to solve" : "Inputs changed";
        $("resultStatus").textContent = pending ? "Finish the current property edit to review the response." :
            r ? (c.model.mode === "hydraulic" ? "Motion-only supply duty. Standby, bypass and holding power during dwell are unspecified."
                : "Swept-volume demand at " + P.quantity(c.model.pneumatic.reference, "absolutePressure", c.units) + " absolute and " +
                    P.quantity(c.model.pneumatic.referenceTemperature, "temperature", c.units) + ". Stroke-average flow excludes transient filling.") : "";
        $("resultBody").hidden = Boolean(pending);
        $("addReport").disabled = Boolean(pending || !r);
        $("previewPlay").disabled = $("previewCursor").disabled = $("play").disabled = $("cursor").disabled = $("reset").disabled = $("profile").disabled = Boolean(pending || !r);
        $("undo").disabled = !editor.canUndo; $("redo").disabled = !editor.canRedo;
    }
    function options() {
        return { editable: true, selected, time: cursor, units: config().units, profile: $("profile").value };
    }
    const compact = host => host.clientWidth > 0 && host.clientWidth < 640;
    function draw() {
        const { model, result } = config(), view = options();
        $("canvas").replaceChildren(D.schematic(document, model, result, { ...view, compact: compact($("canvas")) }));
        $("cycleChart").replaceChildren(D.cycle(document, model, result, { ...view, compact: compact($("cycleChart")) }));
        const current = result && M.sample(result, cursor);
        $("stageReadout").textContent = current ? I.stages[current.stage.id] + " · " + P.quantity(current.position, "dimension", config().units) : "Geometry preview";
        $("cursor").max = result?.cycle.time || 1;
        $("cursor").value = cursor;
        $("timeReading").textContent = result ? Number(cursor.toFixed(3)) + " / " + P.quantity(result.cycle.time, "time") : "Awaiting solve";
        $("previewCursor").max = $("cursor").max;
        $("previewCursor").value = cursor;
        $("previewTime").textContent = $("timeReading").textContent;
        for (const control of [$("cursor"), $("previewCursor")]) control.setAttribute("aria-valuetext", $("timeReading").textContent);
        for (const b of $("stages").children) b.classList.toggle("fp-current-stage", current?.stage.id === b.dataset.select);
    }
    function renderInspector(keepInputs = false) {
        const c = config();
        $("inspectorHeading").textContent = I.name(selected, c.model.mode);
        $("componentType").textContent = Object.hasOwn(I.stages, selected) ? "Cycle stage" : Object.hasOwn(I.design, selected) ? "Design check" : "Component";
        if (!keepInputs) { I.render(form, selected, c); return; }
        // Keep focused numerical controls attached across change/Tab events so
        // native editing and sequential keyboard navigation retain their targets.
        const draft = document.createElement("form");
        I.render(draft, selected, c);
        const old = [...form.children], fresh = [...draft.children];
        if (old.length !== fresh.length) { form.replaceChildren(...fresh); return; }
        for (const [i, el] of fresh.entries()) {
            const oldField = old[i].querySelector("[data-path]"), newField = el.querySelector("[data-path]");
            if (!oldField || !newField || oldField.dataset.path !== newField.dataset.path) old[i].replaceWith(el);
            else {
                if (oldField.value !== newField.value) oldField.value = newField.value;
                oldField.readOnly = newField.readOnly;
                oldField.checked = newField.checked;
            }
        }
    }
    function render(keepInputs = false) {
        const c = config(), p = editor.project;
        for (const b of selectors) {
            const id = b.dataset.select, stage = c.result?.cycle.stages.find(s => s.id === id);
            b.setAttribute("aria-pressed", String(id === selected));
            b.textContent = I.name(id, c.model.mode) + (stage ? " · " + P.quantity(stage.duration,"time",c.units) : "");
        }
        for (const b of modelButtons) b.setAttribute("aria-pressed", String(b.dataset.mode === c.model.mode));
        $("units").value = c.units;
        $("projectLabel").textContent = (p.title || "Actuator project") + " / " + c.name;
        for (const [id, key] of [["projectTitle","title"],["projectDescription","description"],["projectNotes","notes"]])
            $(id).value = p[key];
        $("configSelect").replaceChildren(...p.configurations.map(item => new Option(item.name + (item.id === p.baselineId ? " · baseline" : ""), item.id)));
        $("configSelect").value = c.id; $("configName").value = c.name;
        $("duplicate").disabled = p.configurations.length >= P.MAX_CONFIGS;
        $("baseline").disabled = $("deleteConfig").disabled = p.activeId === p.baselineId;
        state(); draw(); renderInspector(keepInputs);
        R.renderResults($("resultBody"), c);
        R.renderComparison($("comparisonTable"), p, c.units);
        if (studyModel !== c.model || studyUnits !== c.units) {
            R.renderStudies($("studies"), c.model, c.units);
            studyModel = c.model; studyUnits = c.units;
        }
    }
    function resetView() {
        paused(); pending = null; cursor = config().result ? config().result.extension.time / 2 : 0;
        selected = "cylinder"; $("reportStatus").textContent = ""; render();
    }
    function commit(model, keepInputs) {
        if (editor.commit(model)) {
            dirty = true; cursor = 0; paused(); $("reportStatus").textContent = "Solve the revised configuration before capturing a snapshot.";
        }
        pending = null; render(keepInputs);
    }
    function finish() {
        if (!pending) return true;
        const input = pending;
        try {
            const next = I.read(input, config().model, config().units);
            commit(next, true); input.removeAttribute("aria-invalid"); tell(""); return true;
        } catch (e) {
            pending = null;
            render(true);
            tell("Edit rejected. " + e.message + " The previous value was restored.", true);
            return false;
        }
    }
    form.oninput = e => {
        if (!e.target.dataset.path) return;
        if (!pending) { paused(); $("reportStatus").textContent = ""; }
        pending = e.target; state();
    };
    form.onchange = e => {
        if (e.target.dataset.path) { pending = e.target; finish(); }
    };
    form.onsubmit = e => { e.preventDefault(); finish(); };
    form.addEventListener("keydown", e => {
        if (e.key === "Escape" && pending) {
            e.preventDefault(); pending = null; render(); tell("Restored the committed value.");
        } else if (e.key === "Enter" && e.target.tagName === "INPUT") {
            e.preventDefault(); finish();
        }
    });
    form.onclick = e => {
        if (e.target.closest('[data-action="apply-bore"]') && finish()) {
            const c = config(), bore = c.result?.sizing.candidate;
            if (!bore) return;
            commit({ ...c.model, bore, rod: c.model.sizing.constraint === "ratio" ? bore * c.model.sizing.ratio : c.model.rod }, false);
            tell("Candidate dimensions applied. Solve to assess the selected design.");
        }
    };

    function select(id) {
        if (!finish() || !I.name(id, config().model.mode)) return;
        selected = id; paused();
        const c = config(), stage = c.result?.cycle.stages.find(s => s.id === id);
        if (stage) cursor = stage.start + stage.duration / 2;
        for (const b of selectors) b.setAttribute("aria-pressed", String(b.dataset.select === id));
        draw(); renderInspector();
        if ($("feedback").dataset.error !== "true") tell("");
    }
    for (const b of selectors) b.onclick = () => select(b.dataset.select);

    // Save the hit on pointerdown: a focused inspector can commit and redraw the
    // SVG on blur before the corresponding click. Native panning remains available.
    for (const host of [$("canvas"), $("cycleChart")]) {
        let hit = null;
        host.addEventListener("pointerdown", e => {
            if (e.isPrimary && e.button === 0) {
                const id = e.target.closest("[data-object]")?.dataset.object;
                hit = id && { id, x: e.clientX, y: e.clientY, pointer: e.pointerId };
            }
        });
        host.addEventListener("pointercancel", () => { hit = null; });
        host.addEventListener("pointerup", e => {
            if (hit?.pointer === e.pointerId && Math.hypot(e.clientX - hit.x,e.clientY - hit.y) < 8) select(hit.id);
            hit = null;
        });
        host.addEventListener("click", e => {
            if (e.detail === 0 && e.target.closest("[data-object]")) select(e.target.closest("[data-object]").dataset.object);
        });
    }
    for (const b of modelButtons) b.onclick = () => {
        if (!finish() || b.dataset.mode === config().model.mode) return;
        const m = config().model, mode = b.dataset.mode;
        const changeBasis = mode === "pneumatic" && m.motion.basis === "flow";
        commit({ ...m, mode, motion: { ...m.motion, basis: changeBasis ? "time" : m.motion.basis } }, false);
        tell(changeBasis ? "Pneumatic motion now uses the stored travel times. Hydraulic inlet flows are retained." :
            "Mode changed. Each medium retains its own pressures and supply conditions.");
    };
    function history(direction) {
        if (!finish()) return;
        if (editor[direction]()) {
            paused(); cursor = 0; dirty = true; $("reportStatus").textContent = "";
            render(); tell(direction === "undo" ? "Model edit undone." : "Model edit restored.");
        }
    }
    $("undo").onclick = () => history("undo"); $("redo").onclick = () => history("redo");
    document.addEventListener("keydown", e => {
        if (!(e.ctrlKey || e.metaKey) || e.altKey || e.target.closest?.("input,textarea,select,[contenteditable=true],dialog")) return;
        const k = e.key.toLowerCase();
        if (k === "z" || k === "y") { e.preventDefault(); history(k === "y" || e.shiftKey ? "redo" : "undo"); }
    });
    $("units").onchange = e => {
        const value = e.target.value;
        if (!finish()) { e.target.value = config().units; return; }
        editor.changeUnits(value); dirty = true; render(); tell("Display units changed.");
    };
    $("analysisForm").onsubmit = e => {
        e.preventDefault();
        if (!finish()) return;
        paused();
        try {
            const result = editor.solve();
            dirty = true; cursor = result.extension.time / 2;
            $("reportStatus").textContent = "Current calculation ready to capture.";
            render(); tell("Solved for the specified operating conditions.");
        } catch (err) { state(); tell(err.message, true); }
    };
    $("previewCursor").oninput = $("cursor").oninput = e => { paused(); cursor = Math.max(0, Math.min(config().result?.cycle.time || 0, Number(e.target.value))); draw(); };
    $("profile").onchange = draw;
    $("reset").onclick = () => { paused(); cursor = 0; draw(); };
    $("pause").onclick = paused;
    $("play").onclick = () => {
        if (!finish() || !config().result || frame) return;
        const result = config().result, total = result.cycle.time;
        if (reduced?.matches) {
            const movingTime = result.cycle.stages.filter(st => st.duration > 0);
            const stage = movingTime.find(st => st.start > cursor) || movingTime[0];
            cursor = stage.start + stage.duration / 2; draw(); return;
        }
        if (cursor >= total) cursor = 0;
        const origin = performance.now() - cursor * 1000;
        let last = -Infinity;
        function tick(now) {
            cursor = Math.min((now - origin) / 1000, total);
            if (now - last >= 33 || cursor >= total) { draw(); last = now; }
            if (cursor >= total) paused();
            else frame = requestAnimationFrame(tick);
        }
        $("play").hidden = true; $("pause").hidden = false;
        $("previewPlay").textContent = "Pause"; $("previewPlay").setAttribute("aria-label","Pause cycle preview");
        frame = requestAnimationFrame(tick);
    };
    $("previewPlay").onclick = () => frame ? paused() : $("play").click();
    if (window.ResizeObserver) {
        const observer = new ResizeObserver(() => {
            if ([$("canvas"), $("cycleChart")].some(host => compact(host) !== host.firstElementChild?.classList.contains("fp-compact"))) draw();
        });
        observer.observe($("canvas")); observer.observe($("cycleChart"));
    }
    document.addEventListener("visibilitychange", () => { if (document.hidden) paused(); });
    reduced?.addEventListener("change", paused);

    function projectAction(fn, reset = true) {
        if (!finish()) return;
        try { fn(); dirty = true; if (reset) resetView(); else render(); }
        catch (err) { tell(err.message, true); }
    }
    $("duplicate").onclick = () => projectAction(() => editor.duplicate());
    $("baseline").onclick = () => projectAction(() => editor.baseline(), false);
    $("deleteConfig").onclick = () => {
        if (confirm("Delete " + config().name + " from this project?")) projectAction(() => editor.remove());
    };
    $("configSelect").onchange = e => {
        const id = e.target.value;
        if (!finish()) { e.target.value = config().id; return; }
        projectAction(() => editor.activate(id));
    };
    $("configName").onchange = e => {
        try { editor.rename(e.target.value); dirty = true; render(); } catch (err) { e.target.value = config().name; tell(err.message, true); }
    };
    for (const [id,key] of [["projectTitle","title"],["projectDescription","description"],["projectNotes","notes"]]) {
        $(id).oninput = e => {
            editor.project[key] = e.target.value; dirty = true;
            $("projectLabel").textContent = (editor.project.title || "Actuator project") + " / " + config().name;
        };
    }
    $("fluidPowerExamples").onclick = e => {
        const mode = e.target.closest("[data-example]")?.dataset.example;
        if (!mode) return;
        projectAction(() => editor.loadExample(mode));
        if (!pending) { tell("Worked example loaded and solved."); $("model").scrollIntoView(); }
    };
    $("save").onclick = () => {
        if (!finish()) return;
        try {
            localStorage.setItem(P.STORAGE_KEY,P.serialize(editor.project)); dirty = false; $("saveStatus").textContent = "Project saved in this browser.";
        } catch (err) { $("saveStatus").textContent = "Local save unavailable. Export workflow JSON to retain the project."; }
    };
    $("newProject").onclick = () => {
        if ((dirty || pending) && !confirm("Start a new project and discard unsaved changes?")) return;
        editor = P.editor(); dirty = false; resetView(); $("saveStatus").textContent = "New project. Save locally to replace the saved project.";
    };
    $("reload").onclick = () => {
        try {
            const source = localStorage.getItem(P.STORAGE_KEY);
            if (!source) { $("saveStatus").textContent = "No saved Fluid Power project in this browser."; return; }
            if ((dirty || pending) && !confirm("Replace unsaved changes with the locally saved project?")) return;
            editor.restore(source); dirty = false; resetView(); $("saveStatus").textContent = "Saved project reloaded.";
        } catch (err) { $("saveStatus").textContent = "Reload failed. " + err.message; }
    };
    $("export").onclick = () => {
        if (!finish()) return;
        const blob = new Blob([P.serialize(editor.project)], {type:"application/json"});
        const url = URL.createObjectURL(blob), link = document.createElement("a");
        link.href = url; link.download = "fluid-power-project.json"; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
        $("saveStatus").textContent = "Workflow JSON exported.";
    };
    $("import").onclick = () => $("projectFile").click();
    $("projectFile").onchange = async e => {
        const file = e.target.files[0];
        if (!file) return;
        try {
            if (file.size > P.MAX_BYTES) throw Error("Workflow JSON must fit within 256 KiB.");
            const source = await file.text();
            if ((dirty || pending) && !confirm("Replace unsaved changes with the imported project?")) return;
            editor.restore(source); dirty = true; resetView(); $("saveStatus").textContent = "Project imported. Solved configurations were recalculated.";
        } catch (err) { $("saveStatus").textContent = "Import rejected. " + err.message; }
        finally { e.target.value = ""; }
    };
    $("addReport").onclick = () => {
        if (!finish()) return;
        const snapshot = window.FluidPowerReport.snapshot(editor.project);
        if (!snapshot) return;
        const saved = window.FormulaFoundryReport.addSnapshot(snapshot);
        $("reportStatus").textContent = saved.ok ? (saved.persisted ? "Analysis snapshot added to Project Reports." :
            "Snapshot available in this session. Browser storage is unavailable.") : saved.error;
    };
    function markSection() {
        for (const a of document.querySelectorAll(".fp-nav a")) {
            if (a.hash === (location.hash || "#model")) a.setAttribute("aria-current", "location");
            else a.removeAttribute("aria-current");
        }
    }
    window.addEventListener("hashchange", markSection); markSection(); resetView();
})();
