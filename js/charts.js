import { strengthHistory } from "./charts/strength-history.js";
export function charts(sets, profile = {}) {
  return strengthHistory(sets, { profile });
}
