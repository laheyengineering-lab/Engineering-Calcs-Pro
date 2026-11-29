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
