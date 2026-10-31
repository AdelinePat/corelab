export enum Role {
    Student = 'student',
    Admin = 'admin',
}

// what the importer produces (only what the CSV contains)
export type NewUser = {
    lastname: string;
    firstname: string;
    email: string;
    dateOfBirth?: Date,
    role?: Role;
};

// what the repository creates in the DB (the service adds role + hash)
export type NewUserRecord = NewUser & { role: Role; passwordHash: string };

// what comes back from the DB (has an id, never sent with its hash)
export type User = {
    id: number;
    lastname: string;
    firstname: string;
    email: string;
    role: Role;
};

export type UserWithPasswordDate = User & {
    passwordChangedAt: Date | null;
};

export type UserWithActiveFlag = User & {
    isActive: boolean;
};

export type UserForLogin = UserWithPasswordDate & {
    passwordHash: string;
};
