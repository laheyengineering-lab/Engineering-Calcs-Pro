(function () {
    "use strict";
    const M = window.BeamStudioModel, C = window.BeamStudioCore, P = window.BeamStudioProject;
    const I = window.BeamStudioInspector, D = window.BeamStudioDiagram, R = window.BeamStudioReport, results = window.BeamStudioResults;
    const $ = id => document.getElementById(id), canvas = $("canvas"), editor = P.editor();
    const propertyForm = $("propertyForm"), placementPanel = $("placementPanel"), placementForm = $("placementForm");
    const active = editor.active, m = () => active().model;
    const objects = () => [...m().supports, ...m().loads];
    const find = id => objects().find(o => o.id === id);
    const fmt = (v, key) => R.quantity(v, key, active().units);
    const addTool = () => Object.hasOwn(M.types, tool);
    const loadLimit = () => m().loads.length >= M.MAX_LOADS && !M.isSupport(tool);
    const limitMessage = `The model already has ${M.MAX_LOADS} loads. Delete a load to place another.`;
    let selected = "@beam", tool = "select", gesture = null, start = null, zoom = 1, inspectX = 0;
    let sweep = null, sweepRange = [0, m().length], dirty = false, discardPropertyChange = false;
    try {
        const saved = localStorage.getItem(P.STORAGE_KEY);
        if (saved !== null) editor.restore(saved);
    } catch (error) { $("saveStatus").textContent = "Local project unavailable. " + error.message; }
    sweepRange = [0, m().length];

    function tell(message, isError = false) {
        $("feedback").textContent = message;
        $("feedback").classList.toggle("beam-error", isError);
    }
    function changed() {
        dirty = true;
        $("saveStatus").textContent = "Unsaved project changes.";
    }
    function icon(name) {
        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        const use = document.createElementNS(svg.namespaceURI, "use");
        use.setAttribute("href", "../assets/beam-tools.svg#" + name);
        svg.setAttribute("aria-hidden", "true"); svg.append(use); return svg;
    }
    const toolgroups = [
        [["select", "Select", "Select an object"], ["geometry", "Geometry", "Beam geometry"]],
        [["pin", "Pin", "Add pin support"], ["roller", "Roller", "Add roller support"], ["fixed", "Fixed", "Add fixed support"]],
        [["point", "Point", "Add point load"], ["uniform", "Uniform", "Add uniform distributed load"], ["moment", "Moment", "Add applied moment"]],
        [["delete", "Delete", "Delete selected object"], ["undo", "Undo", "Undo model edit"], ["redo", "Redo", "Redo model edit"]]
    ];
    for (const group of toolgroups) {
        const wrapper = I.node("div", undefined, "beam-tool-group");
        for (const [id, label, title] of group) {
            const b = I.node("button"); b.type = "button"; b.dataset.tool = id;
            if (M.isSupport(id)) b.setAttribute("aria-describedby", "supportHint");
            b.setAttribute("aria-label", title); b.title = title; b.append(icon(id), I.node("span", label)); wrapper.append(b);
        }
        $("tools").append(wrapper);
    }

    function draw(model = m(), preview = false) {
        const width = Math.max(300, Math.floor((canvas.clientWidth || 740) * zoom));
        const view = D.describe(model, preview ? null : active().result, active().units);
        const svg = D.draw(document, view, { width, selected, editable: true,
            intervalStart: start === null ? null : P.fromSI(start, "length", active().units) });
        svg.style.width = width + "px";
        if (gesture?.moved) {
            // Keep the original touch target in the document for the native gesture.
            // The preview shares its grid cell and never participates in hit testing.
            const original = canvas.firstElementChild;
            original.classList.add("beam-gesture-origin");
            svg.classList.add("beam-drag-preview");
            const previous = original.nextElementSibling;
            if (previous) previous.replaceWith(svg);
            else canvas.append(svg);
        } else canvas.replaceChildren(svg);
        canvas.dataset.placing = addTool() && !loadLimit();
        $("zoomLevel").textContent = Math.round(zoom * 100) + "%";
        $("zoomIn").disabled = zoom >= 2;
        $("zoomOut").disabled = zoom <= 1;
        $("panLeft").hidden = $("panRight").hidden = zoom <= 1;
    }
    function supportTools() {
        const [first, second] = m().supports;
        if (!first) return { allowed: ["pin", "roller", "fixed"], hint: "Use one pin and one roller (overhangs allowed), or one fixed support at either beam end." };
        if (second) return { allowed: [], hint: "Pin–roller pair complete. Delete a support to change the arrangement." };
        if (first.type === "fixed") return { allowed: [], hint: "One end clamp is the complete support arrangement. Delete it to add a pin or roller." };
        const other = first.type === "pin" ? "roller" : "pin";
        return { allowed: [other], hint: `Add a ${other} to complete the pin–roller pair. Delete the existing support to use an end clamp.` };
    }
    function tools() {
        const { allowed, hint: supportHint } = supportTools();
        $("supportHint").textContent = supportHint;
        $("tools").querySelectorAll("button").forEach(button => {
            const t = button.dataset.tool;
            if (["delete", "undo", "redo"].includes(t)) button.disabled = t === "delete" ? !find(selected) : t === "undo" ? !editor.canUndo : !editor.canRedo;
            else button.setAttribute("aria-pressed", String(t === tool));
            if (M.isSupport(t)) {
                button.disabled = !allowed.includes(t);
                button.title = button.disabled ? supportHint : button.getAttribute("aria-label");
            }
        });
        let hint;
        if (addTool() && loadLimit()) hint = limitMessage;
        else if (tool === "uniform") hint = start === null ? "Click or tap the first endpoint of a distributed load." : "First endpoint at " + fmt(start, "length") + ". Click or tap the other endpoint.";
        else if (tool === "fixed") hint = "Tap the left or right beam end to place the clamp.";
        else if (addTool()) hint = "Click or tap the beam to place a " + M.types[tool].toLowerCase() + ".";
        else if (!m().supports.length) hint = "Set geometry and material, then choose a support tool.";
        else if (selected === "@beam") hint = "Select a support or load on the drawing to edit it.";
        else hint = find(selected)?.type === "uniform" ? "Drag either square endpoint or edit its exact station." : "Drag the selected object along the beam or edit its station.";
        if (addTool()) {
            if (!loadLimit()) hint += " Graphic step " + fmt(m().length / 1000, "length") + ".";
            hint += " Choose Select or press Esc to exit.";
        }
        if ($("toolHint").textContent !== hint) $("toolHint").textContent = hint;
        const exact = addTool() && !find(selected);
        $("inspectLink").href = exact ? "#placementPanel" : "#inspector";
        $("inspectLink").textContent = exact ? "Enter station ↓" : "Properties ↓";
    }
    function list() {
        const entries = [{ id: "@beam", type: "geometry" }, ...objects()];
        const selectedId = addTool() && selected === "@beam" ? null : selected;
        $("objects").replaceChildren(...entries.map(obj => {
            const b = I.node("button");
            b.type = "button"; b.dataset.select = obj.id; b.setAttribute("aria-pressed", String(obj.id === selectedId));
            let detail = obj.type === "geometry" ? fmt(m().length, "length") : M.types[obj.type];
            if (obj.name) detail = obj.name;
            b.append(icon(obj.type), I.node("strong", obj.type === "geometry" ? "Beam" : obj.id), I.node("span", detail));
            return b;
        }));
        const supportCount = m().supports.length;
        $("objectCount").textContent = `${supportCount} ${supportCount === 1 ? "support" : "supports"} · ${m().loads.length} / ${M.MAX_LOADS} loads`;
    }
    function inspector(valuesOnly = false) {
        const obj = find(selected);
        propertyForm.hidden = addTool() && !obj;
        placementPanel.hidden = !addTool();
        $("selectedId").textContent = propertyForm.hidden ? "Placement" : obj?.id || "Beam";
        if (!propertyForm.hidden) I.render(propertyForm, active(), obj, valuesOnly);
    }
    function placementFields() {
        if (addTool()) I.placement(placementForm, active(), tool, start, loadLimit() ? limitMessage : "");
    }
    function selection(id, mode = "select") {
        selected = id; tool = mode; start = null;
        draw(); tools(); list(); inspector();
        placementPanel.open = addTool();
        placementFields();
    }
    $("inspectLink").onclick = () => { if (addTool() && !find(selected)) placementPanel.open = true; };
    function completeness() {
        const hasE = m().material.youngsModulus !== null;
        const supported = m().supports.length === 2 || m().supports[0]?.type === "fixed";
        const missing = [...(!hasE ? ["material modulus"] : []), ...(!supported ? ["supports"] : [])];
        const el = $("modelStatus");
        el.dataset.status = active().result ? "solved" : missing.length ? "draft" : "ready";
        el.textContent = active().result ? "Solved" : missing.length ? "Needs " + missing.join(" and ") : "Ready to solve";
    }
    function alternatives() {
        const p = editor.project, c = active();
        $("configSelect").replaceChildren(...p.configurations.map(cfg => new Option(cfg.name + (cfg.id === p.baselineId ? " · baseline" : ""), cfg.id)));
        $("configSelect").value = c.id; $("configName").value = c.name;
        $("deleteConfig").disabled = c.id === p.baselineId; $("baseline").disabled = c.id === p.baselineId;
        $("duplicate").disabled = p.configurations.length >= P.MAX_CONFIGS;
        $("comparisonTable").replaceChildren(...(p.configurations.length > 1 ? [results.table(R.comparison(p, c.units))] : []));
        $("projectLabel").textContent = (p.title || "Untitled beam project") + " / " + c.name;
    }
    function study() {
        const c = active(), sel = $("sweepLoad"), previous = sel.value;
        sel.replaceChildren(...c.model.loads.filter(o => o.type === "point").map(o => new Option([o.id, o.name].filter(Boolean).join(" · "), o.id)));
        if ([...sel.options].some(o => o.value === previous)) sel.value = previous;
        document.querySelectorAll("[data-position-unit]").forEach(el => { el.textContent = P.unit("length", c.units); });
        for (const [i, id] of ["sweepStart", "sweepEnd"].entries()) $(id).value = Number(P.fromSI(sweepRange[i], "length", c.units).toPrecision(14));
        $("runSweep").disabled = !c.result || !sel.length;
        $("sweepStatus").textContent = sweep ? sweep.length + " independent solutions. Other loads and supports held fixed."
            : !c.result || !sel.length ? "Solve a model containing a point load to run this study." : "";
        results.study(sweep, c);
    }
    function render(valuesOnly = false) {
        if (selected !== "@beam" && !find(selected)) selected = "@beam";
        inspectX = Math.min(inspectX, m().length);
        $("units").value = active().units;
        draw(); tools(); list(); inspector(valuesOnly); completeness(); alternatives(); results.render(active(), inspectX); study();
        for (const [id, key] of [["projectTitle", "title"], ["projectDescription", "description"], ["projectNotes", "notes"]]) $(id).value = editor.project[key];
    }
    function invalidateStudy() {
        sweep = null;
        sweepRange = [0, m().length];
    }
    function applyEdit(next) {
        const edited = editor.commit(next);
        if (edited) { invalidateStudy(); changed(); }
        return edited;
    }
    function commit(next, id = selected, valuesOnly = false) {
        const edited = applyEdit(next);
        selected = id;
        render(valuesOnly); tell(edited ? "Model edit committed." : "");
    }
    function replaceObj(model, obj) {
        const key = M.isSupport(obj.type) ? "supports" : "loads";
        return { ...model, [key]: model[key].map(o => o.id === obj.id ? obj : o) };
    }
    function place(x, end, exact = false) {
        if (loadLimit()) throw Error(limitMessage);
        const obj = M.makeObject(m(), tool, x, end);
        const key = M.isSupport(tool) ? "supports" : "loads";
        applyEdit({ ...m(), [key]: [...m()[key], obj] });
        selected = obj.id; start = null;
        if (M.isSupport(tool)) tool = "select";
        placementPanel.open = addTool() && exact && !loadLimit();
        render(); placementFields();
        tell(obj.id + " placed.");
    }
    function remove() {
        const obj = find(selected);
        if (!obj) return;
        const key = M.isSupport(obj.type) ? "supports" : "loads";
        commit({ ...m(), [key]: m()[key].filter(o => o.id !== selected) }, "@beam");
        placementFields();
        if (addTool()) placementPanel.open = true;
        tell(obj.id + " deleted.");
    }
    function history(direction) {
        cancelGesture();
        if (editor[direction]()) {
            start = null; tool = "select"; invalidateStudy(); changed(); render();
            tell(direction === "undo" ? "Model edit undone." : "Model edit restored.");
        }
    }
    function action(name) {
        cancelGesture();
        if (name === "delete") remove();
        else if (name === "undo" || name === "redo") history(name);
        else if (name !== tool) { selection(name === "geometry" || Object.hasOwn(M.types, name) ? "@beam" : selected, name); tell(""); }
    }
    $("tools").addEventListener("click", e => { const b = e.target.closest("[data-tool]"); if (b) action(b.dataset.tool); });
    $("objects").addEventListener("click", e => {
        const b = e.target.closest("[data-select]");
        if (b) { cancelGesture(); selection(b.dataset.select); tell(""); $("objects").querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true }); }
    });
    function setUnits(value) {
        const stations = addTool() ? ["place-x", "place-end"].flatMap(id => {
            const el = $(id);
            return el && Number.isFinite(el.valueAsNumber) ? [[id, P.toSI(el.valueAsNumber, "length", active().units)]] : [];
        }) : [];
        cancelGesture(); editor.changeUnits(value); changed(); render(); placementFields();
        for (const [id, x] of stations) $(id).value = Number(P.fromSI(x, "length", value).toPrecision(14));
        tell("Display units changed.");
    }
    $("units").onchange = e => setUnits(e.target.value);
    const nearEnd = x => Math.abs(x - m().length) <= 1e-13 * m().length ? m().length : x;
    function read(input) {
        if (input.type !== "number") return input.value;
        if (!input.value && !input.required && !input.validity.badInput) return null;
        if (!Number.isFinite(input.valueAsNumber)) throw Error("Enter a finite number for " + (input.labels?.[0]?.textContent || input.id) + ".");
        const v = P.toSI(input.valueAsNumber, input.dataset.key, active().units);
        return input.dataset.key === "length" ? nearEnd(v) : v;
    }
    function editField(input) {
        const id = input.id, v = read(input), model = m();
        if (id === "beam-length") return commit({ ...model, length: v }, selected, true);
        if (id === "section-type") return commit({ ...model, section: { type: v, dimensions: { ...window.BeamSectionProperties.defaults[v] } } });
        if (id === "section-axis") return commit({ ...model, axis: v }, selected, true);
        if (id.startsWith("dim-")) return commit({ ...model, section: { ...model.section, dimensions: { ...model.section.dimensions, [id.slice(4)]: v } } }, selected, true);
        if (id === "material-id") return commit({ ...model, material: M.preset(v) });
        if (id.startsWith("material-")) return commit({ ...model, material: M.setProperty(model.material, id.slice(9), v) }, selected, true);
        if (id.startsWith("object-")) return commit(replaceObj(model, { ...find(selected), [id.slice(7)]: v }), selected, id !== "object-type");
    }
    function pendingEdit(label) {
        $("modelStatus").textContent = label;
        $("resultBody").hidden = true;
        $("addReport").disabled = true;
        $("resultStatus").textContent = "Finish the current edit to inspect the response.";
        $("reportStatus").textContent = "Finish the current edit before capturing a report.";
    }
    propertyForm.addEventListener("input", e => {
        if (e.target.tagName !== "SELECT") pendingEdit("Editing property");
    });
    propertyForm.addEventListener("focusout", () => {
        if ($("modelStatus").textContent === "Editing property") {
            completeness(); results.render(active(), inspectX);
        }
    });
    propertyForm.addEventListener("change", e => {
        if (discardPropertyChange) return;
        const el = e.target;
        if (el.hasAttribute("data-unit")) return setUnits(el.value);
        try { editField(el); }
        catch (error) { render(); tell("Edit rejected. " + error.message, true); }
    });
    propertyForm.addEventListener("click", e => { if (e.target.closest('[data-action="delete"]')) remove(); });
    propertyForm.onsubmit = e => { e.preventDefault(); document.activeElement?.blur(); };
    placementForm.onchange = e => { if (e.target.hasAttribute("data-unit")) setUnits(e.target.value); };
    placementForm.onsubmit = e => {
        e.preventDefault();
        if (!addTool() || loadLimit()) return;
        try { place(read($("place-x")), tool === "uniform" ? read($("place-end")) : undefined, true); }
        catch (error) { tell(error.message, true); }
    };
    propertyForm.addEventListener("keydown", e => {
        if (e.key === "Enter" && e.target.tagName === "INPUT") { e.preventDefault(); e.target.blur(); }
    });
    function finishPropertyEdit(discard = false) {
        if (!propertyForm.contains(document.activeElement)) return;
        discardPropertyChange = discard;
        try { document.activeElement.blur(); }
        finally { discardPropertyChange = false; }
    }

    function cancelGesture() {
        const old = gesture;
        gesture = null;
        if (old && canvas.hasPointerCapture?.(old.pointer)) canvas.releasePointerCapture(old.pointer);
        if (old?.moved) { draw(); completeness(); results.render(active(), inspectX); }
    }
    function position(e) { return D.station(canvas.firstElementChild, e, m().length); }
    function snap(x, tolerance) {
        if (Math.abs(x) < tolerance) return 0;
        if (Math.abs(x - m().length) < tolerance) return m().length;
        return m().length * (Math.round(x / m().length * 1000) / 1000);
    }
    canvas.addEventListener("pointerdown", e => {
        if (e.button !== 0 || !e.isPrimary || gesture) return;
        const hit = e.target.closest("[data-object]");
        const p = position(e);
        if (addTool() && (p.pixel < p.left - 8 || p.pixel > p.right + 8 || Math.abs(p.y - p.beamY) > 36)) return;
        if (!addTool() && !hit) return;
        if (addTool() && loadLimit()) { tell(limitMessage, true); return; }
        const id = hit?.dataset.object;
        const obj = find(id);
        const field = e.target.closest("[data-handle]")?.dataset.handle || (obj?.type === "uniform" ? null : "x");
        gesture = { pointer: e.pointerId, id, field, pos: p.x, clientX: e.clientX, clientY: e.clientY, moved: false };
        e.preventDefault();
        canvas.setPointerCapture(e.pointerId);
    });
    function preview(e) {
        const g = gesture, obj = find(g.id), p = position(e);
        const tolerance = m().length * 7 / (p.right - p.left);
        const x = snap(obj[g.field] + p.x - g.pos, tolerance);
        const next = replaceObj(m(), { ...obj, [g.field]: x });
        M.validate(next, { complete: false });
        return { next, x };
    }
    canvas.addEventListener("pointermove", e => {
        const g = gesture;
        if (!g || g.pointer !== e.pointerId) return;
        const dx = e.clientX - g.clientX, dy = e.clientY - g.clientY;
        if (!g.moved && Math.hypot(dx, dy) < 5) return;
        if (addTool() || !g.field || !find(g.id) || (!g.moved && Math.abs(dy) > Math.abs(dx))) { cancelGesture(); return; }
        if (!g.moved) { finishPropertyEdit(); pendingEdit("Move preview"); }
        g.moved = true;
        if (selected !== g.id) { selected = g.id; list(); inspector(); tools(); }
        try { const { next, x } = preview(e); draw(next, true); tell(g.id + " preview · " + fmt(x, "length") + " · release to commit."); }
        catch (error) { draw(m(), true); tell(error.message, true); }
    });
    // Cancel the native flick only after horizontal movement has engaged an object.
    // Vertical gestures remain available for ordinary page and diagram scrolling.
    canvas.addEventListener("touchmove", e => {
        if (gesture?.moved && e.cancelable) e.preventDefault();
    }, { passive: false });
    canvas.addEventListener("pointerup", e => {
        const g = gesture;
        if (!g || g.pointer !== e.pointerId) return;
        const p = position(e);
        try {
            if (g.moved) { const { next } = preview(e); commit(next, g.id); }
            else if (Math.hypot(e.clientX - g.clientX, e.clientY - g.clientY) < 5) {
                finishPropertyEdit();
                if (addTool()) {
                    const x = snap(p.x, m().length * 8 / (p.right - p.left));
                    if (x < 0 || x > m().length || Math.abs(p.y - p.beamY) > 36) throw Error("Tap a station on the beam.");
                    if (tool === "uniform" && start === null) { start = x; draw(); placementFields(); tools(); tell(""); }
                    else if (tool === "uniform") place(Math.min(start, x), Math.max(start, x));
                    else place(x);
                } else { selection(g.id); tell(""); }
            }
        } catch (error) { draw(); completeness(); results.render(active(), inspectX); tell(error.message, true); }
        finally {
            gesture = null;
            if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
            if (g.moved) requestAnimationFrame(() => { if (!gesture) draw(); });
        }
    });
    for (const type of ["pointercancel", "lostpointercapture"]) canvas.addEventListener(type, e => {
        if (gesture?.pointer !== e.pointerId) return;
        cancelGesture(); tell("Placement or move canceled.");
    });
    document.addEventListener("keydown", e => {
        if (document.querySelector("dialog[open]")) return;
        if (e.key === "Escape" && (addTool() || gesture)) {
            finishPropertyEdit(true);
            cancelGesture(); selection(selected); tell("Placement or move canceled."); return;
        }
        if (e.target.closest?.("input,textarea,select,[contenteditable=true]")) return;
        const key = e.key.toLowerCase();
        if ((e.ctrlKey || e.metaKey) && !e.altKey && (key === "z" || key === "y")) {
            e.preventDefault(); history(key === "y" || e.shiftKey ? "redo" : "undo");
        }
    });
    function setZoom(level) { cancelGesture(); zoom = Math.max(1, Math.min(2, level)); draw(); if (zoom === 1) canvas.scrollTo(0, 0); }
    $("panLeft").onclick = () => canvas.scrollBy(-canvas.clientWidth / 3, 0);
    $("panRight").onclick = () => canvas.scrollBy(canvas.clientWidth / 3, 0);
    $("fit").onclick = () => setZoom(1);
    $("zoomIn").onclick = () => setZoom(zoom + .25);
    $("zoomOut").onclick = () => setZoom(zoom - .25);
    if (window.ResizeObserver) {
        let last = -1;
        new ResizeObserver(() => {
            if (canvas.clientWidth === last) return;
            last = canvas.clientWidth;
            cancelGesture(); draw();
            if (active().result) { results.plots(active()); results.inspect(active(), inspectX); }
        }).observe(canvas);
    }
    $("analysisForm").onsubmit = e => {
        e.preventDefault();
        try { cancelGesture(); editor.solve(); inspectX = active().result.extrema.displacement.absolute.x; changed(); render(); tell("Solved. Results are available below."); }
        catch (error) { tell(error.message, true); $("resultStatus").textContent = error.message; }
    };
    $("station").oninput = e => {
        const r = active().result;
        if (!r) return;
        inspectX = r.length * e.target.valueAsNumber;
        const nearest = r.stations.reduce((a, b) => Math.abs(a - inspectX) < Math.abs(b - inspectX) ? a : b);
        if (Math.abs(nearest - inspectX) < r.length * .004) inspectX = nearest;
        results.inspect(active(), inspectX);
    };
    $("stationExact").onchange = e => {
        const x = nearEnd(P.toSI(e.target.valueAsNumber, "length", active().units));
        if (Number.isFinite(x) && x >= 0 && x <= m().length) inspectX = x;
        results.inspect(active(), inspectX);
    };

    function resetView() {
        cancelGesture(); selected = "@beam"; tool = "select"; start = null; zoom = 1; inspectX = 0;
        invalidateStudy(); render();
    }
    function configAction(fn, reset = false) {
        try { fn(); changed(); if (reset) resetView(); else { alternatives(); results.render(active(), inspectX); } }
        catch (error) { alternatives(); tell(error.message, true); }
    }
    $("configSelect").onchange = e => configAction(() => editor.activate(e.target.value), true);
    $("duplicate").onclick = () => configAction(() => editor.duplicate(), true);
    $("deleteConfig").onclick = () => { if (confirm("Delete this alternative from the project?")) configAction(() => editor.remove(), true); };
    $("configName").onchange = e => configAction(() => editor.rename(e.target.value));
    $("baseline").onclick = () => configAction(() => editor.baseline());
    document.querySelectorAll("[data-example]").forEach(button => button.onclick = () => {
        if (objects().length && !confirm("Replace the active beam and its edit history with this worked example?")) return;
        editor.loadExample(button.dataset.example); changed(); resetView(); tell("Verified example loaded and solved.");
        $("model").scrollIntoView({ block: "start" });
    });
    $("sweepForm").oninput = () => {
        for (const [i, id] of ["sweepStart", "sweepEnd"].entries()) {
            if (Number.isFinite($(id).valueAsNumber)) sweepRange[i] = P.toSI($(id).valueAsNumber, "length", active().units);
        }
        sweep = null; $("sweepOutput").replaceChildren(); $("sweepStatus").textContent = "Run the study to calculate these stations.";
    };
    $("sweepForm").onsubmit = e => {
        e.preventDefault();
        try {
            const range = ["sweepStart", "sweepEnd"].map(id => nearEnd(P.toSI($(id).valueAsNumber, "length", active().units)));
            sweep = C.sweep(m(), $("sweepLoad").value, ...range, $("sweepCount").valueAsNumber);
            sweepRange = range;
            study();
        } catch (error) { sweep = null; $("sweepOutput").replaceChildren(); $("sweepStatus").textContent = error.message; }
    };
    for (const [id, key] of [["projectTitle", "title"], ["projectDescription", "description"], ["projectNotes", "notes"]]) {
        $(id).oninput = e => { editor.project[key] = e.target.value; changed(); alternatives(); };
    }
    $("save").onclick = () => {
        try { localStorage.setItem(P.STORAGE_KEY, P.serialize(editor.project)); dirty = false; $("saveStatus").textContent = "Project saved in this browser."; }
        catch { $("saveStatus").textContent = "Browser storage unavailable. Export workflow JSON to keep this project."; }
    };
    $("reload").onclick = () => {
        try {
            const source = localStorage.getItem(P.STORAGE_KEY);
            if (!source) throw Error("No locally saved beam project.");
            if (dirty && !confirm("Replace unsaved changes with the locally saved project?")) return;
            editor.restore(source); dirty = false; resetView(); $("saveStatus").textContent = "Saved project reloaded. Solved results recomputed.";
        } catch (error) { $("saveStatus").textContent = error.message; }
    };
    $("export").onclick = () => {
        const blob = new Blob([P.serialize(editor.project)], { type: "application/json" });
        const url = URL.createObjectURL(blob), link = document.createElement("a");
        link.href = url; link.download = "beam-studio-project.json"; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
        $("saveStatus").textContent = "Workflow JSON exported.";
    };
    $("import").onclick = () => $("projectFile").click();
    $("projectFile").onchange = async e => {
        const file = e.target.files[0];
        if (!file) return;
        try {
            if (file.size > P.MAX_BYTES) throw Error("Beam projects must be 256 KiB or smaller.");
            const source = await file.text();
            if (dirty && !confirm("Replace the active project with the imported beam project?")) return;
            editor.restore(source); changed(); resetView(); $("saveStatus").textContent = "Beam project imported. Save locally to keep it.";
        } catch (error) { $("saveStatus").textContent = "Import rejected. " + error.message; }
        finally { e.target.value = ""; }
    };
    $("addReport").onclick = () => {
        const snapshot = R.snapshot(editor.project);
        if (!snapshot) return;
        const saved = window.FormulaFoundryReport.addSnapshot(snapshot);
        $("reportStatus").textContent = !saved.ok ? saved.error : saved.persisted ? "Analysis snapshot added to Project Reports."
            : "Browser storage unavailable. The snapshot is available only in this page session.";
    };
    const markNav = () => {
        for (const a of document.querySelectorAll(".beam-nav a")) {
            if (a.hash === (location.hash || "#model")) a.setAttribute("aria-current", "location");
            else a.removeAttribute("aria-current");
        }
    };
    window.addEventListener("hashchange", markNav);
    markNav(); render();
})();
