import { afterEach, beforeEach, mock } from "node:test";

/**
 * Keep the commands' progress lines out of the test report, for suites that assert on what
 * a command did rather than on what it printed. Call it inside a describe block.
 */
export const silenceOutput = () => {
    beforeEach(() => {
        mock.method(console, "log", () => undefined);
        mock.method(console, "error", () => undefined);
    });

    afterEach(() => {
        mock.restoreAll();
    });
};

/**
 * Run something and collect what it wrote, keeping stdout and stderr apart because the
 * difference is what lets a script parse one and show the other.
 * @param {Function} run the code to run
 * @returns {object} the text written to each stream and the value returned
 */
export const captureOutput = async <T>(run: () => Promise<T>) => {
    const stdout: string[] = [];
    const stderr: string[] = [];
    const log = mock.method(console, "log", (message: string) => {
        stdout.push(message);
    });
    const error = mock.method(console, "error", (message: string) => {
        stderr.push(message);
    });

    try {
        const result = await run();

        return { result, stdout: stdout.join("\n"), stderr: stderr.join("\n") };
    } finally {
        log.mock.restore();
        error.mock.restore();
    }
};
