import type { UserWithActiveFlag } from "../users/user-types";

export type NewClassRoom = {
    name: string;
};

export type ClassRoom = NewClassRoom & {
    id: number;
};

export type ClassRoomAndMembers = ClassRoom & {
    students: UserWithActiveFlag[];
};
