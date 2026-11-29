// Progressive enhancement. The static destinations remain available without dialogs.
(() => {
    "use strict";
    const byId = id => document.getElementById("studio-" + id);
    const drawer = byId("drawer");
    const palette = byId("palette");
    if (!drawer.showModal || !window.matchMedia) return;

    const root = new URL("../", document.querySelector('script[src$="/studio-shell.js"]').src);
    const sidebar = byId("sidebar");
    const nav = byId("nav");
    const toggle = byId("toggle");
    const search = byId("search");
    const query = byId("query");
    const matches = byId("matches");
    const compact = matchMedia("(max-width: 800px)");
    const preference = "formulaFoundry.studio.sidebar";
    let collapsed = false;
    try { collapsed = localStorage.getItem(preference) === "collapsed"; } catch {}

    function layout() {
        document.body.classList.toggle("studio-rail", collapsed);
        toggle.setAttribute("aria-expanded", String(compact.matches ? drawer.open : !collapsed));
        toggle.title = toggle.ariaLabel = compact.matches ? "Open navigation" :
            collapsed ? "Expand navigation" : "Collapse navigation";
    }
    function closeDrawer() {
        if (drawer.open) drawer.close();
        sidebar.append(nav);
        layout();
    }
    toggle.addEventListener("click", () => {
        if (compact.matches) {
            drawer.append(nav);
            drawer.showModal();
        } else {
            collapsed = !collapsed;
            try { localStorage.setItem(preference, collapsed ? "collapsed" : "expanded"); } catch {}
        }
        layout();
    });
    drawer.addEventListener("close", closeDrawer);
    drawer.addEventListener("click", event => {
        if (event.target.closest("a,button")) closeDrawer();
    });
    compact.addEventListener("change", () => {
        if (!compact.matches && drawer.open) closeDrawer();
        else if (compact.matches && nav.contains(document.activeElement)) toggle.focus();
        layout();
    });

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
    toggle.hidden = search.hidden = false;
    document.body.classList.add("studio-ready");
})();
