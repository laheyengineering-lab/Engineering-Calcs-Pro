// Evaluated inside Chromium by bolted-joint.py.
({ scopes, wholeValues, scrollers, controls }) => {
    const violations = [];
    const tolerance = 1;
    const viewportWidth = document.documentElement.clientWidth;
    const leaves = document.querySelectorAll(scopes);
    const describe = (element, text) => {
        const caption = element.closest('table.report-data-table')?.caption?.textContent;
        return `${caption ?? element.closest('[id]')?.id ?? element.tagName}: ${text}`;
    };
    const box = (element) => {
        const rect = element.getBoundingClientRect();
        const left = rect.left + element.clientLeft;
        const top = rect.top + element.clientTop;
        return { left, top, right: left + element.clientWidth, bottom: top + element.clientHeight };
    };
    const clipped = (rect, bounds, axis) => axis === 'x'
        ? rect.left < bounds.left - tolerance || rect.right > bounds.right + tolerance
        : rect.top < bounds.top - tolerance || rect.bottom > bounds.bottom + tolerance;

    if (document.documentElement.scrollWidth > viewportWidth + tolerance || window.scrollX !== 0) {
        violations.push(`document has horizontal overflow (client ${viewportWidth}, scroll ${document.documentElement.scrollWidth})`);
    }

    for (const root of leaves) {
        const range = document.createRange();
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            const element = node.parentElement;
            if (element.closest('svg, script, style, option, .katex, .sr-only, .visually-hidden')) continue;
            if (getComputedStyle(element).visibility !== 'visible') continue;
            range.selectNodeContents(node);
            if (!range.getClientRects().length) continue;
            const region = scrollers && element.closest(scrollers);
            const cell = element.closest('th, td');
            const tokens = wholeValues && element.closest(wholeValues)
                ? node.data.matchAll(/\S(?:.*\S)?/g)
                : node.data.matchAll(/[-+−]?\d[\d,.]*(?:\s+(?:N(?:·m|\/mm)?|kN|MPa|mm²|cm²|in²|lbf)\b)?|\S+/g);
            for (const token of tokens) {
                range.setStart(node, token.index);
                range.setEnd(node, token.index + token[0].length);
                const rects = [...range.getClientRects()].filter(rect => rect.width && rect.height);
                if (rects.length !== 1) {
                    violations.push(describe(element, `split rendered text "${token[0]}"`));
                }
                for (const rect of rects) {
                    if (cell && clipped(rect, box(cell), 'x')) {
                        violations.push(describe(element, `text outside its cell "${token[0]}"`));
                    }
                    let reachable = !clipped(rect, { left: 0, right: viewportWidth }, 'x');
                    for (let ancestor = element; ancestor; ancestor = ancestor.parentElement) {
                        const style = getComputedStyle(ancestor);
                        if (style.display === 'inline' || !ancestor.clientWidth) continue;
                        const bounds = box(ancestor);
                        if (ancestor === region && /^(auto|scroll)$/.test(style.overflowX)) {
                            const start = rect.left - bounds.left + ancestor.scrollLeft;
                            const end = rect.right - bounds.left + ancestor.scrollLeft;
                            const regionVisible = !clipped(bounds, { left: 0, right: viewportWidth }, 'x');
                            reachable = regionVisible && start >= -tolerance && end <= ancestor.scrollWidth + tolerance
                                && end - start <= ancestor.clientWidth + tolerance;
                        } else if (style.overflowX !== 'visible' && clipped(rect, bounds, 'x')) {
                            violations.push(describe(element, `horizontally clipped text "${token[0]}"`));
                        }
                        if (/^(hidden|clip)$/.test(style.overflowY) && clipped(rect, bounds, 'y')) {
                            violations.push(describe(element, `vertically clipped text "${token[0]}"`));
                        }
                    }
                    if (!reachable) violations.push(describe(element, `unreachable text "${token[0]}"`));
                }
            }
        }
    }

    if (controls) {
        const elements = [...document.querySelectorAll(controls)].filter(element => element.checkVisibility());
        for (const [index, element] of elements.entries()) {
            const rect = element.getBoundingClientRect();
            const label = element.id || element.textContent.trim();
            if (clipped(rect, { left: 0, right: viewportWidth }, 'x')) {
                violations.push(`unreachable control "${label}"`);
            }
            for (const other of elements.slice(index + 1)) {
                const bounds = other.getBoundingClientRect();
                if (Math.min(rect.right, bounds.right) - Math.max(rect.left, bounds.left) > tolerance
                    && Math.min(rect.bottom, bounds.bottom) - Math.max(rect.top, bounds.top) > tolerance) {
                    violations.push(`overlapping controls "${label}" and "${other.id || other.textContent.trim()}"`);
                }
            }
        }
    }
    return [...new Set(violations)];
}
