// Adapted from DocCheckLatest commit 7b4bf221eb6f1c7a3e6c220a7a6feddb1e924e8e. Printed-field checks only.
import { georgiaRule } from "./GA";
import { texasRule } from "./texasRule";
// License number formats differ by state. Until a state-specific module is
// configured, use a permissive alphanumeric format and review any mismatch
// instead of failing.
function genericRule(code) {
    return {
        code,
        licenseFormat: /^[A-Z0-9]{4,14}$/,
        formatMismatchResult: "review",
    };
}
const stateRules = {
    GA: georgiaRule,
    TX: texasRule,
};
export function getStateRule(state) {
    if (state === "IL")
        return null;
    return stateRules[state] ?? genericRule(state);
}
