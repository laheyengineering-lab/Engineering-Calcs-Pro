import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadCore } from '../helpers/browser-test-utils.js';

let page;
beforeAll(() => { page = loadCore(['js/engineering-units.js', 'js/calculator-data.js']); });
afterAll(() => page.dom.window.close());

it('keeps a verification matrix for every active calculator route', () => {
    const matrix = readFileSync('docs/calculator-trust-evidence.md', 'utf8');
    const rows = [...matrix.matchAll(/^\| `(calculators\/[^ `]+\.html)` \| [^|]+ \| [^|]+ \|$/gm)];
    const routes = page.window.eval('calculators.filter(tool => tool.status !== "coming-soon").map(tool => tool.path)');
    expect(rows.map((match) => match[1]).sort()).toEqual([...routes].sort());
});

it('renders only genuine zero as zero and handles extreme finite scales', () => {
    const format = page.window.formatEngineeringValue;
    expect(format(-0, { locale: 'en-US' })).toBe('0');
    expect(format(-2.04317123259e-8, { locale: 'en-US' })).toBe('-2.04317e-8');
    expect(format(Number.MIN_VALUE, { locale: 'en-US' })).toMatch(/e-324$/);
    expect(format(Number.MAX_VALUE, { locale: 'en-US' })).toBe('1.79769e308');
    expect(format(12.3456789, { digits: 4, locale: 'en-US' })).toBe('12.35');
    expect(format(1000, { locale: 'en-US' })).toBe('1,000');
});
