export default class RamError extends Error {
    constructor(
        message: string,
        public readonly code: string, // stable identifier, e.g. 'CSV_INVALID'
        options?: { cause?: unknown },
    ) {
        super(message, options); // 'cause' keeps the original error attached
        this.name = new.target.name; // shows 'CsvParseError' in logs, not 'Error'
    }
}
