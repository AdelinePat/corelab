// Colors of the text (COLOR) and behind it (HIGHLIGHT).
// Everything is turned into one form, "#rrggbb" in lower case: the only form stored,
// so a color can never carry anything else (no CSS, no url(...)).

export const HEX_COLOR_PATTERN = /^#[0-9a-f]{6}$/;

// the yellow of a <mark> that gives no color of its own
export const DEFAULT_HIGHLIGHT_COLOR = "#fef08a";

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const RGB = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*[\d.]+\s*)?\)$/i;

// the few names that HTML exports really use (Word, Google Docs…)
const NAMED: Record<string, string> = {
    black: "#000000",
    white: "#ffffff",
    red: "#ff0000",
    green: "#008000",
    blue: "#0000ff",
    yellow: "#ffff00",
    orange: "#ffa500",
    purple: "#800080",
    gray: "#808080",
    grey: "#808080",
};

function toHex(channel: number): string {
    return channel.toString(16).padStart(2, "0");
}

// "#F00", "#ff0000", "rgb(255, 0, 0)", "red" -> "#ff0000"; anything else -> null
export function normalizeColor(value: string | null | undefined): string | null {
    if (!value) return null;
    const color = value.trim().toLowerCase();

    if (HEX.test(color)) {
        const digits = color.slice(1);
        return digits.length === 3
            ? `#${[...digits].map((digit) => digit + digit).join("")}`
            : color;
    }

    const rgb = RGB.exec(color);
    if (rgb) {
        const channels = rgb.slice(1, 4).map(Number);
        if (channels.some((channel) => channel > 255)) return null;
        return `#${channels.map(toHex).join("")}`;
    }

    return NAMED[color] ?? null;
}
