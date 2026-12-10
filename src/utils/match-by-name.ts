interface Named {
    id: number;
    name: string;
}

export type NameMatch<T> = { kind: "found"; item: T } | { kind: "ambiguous"; candidates: T[] } | { kind: "none" };

const single = <T>(matches: T[]): NameMatch<T> | null => {
    const [first, ...rest] = matches;

    if (first === undefined) {
        return null;
    }

    return rest.length === 0 ? { kind: "found", item: first } : { kind: "ambiguous", candidates: matches };
};

/**
 * Pick one item from text typed on the command line, where nobody is there to choose from a list.
 * An id wins, then a complete name, then the only name containing the text. Case is ignored.
 * @param {Named[]} items the items to choose from
 * @param {string} wanted an id, a name or part of a name
 * @returns {NameMatch} the item found, the candidates if the text fits several, or no match
 */
export const matchByName = <T extends Named>(items: T[], wanted: string): NameMatch<T> => {
    const text = wanted.trim().toUpperCase();

    if (text.length === 0) {
        return { kind: "none" };
    }

    return (
        single(items.filter((item) => String(item.id) === text)) ??
        single(items.filter((item) => item.name.toUpperCase() === text)) ??
        single(items.filter((item) => item.name.toUpperCase().includes(text))) ?? { kind: "none" }
    );
};
