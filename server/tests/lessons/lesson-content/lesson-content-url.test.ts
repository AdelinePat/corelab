import { describe, it, expect } from "vitest";
import { sanitizeUrl } from "../../../src/lessons/lessons-content/lesson-content-url";

describe("sanitizeUrl", () => {
    it.each([
        {
            name: "an HTTP URL",
            input: "http://example.com/image.png",
            expected: "http://example.com/image.png",
        },
        {
            name: "an HTTPS URL",
            input: "https://example.com/image.png",
            expected: "https://example.com/image.png",
        },
        {
            name: "an HTTPS URL with a port and path",
            input: "https://example.com:8443/path/image.png",
            expected: "https://example.com:8443/path/image.png",
        },
        {
            name: "a URL with surrounding whitespace",
            input: "  https://example.com/image.png  ",
            expected: "https://example.com/image.png",
        },
        {
            name: "a root-relative path",
            input: "/images/image.png",
            expected: "/images/image.png",
        },
        {
            name: "a dot-relative path",
            input: "./images/image.png",
            expected: "./images/image.png",
        },
    ])("should accept $name", ({ input, expected }) => {
        expect(sanitizeUrl(input)).toBe(expected);
    });

    it.each([
        { name: "an empty string", input: "" },
        { name: "only whitespace", input: "   " },
        { name: "a protocol-relative URL", input: "//example.com/image.png" },
        { name: "a JavaScript URL", input: "javascript:alert(1)" },
        { name: "a data URL", input: "data:image/png;base64,AAAA" },
        { name: "a mailto URL", input: "mailto:test@example.com" },
        { name: "a telephone URL", input: "tel:+123456789" },
        { name: "an FTP URL", input: "ftp://example.com/file" },
        {
            name: "a URL with credentials",
            input: "https://user:password@example.com/",
        },
        {
            name: "a URL containing a backslash",
            input: "https://example.com\\image.png",
        },
        {
            name: "a URL containing a newline",
            input: "https://example.com/\nimage.png",
        },
        {
            name: "a URL containing a tab",
            input: "https://example.com/\timage.png",
        },
        { name: "a plain relative path", input: "images/image.png" },
        { name: "a malformed absolute URL", input: "https://" },
    ])("should reject $name", ({ input }) => {
        expect(sanitizeUrl(input)).toBeNull();
    });
});
