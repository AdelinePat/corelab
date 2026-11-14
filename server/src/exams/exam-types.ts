// what the importer produces (only what the CSV contains)
export type NewChoice = {
    label: string;
    isCorrect: boolean;
};

export type NewQuestion = {
    prompt: string;
    choices: NewChoice[];
};
