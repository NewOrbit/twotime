import { Command, CommanderError } from "commander";

import type { ApiProvider } from "./api-provider.ts";

import { registerCommands } from "./register-commands.ts";

import { TargetprocessApiError } from "./target-process/api-error.ts";

import { CommandFailure } from "./utils/command-failure.ts";
import { log } from "./utils/log.ts";

// Report a failed command and return the exit code for it
const reportFailure = (error: unknown) => {
    if (error instanceof CommanderError) {
        // --help, --version or a usage error. commander has already written its own output.
        return error.exitCode;
    }

    if (error instanceof CommandFailure) {
        log.error(error.message);
    } else if (error instanceof TargetprocessApiError) {
        log.error(`Targetprocess request failed: ${error.statusCode} ${error.message}`);
    } else {
        // Anything else is a bug, and the stack trace is what a bug report needs
        log.error(error instanceof Error ? (error.stack ?? error.message) : String(error));
    }

    return 1;
};

/**
 * Run twotime for one command line.
 * @param {string[]} argv the arguments after the program name
 * @param {ApiProvider} apiProvider the general API provider service
 * @param {string} packageVersion the twotime version
 * @param {boolean} hasTerminal true if there is a terminal to prompt on
 * @returns {number} the exit code: 0 if the command did what was asked, otherwise 1
 */
export const runCli = async (argv: string[], apiProvider: ApiProvider, packageVersion: string, hasTerminal: boolean) => {
    const program = new Command();

    // Before the commands are registered, because they inherit it. It makes commander throw where it would exit.
    program.name("twotime").version(packageVersion, "-v, --version").exitOverride();

    // twotime's own options only count before the command name. Otherwise commander looks for them along
    // the whole line and takes notes such as "-v2 release" for --version.
    program.enablePositionalOptions();

    registerCommands(program, apiProvider, packageVersion, hasTerminal);

    try {
        if (argv.length === 0) {
            program.help();
        }

        await program.parseAsync(argv, { from: "user" });

        return 0;
    } catch (error) {
        return reportFailure(error);
    }
};
