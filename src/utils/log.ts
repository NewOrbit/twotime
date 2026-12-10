/* eslint-disable no-console */

import chalk, { chalkStderr } from "chalk";
import { table, getBorderCharacters } from "table";

// Errors, warnings and diagnostics go to stderr, so that a script or an agent reading stdout
// gets only what the command was asked for.
export const log = {
    error: (message: string) => console.error(chalkStderr.red("[ERROR] ") + message),
    warn: (message: string) => console.error(chalkStderr.yellow(`[WARN] ${message}`)), // insufficient visual impact unless whole text is coloured
    info: (message: string) => console.log(chalk.cyan("[INFO] ") + message),
    // For lines that say how twotime is running rather than what the command did
    diagnostic: (message: string) => console.error(chalkStderr.cyan("[INFO] ") + message),
    plain: (message: string) => console.log(message),
    json: (value: unknown) => console.log(JSON.stringify(value, null, 4)),
    table: (headers: string[], rows: string[][]) => {
        const data = [headers.map((h) => chalk.bold(h)), ...rows];

        const tableBorder = mapValues(getBorderCharacters("honeywell"), (char) => chalk.gray(char || ""));

        const output = table(data, {
            border: tableBorder,
            columns: {
                0: {
                    paddingLeft: 2,
                    paddingRight: 2,
                },
                1: {
                    paddingLeft: 2,
                    paddingRight: 2,
                },
                2: {
                    paddingLeft: 4,
                    paddingRight: 4,
                },
            },
        });

        console.log(output);
    },
};

// Replacement for lodash.mapvalues courtesy of Copilot
const mapValues = <T, U>(obj: Record<string, T>, fn: (value: T, key: string) => U): Record<string, U> => {
    return Object.fromEntries(Object.entries(obj).map(([key, value]) => [key, fn(value, key)]));
};
