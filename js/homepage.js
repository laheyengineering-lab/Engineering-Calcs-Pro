const container = document.querySelector(".card-container");
const searchInput = document.getElementById("searchInput");
const searchStatus = document.getElementById("searchStatus");
const categoryFilter = document.getElementById("categoryFilter");
const emptyState = document.getElementById("emptyState");
const platformFeatures = document.getElementById("platformFeatures");
const featuredWorkflows = document.getElementById("featuredWorkflows");
const workflowResults = document.getElementById("workflowResults");
const featuredWorkflowCards = document.getElementById("featuredWorkflowCards");
const workflowResultCards = document.getElementById("workflowResultCards");
const workflowData = window.FormulaFoundryWorkflows;
const workflowCards = window.FormulaFoundryWorkflowCards;

validateCalculatorData(calculators);

// Cache static categories
const CATEGORIES = [...new Set(calculators.map(c => c.category))];

for (const category of CATEGORIES) {
    const option = document.createElement("option");
    option.value = category;
    option.textContent = category;
    categoryFilter.appendChild(option);
}

// Debounce timer for search
let searchDebounceTimer;
const mobileCatalog = window.matchMedia?.("(max-width: 680px)");
const expandedCategories = new Set();
function placePlatformFeatures() {
    const catalog = document.querySelector(".home-results");
    if (mobileCatalog?.matches) catalog.after(platformFeatures);
    else catalog.before(platformFeatures);
}
placePlatformFeatures();
mobileCatalog?.addEventListener("change", () => {
    placePlatformFeatures();
    buildHomepage(searchInput.value);
});

function calculatorMatches(calc, query) {
    if (!query) return true;
    const fields = [
        calc.name,
        calc.shortDescription,
        calc.description,
        calc.category,
        calc.status === "coming-soon" ? "coming soon" : "",
        ...(Array.isArray(calc.keywords) ? calc.keywords : [])
    ];
    return fields.some(value => typeof value === "string" && value.toLowerCase().includes(query));
}

function buildHomepage(searchText = "") {
    container.innerHTML = "";
    const query = searchText.trim().toLowerCase();
    let activeCount = 0;
    let comingSoonCount = 0;

    const selectedCategory = categoryFilter.value;
    CATEGORIES.forEach(category => {
        if (selectedCategory && selectedCategory !== category) return;
        const categoryCalcs = calculators.filter(calc =>
            calc.category === category && calculatorMatches(calc, query)
        );

        if (categoryCalcs.length === 0)
            return;
        const section = document.createElement("section");
        section.className = "category-card";

        const categoryHeading = document.createElement("h2");
        categoryHeading.textContent = category;
        section.appendChild(categoryHeading);

        const grid = document.createElement("div");
        grid.className = "calculator-grid";

        if (mobileCatalog?.matches) {
            const button = document.createElement("button");
            button.type = "button";
            const count = categoryCalcs.filter(calc => calc.status !== "coming-soon").length;
            const countLabel = document.createElement("span");
            countLabel.textContent = count + " active";
            button.append(category, countLabel);
            categoryHeading.replaceChildren(button);
            grid.id = "category-" + CATEGORIES.indexOf(category);
            button.setAttribute("aria-controls", grid.id);
            function setExpanded(expanded) {
                grid.hidden = !expanded;
                button.setAttribute("aria-expanded", String(expanded));
            }
            setExpanded(Boolean(query || selectedCategory || expandedCategories.has(category)));
            button.addEventListener("click", () => {
                const expand = grid.hidden;
                if (expand) expandedCategories.add(category);
                else expandedCategories.delete(category);
                setExpanded(expand);
            });
        }

        // Batch append with fragment for better performance
        const fragment = document.createDocumentFragment();
        categoryCalcs.forEach(calc => {
            const comingSoon = calc.status === "coming-soon";
            const calcCard = document.createElement(comingSoon ? "div" : "a");
            calcCard.className = "calculator-card";
            if (comingSoon) {
                comingSoonCount++;
                calcCard.classList.add("is-coming-soon");
            } else {
                activeCount++;
                calcCard.href = calc.path;
            }

            const heading = document.createElement("h3");
            heading.textContent = calc.name;
            const desc = document.createElement("p");
            desc.textContent = calc.shortDescription;

            calcCard.appendChild(heading);
            calcCard.appendChild(desc);

            if (comingSoon) {
                const badge = document.createElement("span");
                badge.className = "badge-coming-soon";
                badge.textContent = "Coming soon";
                calcCard.appendChild(badge);
            }
            fragment.appendChild(calcCard);
        });
        grid.appendChild(fragment);
        section.appendChild(grid);
        container.appendChild(section);
    });

    const filtering = Boolean(query || selectedCategory);
    const matches = query && workflowData && workflowCards ? workflowData.searchWorkflows(query) : [];
    platformFeatures.hidden = filtering;
    featuredWorkflows.hidden = filtering || !workflowData || !workflowCards;
    workflowResults.hidden = matches.length === 0;
    if (workflowCards) workflowCards.render(workflowResultCards, matches);

    if (activeCount + comingSoonCount === 0) {
        emptyState.textContent = selectedCategory
            ? "No calculators match in this category. Try all categories or another keyword."
            : 'No calculators match "' + searchText.trim() + '". Try another name or keyword.';
        emptyState.hidden = false;
    } else {
        emptyState.hidden = true;
    }

    const count = activeCount || "No";
    const calculatorsLabel = activeCount === 1 ? "calculator" : "calculators";
    const status = [`${count} ${calculatorsLabel} ${filtering ? "found" : "available"}.`];
    if (filtering && comingSoonCount) status.push(`${comingSoonCount} coming soon.`);
    if (matches.length) {
        const workflowsLabel = matches.length === 1 ? "workflow" : "workflows";
        status.push(`${matches.length} engineering ${workflowsLabel} found.`);
    }
    searchStatus.textContent = status.join(" ");
}

if (workflowData && workflowCards) workflowCards.render(featuredWorkflowCards, workflowData.WORKFLOWS);
buildHomepage(searchInput.value);

// Debounce search input to reduce rebuilds
searchInput.addEventListener("input", () => {
    clearTimeout(searchDebounceTimer);
    searchDebounceTimer = setTimeout(() => {
        buildHomepage(searchInput.value);
    }, 150);
});

categoryFilter.addEventListener("change", () => {
    clearTimeout(searchDebounceTimer);
    buildHomepage(searchInput.value);
});
