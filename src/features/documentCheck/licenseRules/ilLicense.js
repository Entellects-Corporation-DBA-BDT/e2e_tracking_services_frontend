// Adapted from DocCheckLatest commit 7b4bf221eb6f1c7a3e6c220a7a6feddb1e924e8e. Printed-field checks only.
// Illinois driver's license consistency helpers.
// NOTE: reverse-engineered from public patterns, not an official spec.
const SOUNDEX_MAP = {
    B: "1", F: "1", P: "1", V: "1",
    C: "2", G: "2", J: "2", K: "2", Q: "2", S: "2", X: "2", Z: "2",
    D: "3", T: "3",
    L: "4",
    M: "5", N: "5",
    R: "6",
};
export function soundex(name) {
    const letters = name.toUpperCase().replace(/[^A-Z]/g, "");
    if (!letters)
        return "";
    const first = letters[0];
    let out = first;
    let prev = SOUNDEX_MAP[first] ?? "";
    for (let i = 1; i < letters.length && out.length < 4; i++) {
        const ch = letters[i];
        const code = SOUNDEX_MAP[ch] ?? "";
        if (code) {
            if (code !== prev)
                out += code;
            prev = code;
        }
        else if (ch !== "H" && ch !== "W") {
            prev = "";
        }
    }
    return out.padEnd(4, "0");
}
export function expectedNameCode(lastName) {
    return soundex(lastName);
}
export function expectedBirthCode(dob, sex) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob);
    if (!m)
        throw new Error("dob must be YYYY-MM-DD");
    const year = Number(m[1]);
    const month = Number(m[2]);
    const day = Number(m[3]);
    if (month < 1 || month > 12 || day < 1 || day > 31)
        throw new Error("invalid dob");
    const yy = String(year % 100).padStart(2, "0");
    const value = (month - 1) * 31 + day + (sex === "F" ? 600 : 0);
    return yy + String(value).padStart(3, "0");
}
export const LICENSE_RE = /^[A-Z]\d{3}-\d{4}-\d{4}$/;
export function checkLicenseNumber(license, lastName, dob, sex) {
    const out = [];
    const fmt = LICENSE_RE.test(license);
    out.push({
        id: "format",
        name: "License number format",
        result: fmt ? "pass" : "fail",
        detail: fmt ? "Matches A123-4567-8901" : "Expected format A123-4567-8901",
    });
    if (!fmt)
        return out;
    const digits = license.replace(/-/g, "");
    const nameCode = expectedNameCode(lastName);
    const gotName = digits.slice(0, 4);
    out.push({
        id: "name_code",
        name: "Name code (letter + Soundex)",
        result: gotName === nameCode ? "pass" : "fail",
        detail: gotName === nameCode ? `Matches ${nameCode}` : `Expected ${nameCode}, found ${gotName}`,
    });
    const birth = expectedBirthCode(dob, sex);
    const gotBirth = digits.slice(-5);
    out.push({
        id: "birth_code",
        name: "Birth date / sex code",
        result: gotBirth === birth ? "pass" : "fail",
        detail: gotBirth === birth ? `Ends in ${birth}` : `Expected last 5 digits ${birth}, found ${gotBirth}`,
    });
    return out;
}
