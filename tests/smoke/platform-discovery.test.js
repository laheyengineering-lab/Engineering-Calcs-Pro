import fs from 'node:fs';
import { posix as path } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { loadCalculatorPage, loadCore } from '../helpers/browser-test-utils.js';

const site = 'https://example.test/Engineering-Calcs-Pro/';
const { window: registryWindow } = loadCore(['js/calculator-data.js', 'js/workflow-data.js']);
const { WORKFLOWS, getWorkflow, getRelatedWorkflows, searchWorkflows } = registryWindow.FormulaFoundryWorkflows;
const calculators = registryWindow.eval('calculators').filter((calculator) => calculator.status !== 'coming-soon');
const calculatorPaths = new Map(calculators.map(({ id, path }) => [id, path]));
const expectedWorkflows = {
    'bolted-joint-studio': {
        path: 'workflows/bolted-joint.html',
        discipline: 'Mechanical Engineering',
        related: ['bolt-torque', 'thread-strength']
    },
    'building-thermal-studio': {
        path: 'workflows/building-thermal.html',
        discipline: 'Thermal / HVAC',
        related: ['multilayer-insulation', 'wall-heat-loss']
    },
    'fluid-power-studio': {
        path: 'workflows/fluid-power.html',
        discipline: 'Fluid Power',
        related: ['cylinder-force', 'hydraulic-cylinder-speed', 'pneumatic-air-consumption', 'pump-hydraulic-power', 'column-buckling']
    },
    'beam-studio': {
        path: 'workflows/beam-studio.html',
        discipline: 'Structural Mechanics',
        related: ['beam-deflection', 'beam-bending-stress', 'moment']
    },
    'fluid-system': {
        path: 'workflows/fluid-system.html',
        discipline: 'Fluid Mechanics',
        related: ['pipe-flow', 'pipe-pressure-drop', 'pump-hydraulic-power']
    },
    'shaft-bearing': {
        path: 'workflows/shaft-bearing.html',
        discipline: 'Mechanical Engineering',
        related: ['shaft-torsion', 'beam-bending-stress', 'beam-deflection', 'bearing-life', 'factor-of-safety']
    }
};
afterAll(() => registryWindow.close());

function readPage(page) {
    return new registryWindow.DOMParser().parseFromString(fs.readFileSync(page, 'utf8'), 'text/html');
}

function destination(link, page) {
    return new URL(link.getAttribute('href'), new URL(page, site)).href;
}

function loadPlatformPage(page) {
    const scripts = [...readPage(page).querySelectorAll('script[src]')].map((script) =>
        path.normalize(path.join(path.dirname(page), script.getAttribute('src')))
    ).filter((script) => script !== 'js/katex-loader.js');
    return loadCalculatorPage(page, scripts);
}

describe('engineering workflow discovery', () => {
    it('registers unique workflow IDs and complete metadata with valid paths and calculator relationships', () => {
        expect(new Set(WORKFLOWS.map(({ id }) => id)).size).toBe(WORKFLOWS.length);
        expect(new Set(WORKFLOWS.map(({ path }) => path)).size).toBe(WORKFLOWS.length);
        expect(WORKFLOWS.map(({ id }) => id)).toEqual(expect.arrayContaining(Object.keys(expectedWorkflows)));

        for (const workflow of WORKFLOWS) {
            expect(workflow.id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
            expect(workflow.path).toMatch(/^workflows\/[a-z0-9-]+\.html$/);
            expect(readPage(workflow.path).querySelector('h1')?.textContent.trim()).toBe(workflow.name);
            expect(workflow.description).toMatch(/\S/);
            expect(workflow.discipline).toMatch(/\S/);
            expect(workflow.limits).toMatch(/\S/);
            expect(workflow.capabilities.length).toBeGreaterThan(0);
            expect(workflow.keywords.length).toBeGreaterThan(0);
            for (const list of [workflow.keywords, workflow.capabilities, workflow.relatedCalculators]) {
                expect(new Set(list).size).toBe(list.length);
                expect(list.every((entry) => typeof entry === 'string' && entry.trim())).toBe(true);
            }
            expect(workflow.relatedCalculators.length).toBeGreaterThan(0);
            for (const id of workflow.relatedCalculators) {
                expect(calculatorPaths.has(id), id).toBe(true);
                expect(getRelatedWorkflows(id)).toContain(workflow);
            }
            expect(getWorkflow(workflow.id)).toBe(workflow);
        }

        for (const [id, expected] of Object.entries(expectedWorkflows)) {
            const workflow = getWorkflow(id);
            expect(workflow).toMatchObject({ path: expected.path, discipline: expected.discipline });
            expect(workflow.relatedCalculators).toEqual(expect.arrayContaining(expected.related));
        }
        expect(getRelatedWorkflows('missing-calculator')).toHaveLength(0);
    });

    it.each([
        ['joint separation', 'bolted-joint-studio'],
        ['Pump', 'fluid-system', 'fluid-power-studio'],
        ['reference air', 'fluid-power-studio'],
        ['Piping', 'fluid-system'],
        ['  HYDRAULIC HEAD  ', 'fluid-system'],
        ['shaft', 'shaft-bearing', 'assembly-fit-studio'],
        ['pin/hole alignment', 'assembly-fit-studio'],
        ['stepped bore', 'assembly-fit-studio'],
        ['tolerance stack', 'assembly-fit-studio'],
        ['Bearing', 'shaft-bearing'],
        ['Deflection', 'shaft-bearing', 'beam-studio'],
        ['overhang', 'beam-studio'],
        ['Conveyor', 'shaft-bearing'],
        ['Torque transmission', 'shaft-bearing']
    ])('finds the relevant workflow for "%s"', (query, ...ids) => {
        expect(searchWorkflows(query).map((workflow) => workflow.id)).toEqual(ids);
    });

    it('returns no workflows for an unrelated query', () => {
        expect(searchWorkflows('resistor color code')).toHaveLength(0);
    });

    it('renders the hub cards and lightweight visuals with valid workspace and calculator links', () => {
        const pagePath = 'workflows/index.html';
        const sources = [...readPage(pagePath).querySelectorAll('script[src]')].map((script) => script.getAttribute('src'));
        expect(sources).not.toContain('../js/fluid-system-core.js');
        expect(sources).not.toContain('../js/shaft-bearing-core.js');
        const { document, dom } = loadPlatformPage(pagePath);
        try {
            const cards = [...document.querySelectorAll('#workflowCards .workflow-card[data-workflow-id]')];
            expect(cards.map((card) => card.dataset.workflowId)).toEqual(WORKFLOWS.map(({ id }) => id));
            for (const card of cards) {
                const workflow = getWorkflow(card.dataset.workflowId);
                const links = [...card.querySelectorAll('a[href]')].map((a) => destination(a, pagePath));
                expect(links).toContain(new URL(workflow.path, site).href);
                for (const id of workflow.relatedCalculators) {
                    expect(links).toContain(new URL(calculatorPaths.get(id), site).href);
                }
                expect(card.textContent).toContain(workflow.discipline);
                expect(card.querySelector('svg, img[src$=".svg"]')).toBeTruthy();
            }
        } finally {
            dom.window.close();
        }
    });
});

describe('calculator catalog discovery', () => {
    it('links all 37 active calculators from the catalog and keeps placeholders unavailable', () => {
        const { document, dom } = loadPlatformPage('index.html');
        try {
            const links = [...document.querySelectorAll('a.calculator-card[href]')];
            expect(links).toHaveLength(37);
            expect(links.map((link) => destination(link, 'index.html')).sort()).toEqual(
                calculators.map(({ path }) => new URL(path, site).href).sort()
            );
            const pending = [...document.querySelectorAll('.calculator-card.is-coming-soon')];
            expect(pending.length).toBeGreaterThan(0);
            expect(pending.every((card) => card.matches('div') && !card.querySelector('a'))).toBe(true);
            expect(document.querySelector('#searchStatus').textContent).toMatch(/37 calculators available/i);
            const featured = document.querySelector('#featuredWorkflows');
            expect(featured.hidden).toBe(false);
            const featuredCards = [...featured.querySelectorAll('.workflow-card[data-workflow-id]')];
            expect(featuredCards.map((card) => card.dataset.workflowId)).toEqual(WORKFLOWS.map(({ id }) => id));
            for (const card of featuredCards) {
                expect(destination(card.querySelector('a[href]'), 'index.html')).toBe(
                    new URL(getWorkflow(card.dataset.workflowId).path, site).href
                );
                expect(card.querySelector('svg, img[src$=".svg"]')).toBeTruthy();
            }
        } finally {
            dom.window.close();
        }
    });

    it('combines calculator keywords and category while leaving workflows outside the calculator count', async () => {
        const { document, window, dom } = loadPlatformPage('index.html');
        try {
            const search = document.querySelector('#searchInput');
            const category = document.querySelector('#categoryFilter');
            const calculatorLinks = () => [...document.querySelectorAll('a.calculator-card[href]')];
            const workflowResults = document.querySelector('#workflowResults');
            const workflowLinks = () => [...workflowResults.querySelectorAll('#workflowResultCards a[href]')];
            expect(workflowResults.hidden).toBe(true);
            search.value = 'pump';
            search.dispatchEvent(new window.Event('input'));
            await vi.waitFor(() => expect(workflowResults.hidden).toBe(false));
            expect(calculatorLinks().map((link) => destination(link, 'index.html'))).toContain(
                new URL(calculatorPaths.get('pump-hydraulic-power'), site).href
            );
            expect(calculatorLinks().length).toBeLessThan(36);
            expect(workflowLinks().map((link) => destination(link, 'index.html'))).toContain(
                new URL('workflows/fluid-system.html', site).href
            );

            category.value = 'Electrical Engineering';
            category.dispatchEvent(new window.Event('change'));
            expect(calculatorLinks()).toHaveLength(0);
            expect(document.querySelector('#emptyState').hidden).toBe(false);
            expect(workflowResults.hidden).toBe(false);
            expect(document.querySelector('#searchStatus').textContent).toMatch(/2 (engineering )?workflows/i);

            search.value = 'no matching engineering tool';
            search.dispatchEvent(new window.Event('input'));
            await vi.waitFor(() => expect(workflowResults.hidden).toBe(true));
            expect(calculatorLinks()).toHaveLength(0);
        } finally {
            dom.window.close();
        }
    });
});

describe('calculator workflow relationships', () => {
    const relatedCalculators = calculators.filter(({ id }) => getRelatedWorkflows(id).length > 0);

    it.each(relatedCalculators.map(({ id, path }) => [id, path]))('%s links to its integrated workflows', (id, page) => {
        const { document, dom } = loadPlatformPage(page);
        try {
            const workflowLinks = [...document.querySelectorAll('.related-workflow a[href]')];
            expect(workflowLinks.map((link) => destination(link, page))).toEqual(
                getRelatedWorkflows(id).map((workflow) => new URL(workflow.path, site).href)
            );
            const relatedCalculatorsHeading = [...document.querySelectorAll('h2')].find((heading) =>
                heading.textContent.trim().toLowerCase() === 'related calculators'
            );
            expect(relatedCalculatorsHeading?.nextElementSibling?.querySelectorAll('a[href]').length).toBeGreaterThan(0);
        } finally {
            dom.window.close();
        }
    });

    it('omits a workflow recommendation on an unrelated calculator', () => {
        const { document, dom } = loadPlatformPage('calculators/rc-transients.html');
        try {
            expect(document.querySelector('.related-workflow')).toBeNull();
        } finally {
            dom.window.close();
        }
    });
});

const primaryRoutes = [
    ['Calculators', 'index.html#catalog'],
    ['Design Studies', 'design-studies.html'],
    ['Engineering Workflows', 'workflows/index.html'],
    ['Project Reports', 'report.html']
];
const resourceRoutes = ['references.html', 'methodology.html', 'about.html'];

const navigationPages = [
    ['index.html', 'index.html#catalog', 'location'],
    ['design-studies.html', 'design-studies.html', 'page'],
    ['workflows/index.html', 'workflows/index.html', 'page'],
    ['report.html', 'report.html', 'page'],
    ...resourceRoutes.map((route) => [route, route, 'page']),
    ...WORKFLOWS.map(({ path }) => [path, 'workflows/index.html', 'true']),
    ...calculators.map(({ path }) => [path, 'index.html#catalog', 'true'])
];

describe('static platform navigation', () => {
    it.each(navigationPages)('%s links to all pillars and resources from the site subdirectory', (page, activeRoute, activeState) => {
        const document = readPage(page);
        for (const asset of ['css/studio.css', 'js/calculator-data.js', 'js/workflow-data.js', 'js/studio-shell.js']) {
            const attribute = asset.endsWith('.css') ? 'href' : 'src';
            const includes = document.querySelectorAll(`[${attribute}$="${asset}"]`);
            expect(includes).toHaveLength(1);
            expect(new URL(includes[0].getAttribute(attribute), new URL(page, site)).href).toBe(new URL(asset, site).href);
        }
        const primary = document.querySelector('.site-nav[aria-label="Primary"]');
        const resources = document.querySelector('.site-nav-secondary[aria-label="Resources"]');
        const linksFor = (nav) => [...nav.querySelectorAll('a[href]')];
        const primaryLinks = linksFor(primary);
        const resourceLinks = linksFor(resources);
        expect(primaryLinks.map((link) => destination(link, page))).toEqual(primaryRoutes.map(([, route]) => new URL(route, site).href));
        expect(resourceLinks.map((link) => destination(link, page))).toEqual(resourceRoutes.map((route) => new URL(route, site).href));
        primaryLinks.forEach((link, index) => expect(link.textContent.trim()).toMatch(new RegExp('^' + primaryRoutes[index][0])));
        const currentLinks = [...primaryLinks, ...resourceLinks].filter((link) => link.hasAttribute('aria-current'));
        expect(currentLinks).toHaveLength(1);
        expect(destination(currentLinks[0], page)).toBe(new URL(activeRoute, site).href);
        expect(currentLinks[0].getAttribute('aria-current')).toBe(activeState);
        expect(destination(document.querySelector('a.brand[href]'), page)).toBe(new URL('index.html', site).href);
    });

    it('targets a real calculator catalog anchor and links to both workspaces when JavaScript is unavailable', () => {
        expect(readPage('index.html').querySelector('#catalog')).toBeTruthy();
        const page = 'workflows/index.html';
        const document = readPage(page);
        const links = [...document.querySelectorAll('#workflowCards a[href]')].map((link) => destination(link, page));
        for (const workflow of WORKFLOWS) {
            expect(links).toContain(new URL(workflow.path, site).href);
        }
    });

    it.each([
        ['workflows/fluid-system.html', '#addToReport', '#saveWorkflow', '#exportWorkflow', '#workflowFile'],
        ['workflows/shaft-bearing.html', '#addReport', '#saveProject', '#exportProject', '#importProject']
    ])('%s preserves its report and local project actions', (page, addReport, save, exportJson, importFile) => {
        const document = readPage(page);
        const reportAction = document.querySelector('#report a[href]');
        expect(destination(reportAction, page)).toBe(new URL('report.html', site).href);
        expect(document.querySelector(addReport).matches('button:disabled')).toBe(true);
        expect(document.querySelector(save).matches('button')).toBe(true);
        expect(document.querySelector(exportJson).matches('button')).toBe(true);
        expect(document.querySelector(importFile).matches('input[type="file"]')).toBe(true);
    });
});
