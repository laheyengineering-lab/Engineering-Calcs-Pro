// Enhance the static brand and navigation in place. Every page supplies its own
// relative links and current destination, including when scripting is disabled.
(() => {
    "use strict";
    if (!window.HTMLDialogElement?.prototype.showModal || !window.matchMedia) return;
    const root = new URL("../", document.querySelector('script[src$="/studio-shell.js"]').src);
    const header = document.querySelector(".site-header");
    const brand = header.querySelector(".brand");
    const nav = header.querySelector(".site-navigation");
    const home = document.createElement("a");
    home.className = "studio-home";
    home.href = brand.href;
    home.textContent = "Home";
    nav.prepend(home);
    nav.id = "studio-nav";

    function icon(name) {
        return `<svg aria-hidden="true" width="19" height="19"><use href="${new URL("assets/studio-icons.svg", root)}#${name}"/></svg>`;
    }
    const icons = {
        "Home": "home", "Calculators": "calculator", "Design Studies": "studies",
        "Engineering Workflows": "workflows", "Project Reports": "reports",
        "References": "references", "Methodology": "methodology", "About": "about"
    };
    for (const link of nav.querySelectorAll("a")) {
        const name = link.firstChild.textContent.trim();
        link.title = name;
        link.setAttribute("aria-label", name);
        const label = document.createElement("span");
        label.append(...link.childNodes);
        link.append(label);
        link.insertAdjacentHTML("afterbegin", icon(icons[name]));
    }

    const active = nav.querySelector("[aria-current]");
    header.replaceChildren();
    header.classList.add("studio-bar");
    header.innerHTML = `
        <button type="button" id="studio-toggle" aria-controls="studio-nav">${icon("toggle")}</button>
        <button type="button" id="studio-search" aria-label="Find a tool">${icon("search")}<span>Search tools and resources</span><kbd></kbd></button>
        <div class="studio-context"></div>`;
    const byId = id => document.getElementById("studio-" + id);
    byId("toggle").after(brand);
    const context = header.querySelector(".studio-context");
    if (active?.getAttribute("aria-current") === "true") {
        const parent = document.createElement("a");
        parent.href = active.href;
        parent.textContent = active.title;
        context.append(parent, " / ");
    }
    const title = document.createElement("span");
    title.textContent = document.body.classList.contains("home") ? "Tool library" : document.title.split("|")[0].trim();
    context.append(title);

    header.insertAdjacentHTML("afterend", `
        <aside id="studio-sidebar" aria-label="Application navigation">
            <button type="button" id="studio-pin" aria-pressed="false">Pin navigation</button>
        </aside>
        <dialog id="studio-drawer" aria-label="Navigation"><button type="button" class="studio-close">Close navigation</button></dialog>
        <dialog id="studio-palette" aria-labelledby="studio-search-label">
            <div class="studio-dialog-head"><label id="studio-search-label" for="studio-query">Find a tool</label><button type="button" class="studio-close">Close</button></div>
            <input type="search" id="studio-query" placeholder="Search by name, discipline, or keyword" role="combobox" aria-expanded="true" aria-controls="studio-matches" aria-autocomplete="list" autocomplete="off">
            <p id="studio-count" role="status"></p>
            <div id="studio-matches" role="listbox" aria-label="Destinations"></div>
        </dialog>`);
    const sidebar = byId("sidebar");
    const drawer = byId("drawer");
    const palette = byId("palette");
    const toggle = byId("toggle");
    const pin = byId("pin");
    const search = byId("search");
    const query = byId("query");
    const matches = byId("matches");
    const compact = matchMedia("(max-width: 800px)");
    const preference = "formulaFoundry.studio.sidebar";
    let pinned = true;
    let temporary = false;
    try { pinned = localStorage.getItem(preference) !== "collapsed"; } catch {}
    sidebar.prepend(nav);

    function layout() {
        document.body.classList.toggle("studio-rail", !pinned);
        document.body.classList.toggle("studio-overlay", temporary);
        pin.hidden = compact.matches || !(pinned || temporary);
        pin.setAttribute("aria-pressed", String(pinned));
        pin.title = pinned ? "Unpin navigation" : "Keep navigation expanded";
        toggle.setAttribute("aria-expanded", String(compact.matches ? drawer.open : pinned || temporary));
        toggle.title = toggle.ariaLabel = compact.matches ? "Open navigation" :
            pinned || temporary ? "Collapse navigation" : "Expand navigation";
    }
    function setPinned(value) {
        pinned = value;
        temporary = false;
        try { localStorage.setItem(preference, pinned ? "expanded" : "collapsed"); } catch {}
        layout();
    }
    function closeDrawer() {
        if (drawer.open) drawer.close();
        sidebar.prepend(nav);
        layout();
    }
    pin.addEventListener("click", () => {
        setPinned(!pinned);
        if (!pinned) toggle.focus();
    });
    toggle.addEventListener("click", () => {
        if (compact.matches) {
            drawer.append(nav);
            drawer.showModal();
        } else if (pinned) {
            setPinned(false);
        } else {
            temporary = !temporary;
        }
        layout();
    });
    drawer.addEventListener("close", closeDrawer);
    drawer.addEventListener("click", event => {
        const rect = drawer.getBoundingClientRect();
        const backdrop = event.target === drawer && (event.clientX < rect.left || event.clientX >= rect.right ||
            event.clientY < rect.top || event.clientY >= rect.bottom);
        if (backdrop || event.target.closest("a,button")) closeDrawer();
    });
    document.addEventListener("click", event => {
        if (temporary && !toggle.contains(event.target) && !sidebar.contains(event.target)) {
            temporary = false;
            layout();
        }
    });
    document.addEventListener("keydown", event => {
        if (event.key === "Escape" && temporary && !palette.open) {
            temporary = false;
            layout();
            toggle.focus();
        }
    });
    compact.addEventListener("change", () => {
        temporary = false;
        if (!compact.matches && drawer.open) closeDrawer();
        else if (compact.matches && sidebar.contains(document.activeElement)) toggle.focus();
        layout();
    });
    // Keep each workspace's original buttons and handlers authoritative.
    document.addEventListener("DOMContentLoaded", () => {
        const save = document.querySelector('[data-workspace-action="save"]');
        const exportButton = document.querySelector('[data-workspace-action="export"]');
        if (!save || !exportButton || !("showPopover" in HTMLElement.prototype)) return;
        header.insertAdjacentHTML("beforeend", `
            <button type="button" popovertarget="studio-project-actions" aria-label="Workspace actions" title="Workspace actions">${icon("more")}<span>Actions</span></button>
            <div id="studio-project-actions" popover aria-label="Workspace actions">
                <button type="submit" form="analysisForm">Calculate system</button>
                <button type="button" data-command="save">Save locally</button>
                <a href="#report">Report options</a>
                <button type="button" data-command="export">Export workflow JSON</button>
                <p></p>
            </div>`);
        const actions = byId("project-actions");
        actions.addEventListener("beforetoggle", event => {
            if (event.newState === "open") {
                actions.querySelector("p").textContent = ["resultStatus", "saveStatus"]
                    .map(id => document.getElementById(id)?.textContent).filter(Boolean).join(" ");
            }
        });
        actions.addEventListener("click", event => {
            const action = event.target.closest("button,a");
            if (!action) return;
            actions.hidePopover();
            if (action.dataset.command === "save") save.click();
            if (action.dataset.command === "export") exportButton.click();
        });
    }, { once: true });

    function homeState() {
        if (document.body.classList.contains("home")) {
            const catalog = nav.querySelector('[href="#catalog"]');
            const home = nav.querySelector(".studio-home");
            catalog.removeAttribute("aria-current");
            home.removeAttribute("aria-current");
            if (location.hash === "#catalog") catalog.setAttribute("aria-current", "location");
            else home.setAttribute("aria-current", "page");
        }
    }
    homeState();
    window.addEventListener("hashchange", homeState);

    function destinations() {
        const pages = [...nav.querySelectorAll("a")].map(link => ({
            name: link.title, url: link.href, type: link.closest(".site-nav-secondary") ? "Resource" : "Workspace"
        }));
        const calc = typeof calculators === "undefined" ? [] : calculators;
        const workflows = window.FormulaFoundryWorkflows?.WORKFLOWS || [];
        return [...workflows.map(item => ({ ...item, type: "Workflow" })),
            ...calc.filter(item => item.path && item.status !== "coming-soon").map(item => ({ ...item, type: "Calculator" })),
            ...pages];
    }
    let selected = 0;
    let opener;
    let results = [];
    function select(index, scroll = true) {
        selected = index;
        Array.from(matches.children).forEach((option, i) => option.setAttribute("aria-selected", String(i === index)));
        const option = matches.children[index];
        if (option) {
            query.setAttribute("aria-activedescendant", option.id);
            if (scroll) option.scrollIntoView({block: "nearest"});
        } else query.removeAttribute("aria-activedescendant");
    }
    function render() {
        const terms = query.value.trim().toLowerCase().split(/\s+/);
        results = destinations().filter(item => {
            const content = [item.name, item.type, item.category, item.discipline, item.description, ...(item.keywords || [])].join(" ").toLowerCase();
            return terms.every(term => content.includes(term));
        });
        matches.replaceChildren(...results.map((item, index) => {
            const link = document.createElement("a");
            link.id = "studio-option-" + index;
            link.href = new URL(item.url || item.path, root);
            link.setAttribute("role", "option");
            link.tabIndex = -1;
            const type = document.createElement("small");
            type.textContent = item.type;
            const label = document.createElement("span");
            label.textContent = item.name;
            if (item.shortDescription || item.description) {
                const detail = document.createElement("span");
                detail.className = "studio-option-detail";
                detail.textContent = item.shortDescription || item.description;
                label.append(detail);
            }
            link.append(label, type);
            return link;
        }));
        byId("count").textContent = results.length ? results.length + " destinations" : "No matches. Try a tool name or engineering quantity.";
        matches.scrollTop = 0;
        select(0, false);
    }
    function openSearch() {
        if (palette.open || drawer.open) return;
        opener = document.activeElement;
        query.value = "";
        render();
        palette.showModal();
        query.focus();
    }
    search.addEventListener("click", openSearch);
    palette.querySelector("button").addEventListener("click", () => palette.close());
    matches.addEventListener("click", () => palette.close());
    palette.addEventListener("close", () => opener?.focus({preventScroll:true}));
    query.addEventListener("input", render);
    query.addEventListener("keydown", event => {
        if (event.isComposing) return;
        if (event.key === "Escape") {
            event.preventDefault();
            palette.close();
            return;
        }
        if (!results.length) return;
        if (event.key === "Enter") matches.children[selected].click();
        else if (event.key === "ArrowDown") select(Math.min(selected + 1, results.length - 1));
        else if (event.key === "ArrowUp") select(Math.max(selected - 1, 0));
        else return;
        event.preventDefault();
    });
    document.addEventListener("keydown", event => {
        if (event.defaultPrevented || event.isComposing || event.altKey || event.shiftKey ||
            !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "k" || drawer.open) return;
        event.preventDefault();
        openSearch();
    });
    search.querySelector("kbd").textContent = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ K" : "Ctrl K";
    layout();
    document.body.classList.add("studio");
    document.body.classList.add("studio-ready");
})();
