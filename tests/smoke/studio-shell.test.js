import { afterEach, expect, it, vi } from 'vitest';
import { loadCalculatorPage } from '../helpers/browser-test-utils.js';

let page;
afterEach(() => page.window.close());

function load(path = 'workflows/index.html', stored = null, blocked = false) {
    let preference = stored;
    let resize;
    const media = { matches: false, addEventListener: (_, fn) => { resize = fn; } };
    page = loadCalculatorPage(path, ['js/calculator-data.js', 'js/workflow-data.js', 'js/studio-shell.js'], window => {
        window.matchMedia = () => media;
        window.HTMLElement.prototype.scrollIntoView = vi.fn();
        window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
        window.HTMLDialogElement.prototype.close = function () {
            if (!this.open) return;
            this.open = false;
            this.dispatchEvent(new window.Event('close'));
        };
        Object.defineProperty(window, 'localStorage', { get() {
            if (blocked) throw Error('Storage unavailable');
            return { getItem: () => preference, setItem: (_, value) => { preference = value; } };
        } });
    });
    return {
        get: id => page.document.getElementById('studio-' + id),
        resize: small => { media.matches = small; resize(); },
        saved: () => preference,
        key: (el, key, extra = {}) => el.dispatchEvent(new page.window.KeyboardEvent('keydown', { key, bubbles: true, ...extra }))
    };
}

it('restores the rail and saves expanded mode', () => {
    const { get, saved } = load(undefined, 'collapsed');
    expect(get('toggle').getAttribute('aria-expanded')).toBe('false');
    get('toggle').click();
    expect(saved()).toBe('collapsed');
    expect(page.document.body.classList.contains('studio-overlay')).toBe(true);
    get('pin').click();
    expect(saved()).toBe('expanded');
    expect(get('toggle').getAttribute('aria-expanded')).toBe('true');
});

it.each([true, false])('retains working navigation with invalid preferences or blocked storage (%s)', blocked => {
    const { get, resize } = load('index.html', 'malformed', blocked);
    expect(get('toggle').hidden).toBe(false);
    get('toggle').click();
    resize(true);
    get('toggle').click();
    expect(get('drawer').open).toBe(true);
    expect(get('drawer').querySelectorAll('a')).toHaveLength(8);
    resize(false);
    expect(get('drawer').open).toBe(false);
    expect(get('sidebar').querySelector('[aria-current]').title).toBe('Home');
});

it('searches live registries, resolves nested paths and supports keyboard selection and dismissal', () => {
    const { get, key } = load();
    get('search').focus();
    key(get('search'), 'k', { metaKey: true });
    expect(page.document.activeElement).toBe(get('query'));
    const activeTools = page.window.eval('calculators').filter(item => item.path && item.status !== 'coming-soon');
    const workflows = page.window.FormulaFoundryWorkflows.WORKFLOWS;
    expect(get('matches').children).toHaveLength(activeTools.length + workflows.length + get('nav').querySelectorAll('a').length);
    get('query').value = 'shaft';
    get('query').dispatchEvent(new page.window.Event('input'));
    expect(get('matches').firstChild.href).toMatch(/\/workflows\/shaft-bearing.html$/);
    key(get('query'), 'ArrowDown');
    expect(get('query').getAttribute('aria-activedescendant')).toBe('studio-option-1');
    get('query').value = 'no-such-tool';
    get('query').dispatchEvent(new page.window.Event('input'));
    expect(get('count').textContent).toMatch(/No matches/);
    key(get('query'), 'Escape');
    expect(page.document.activeElement).toBe(get('search'));
});

it('dismisses an overlay outside or with Escape and keeps pinned navigation expanded', () => {
    const { get, key } = load('calculators/shaft-torsion.html', 'collapsed');
    const expanded = () => get('toggle').getAttribute('aria-expanded');
    get('toggle').click();
    get('nav').click();
    expect(expanded()).toBe('true');
    page.document.body.click();
    expect(expanded()).toBe('false');
    get('toggle').click();
    key(get('pin'), 'Escape');
    expect(expanded()).toBe('false');
    expect(page.document.activeElement).toBe(get('toggle'));
    get('toggle').click();
    get('pin').click();
    page.document.body.click();
    expect(expanded()).toBe('true');
});

it('dismisses the mobile drawer from the backdrop and keeps clicks in its padding inside', () => {
    const { get, resize } = load();
    resize(true);
    get('toggle').click();
    get('drawer').getBoundingClientRect = () => ({ left: 0, top: 0, right: 285, bottom: 800 });
    const click = x => get('drawer').dispatchEvent(new page.window.MouseEvent('click', { clientX: x, clientY: 50 }));
    click(8);
    expect(get('drawer').open).toBe(true);
    click(310);
    expect(get('drawer').open).toBe(false);
});

it('discloses mobile categories and reveals filtered calculators immediately', () => {
    page = loadCalculatorPage('index.html', ['js/calculator-data.js', 'js/homepage.js'], window => {
        window.matchMedia = () => ({ matches: true, addEventListener() {} });
    });
    const grid = () => page.document.querySelector('.calculator-grid');
    expect(grid().hidden).toBe(true);
    const button = page.document.querySelector('.category-card button');
    expect(button.textContent).toMatch(/\d+ active/);
    button.click();
    expect(grid().hidden).toBe(false);
    button.click();
    page.window.buildHomepage('shaft');
    expect([...page.document.querySelectorAll('.calculator-grid')].every(item => !item.hidden)).toBe(true);
    const filter = page.document.getElementById('categoryFilter');
    filter.selectedIndex = 1;
    filter.dispatchEvent(new page.window.Event('change'));
    expect(grid().hidden).toBe(false);
});
