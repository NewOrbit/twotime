#!/usr/bin/env node

import packageInfo from "../package.json" with { type: "json" };

import { ApiProvider } from "./api-provider.ts";

import { runCli } from "./cli.ts";

// Prompts need a terminal to read from. Without one, the commands take everything from flags.
const hasTerminal = process.stdin.isTTY === true;

// A function rather than a top-level await: the bundle is CommonJS, which has none
const main = async () => {
    process.exitCode = await runCli(process.argv.slice(2), new ApiProvider(), packageInfo.version, hasTerminal);
};

void main();
