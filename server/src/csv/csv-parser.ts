
import { parse } from 'csv-parse/sync'
import { CsvParseError } from './csv-parse-error'

type CsvOptions = { separator?: string }

export function parseCsv(text: string, options: CsvOptions = {}): string[][] {
    try {
        return parse(text, {
            delimiter: options.separator ?? ';',   // ; is what Excel produces in many locales
            bom: true,                  // strips the invisible marker Excel adds at the file start
            skip_empty_lines: true,
            trim: true,                 // " Paris " -> "Paris"
            relax_column_count: true,   // don't throw on rows of different length
        })
    } catch (e) {
         throw new CsvParseError('The CSV file is malformed', { cause: e })
    }
}