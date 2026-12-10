/**
 * A failure the person or agent running twotime can act on: a missing flag, a name that
 * matches nothing, a change Harvest refused. It is reported as its message alone, where any
 * other error is a bug and keeps its stack trace.
 */
export class CommandFailure extends Error {
    constructor(message: string) {
        super(message);
        this.name = "CommandFailure";
    }
}
