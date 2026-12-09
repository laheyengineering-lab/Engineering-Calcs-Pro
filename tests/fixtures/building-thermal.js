import { createContext, runInContext } from 'node:vm';
import { readFileSync } from 'node:fs';

export const scripts = ['engineering-units', 'fluid-thermal-calculations', 'building-thermal-model', 'building-thermal-units'];
export function thermalContext(...extra) {
    const ctx = createContext({ Blob });
    ctx.window = ctx;
    for (const name of [...scripts, ...extra]) runInContext(readFileSync('js/' + name + '.js', 'utf8'), ctx);
    return ctx;
}
