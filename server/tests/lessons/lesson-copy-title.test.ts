import { describe, it, expect } from "vitest";
import { pickCopyTitle } from "../../src/lessons/lesson-copy-title";

describe("pickCopyTitle", () => {
    it("should add (copy) when the title is free", () => {
        expect(pickCopyTitle("Intro", ["Intro"])).toBe("Intro (copy)");
    });

    it("should number the copy when (copy) is already taken", () => {
        const taken = ["Intro", "Intro (copy)", "Intro (copy 2)"];

        expect(pickCopyTitle("Intro", taken)).toBe("Intro (copy 3)");
    });

    it("should keep (copy) when only the original title exists in another course", () => {
        expect(pickCopyTitle("Intro", [])).toBe("Intro (copy)");
    });

    it("should cut a long title so that the result fits in 255 characters", () => {
        const longTitle = "a".repeat(255);

        const result = pickCopyTitle(longTitle, [longTitle]);

        expect(result).toHaveLength(255);
        expect(result.endsWith(" (copy)")).toBe(true);
    });
});
