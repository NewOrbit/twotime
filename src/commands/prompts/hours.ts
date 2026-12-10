import { input } from "@inquirer/prompts";

import { parseHours } from "../../utils/parse-hours.ts";

export const askHours = async (message: string, defaultValue?: number) => {
    // Ensure this method can't return until the user has entered a valid number
    let confirmedHours: number | null = null;
    while (confirmedHours === null) {
        const hours = await input({
            message: `${message} (0.00 or 0:00)`,
            // An undefined default is the same as not offering one at all
            default: defaultValue?.toFixed(2),
            validate: (value) => (parseHours(value) !== null ? true : "Enter a duration in the format 0.00 or 0:00"),
            // Clear a rejected value, otherwise the retry appends to what was typed before
            theme: { validationFailureMode: "clear" },
        });

        confirmedHours = parseHours(hours);
    }

    return confirmedHours;
};
