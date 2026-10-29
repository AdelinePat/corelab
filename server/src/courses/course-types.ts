export type NewCourse = {
    title: string;
    description: string;
};

// what comes back from the DB
export type Course = NewCourse & {
    id: number;
};