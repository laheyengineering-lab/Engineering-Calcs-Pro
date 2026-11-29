import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { loadCalculatorPage } from '../helpers/browser-test-utils.js';

const reportKey = 'formulaFoundry.projectReport';
const existingReport = JSON.parse(readFileSync('tests/fixtures/project-report-before-graphics-2.json', 'utf8'));

function setupHub(rawReport) {
    const storage = {
        getItem: vi.fn((key) => key === reportKey ? rawReport : null),
        setItem: vi.fn(),
        removeItem: vi.fn(),
        clear: vi.fn()
    };
    const page = openHub(() => storage);
    return { ...page, storage };
}

function openHub(getStorage) {
    const page = loadCalculatorPage('workflows/index.html', ['js/report-builder.js'], (window) => {
        Object.defineProperty(window, 'localStorage', { configurable: true, get: getStorage });
    });
    const summary = page.document.querySelector('[data-saved-report]');
    return { ...page, summary, link: summary.querySelector('[data-saved-report-count]') };
}

describe('Saved work on the Engineering Workflows hub', () => {
    it('links to the report and counts only restorable entries from existing storage', () => {
        const [entry] = existingReport.entries;
        const rawReport = JSON.stringify({
            ...existingReport,
            entries: [entry, entry, { id: 'broken' }, { ...entry, id: 'second-entry' }]
        });
        const { document, summary, link, storage, window } = setupHub(rawReport);
        expect(document.querySelector('script[src="../js/report-builder.js"]')).not.toBeNull();
        expect(summary.hidden).toBe(false);
        expect(link.getAttribute('href')).toBe('../report.html');
        expect(link.textContent).toBe('Open Project Reports (2 saved entries)');
        const badge = document.querySelector('.report-count');
        expect(badge.hidden).toBe(false);
        expect(badge.textContent).toBe('2');
        expect(badge.getAttribute('aria-hidden')).toBe('true');
        expect(badge.closest('a').getAttribute('aria-label')).toBe('Project Reports (2 saved entries)');

        storage.getItem.mockReturnValue(JSON.stringify({ ...existingReport, entries: [entry] }));
        window.dispatchEvent(new window.PageTransitionEvent('pageshow'));
        expect(link.textContent).toBe('Open Project Reports (1 saved entry)');

        storage.getItem.mockReturnValue(null);
        window.dispatchEvent(new window.StorageEvent('storage', { key: reportKey }));
        expect(summary.hidden).toBe(true);
        expect(badge.hidden).toBe(true);
        expect(badge.closest('a').hasAttribute('aria-label')).toBe(false);
        expect(storage.setItem).not.toHaveBeenCalled();
        expect(storage.removeItem).not.toHaveBeenCalled();
        expect(storage.clear).not.toHaveBeenCalled();
    });

    it.each([
        ['empty storage', null],
        ['malformed JSON', '{ invalid JSON'],
        ['an unsupported schema', JSON.stringify({ schemaVersion: -1, entries: existingReport.entries })],
        ['an invalid entry', JSON.stringify({ schemaVersion: existingReport.schemaVersion, entries: [null] })]
    ])('hides the summary for %s without modifying storage', (_, rawReport) => {
        const { summary, storage } = setupHub(rawReport);
        expect(summary.hidden).toBe(true);
        expect(storage.setItem).not.toHaveBeenCalled();
        expect(storage.removeItem).not.toHaveBeenCalled();
        expect(storage.clear).not.toHaveBeenCalled();
    });

    it('hides the summary when accessing localStorage or reading a record throws', () => {
        function denied() { throw new Error('Storage is unavailable'); }
        expect(openHub(denied).summary.hidden).toBe(true);
        expect(openHub(() => ({ getItem: denied })).summary.hidden).toBe(true);
    });
});
