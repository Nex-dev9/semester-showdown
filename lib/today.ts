import "server-only";
import { isDate, localDate } from "./dates";
import { DEMO } from "./env";
export const today = () => (DEMO && isDate(process.env.DEMO_TODAY) ? process.env.DEMO_TODAY! : localDate());
