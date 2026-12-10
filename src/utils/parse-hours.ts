import { parseDuration } from "./parse-duration.ts";

// The whole text has to be a duration, because parseDuration finds one anywhere in it:
// "100:30" would otherwise be read as 0:30, and "-1:30" as 1:30.
const HOURS_AND_MINUTES = /^\d{0,2}:[0-5]\d$/;
const DECIMAL_HOURS = /^(\d+\.?\d*|\.\d+)$/;

/**
 * Read a number of hours written either as a decimal (1.5) or as hours and minutes (1:30).
 * @param {string} value the text typed at a prompt or passed to a flag
 * @returns {number | null} the hours, or null if the text is neither form
 */
export const parseHours = (value: string) => {
    const text = value.trim();

    if (DECIMAL_HOURS.test(text)) {
        return Number(text);
    }

    const duration = HOURS_AND_MINUTES.test(text) ? parseDuration(text) : null;

    return duration === null ? null : duration.hours + duration.minutes / 60;
};
