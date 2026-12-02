import { describe, it, expect } from "vitest";
import { normalizeColor } from "../../../src/lessons/lessons-content/lesson-content-color";

describe("normalizeColor", () => {
    it.each([
        ["#e11d48", "#e11d48"],
        ["#E11D48", "#e11d48"],
        ["#f00", "#ff0000"],
        ["  #FF0000  ", "#ff0000"],
        ["rgb(255, 0, 10)", "#ff000a"],
        ["rgba(0,128,0,0.5)", "#008000"],
        ["Red", "#ff0000"],
        ["grey", "#808080"],
    ])("should turn %s into %s", (input, expected) => {
        expect(normalizeColor(input)).toBe(expected);
    });

    it.each([
        [""],
        [null],
        [undefined],
        ["#12345"],
        ["rgb(300, 0, 0)"],
        ["red; background: url(x)"],
        ["url(javascript:alert(1))"],
        ["var(--brand)"],
        ["hotpink"], // a name we do not know: ignored rather than guessed
    ])("should refuse %s", (input) => {
        expect(normalizeColor(input)).toBeNull();
    });
});
