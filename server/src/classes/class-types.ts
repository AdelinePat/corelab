import type { UserWithActiveFlag } from "../users/user-types";
import {
    NewClassRoomSchema,
    ClassRoomSchema,
    ClassRoomAndMembersSchema,
} from "./class-schemas";
import { z } from "zod";

export type NewClassRoom = z.infer<typeof NewClassRoomSchema>;

export type ClassRoom = z.infer<typeof ClassRoomSchema>;

export type ClassRoomAndMembers = z.infer<typeof ClassRoomAndMembersSchema>;
