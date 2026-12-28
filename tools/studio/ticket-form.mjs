import { ticketTypeLabels } from "../../src/lib/ticket-model.ts";
import { ticketFieldOrder, ticketFields } from "../../src/lib/ticket-fields.ts";

export const types = ticketTypeLabels["zh-CN"];
const permitted = new Set([
  "cinema",
  "screeningFormat",
  "language",
  "startTime",
  "endTime",
  "auditorium",
  "seat",
  "performance",
  "artist",
  "venue",
  "section",
  "teams",
  "time",
  "departure",
  "arrival",
  "carriage",
  "class",
  "transport",
  "branch",
  "total",
  "item",
]);
export function ticketInputs(type) {
  if (!Object.hasOwn(types, type)) return {};
  const keys = ticketFieldOrder[type].filter((k) => permitted.has(k));
  const values = Object.fromEntries(keys.map((key) => [key, "1"]));
  const fields = Object.fromEntries(
    ticketFields(type, values, "zh-CN").map((f) => [f.key, f.label]),
  );
  if (type === "train")
    return { fromStation: "出发站", toStation: "到达站", ...fields };
  if (["flight", "travel"].includes(type))
    return { from: "出发地", to: "目的地", ...fields };
  return fields;
}
