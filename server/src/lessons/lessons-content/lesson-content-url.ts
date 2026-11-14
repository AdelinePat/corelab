function isWebUrl(parsedUrl: URL): boolean {
    return parsedUrl.protocol === "http:" || parsedUrl.protocol === "https:";
}

function hasHostAndNoCredentials(parsedUrl: URL): boolean {
    return parsedUrl.hostname !== "" &&
            !parsedUrl.username &&
            !parsedUrl.password
}

export function sanitizeUrl(urlString: string | undefined): string | null {
    const url = (urlString ?? "").trim();
    if (!url) return null;

    if (/[\u0000-\u001f\u007f\\]/.test(url)) return null;

    if (url.startsWith("/") && !url.startsWith("//")) {
        return url;
    }

    if (url.startsWith("./")) {
        return url;
    }

    try {
        const parsedUrl = new URL(url);
        if (isWebUrl(parsedUrl) && hasHostAndNoCredentials(parsedUrl)) {
            return parsedUrl.href
        }
    } catch {
        return null;
    }

    return null;
}
