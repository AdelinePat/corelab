export type NewClassRoom = {
    name: string;
};

export type ClassRoom = NewClassRoom & {
    id: number;
};