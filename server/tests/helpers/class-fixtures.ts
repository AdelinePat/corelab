import { NewClassRoom } from "../../src/classes/class-types";

let classCounter = 0;

export function buildNewClass(): NewClassRoom {
    classCounter += 1;
    return {
        name: `Any class name #${classCounter}`,
    };
}
