const MAX_TITLE_LENGTH = 255; // lessons.title is a VARCHAR(255)

function copySuffix(copyNumber: number): string {
    return copyNumber === 1 ? " (copy)" : ` (copy ${copyNumber})`;
}

// "Intro" -> "Intro (copy)", or "Intro (copy 2)", "Intro (copy 3)"… when the
// title is already taken in the target course. takenTitles must include the
// archived lessons too: the UNIQUE (course_id, title) key counts them.
export function pickCopyTitle(title: string, takenTitles: Iterable<string>): string {
    const taken = new Set(takenTitles);

    for (let copyNumber = 1; ; copyNumber++) {
        const suffix = copySuffix(copyNumber);
        // a long title is cut so that the suffix always fits
        const candidate = title.slice(0, MAX_TITLE_LENGTH - suffix.length) + suffix;
        if (!taken.has(candidate)) return candidate;
    }
}
