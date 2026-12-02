// Adapted from DocCheckLatest commit 7b4bf221eb6f1c7a3e6c220a7a6feddb1e924e8e. Printed-field checks only.
import { texasConfig } from "./txConfig";
function yearsBetween(issue, expiry) {
    return (expiry.getTime() - issue.getTime()) / (365.2425 * 24 * 60 * 60 * 1000);
}
function sameMonthDay(a, b) {
    return a.getUTCMonth() === b.getUTCMonth() && a.getUTCDate() === b.getUTCDate();
}
export function texasExpiryCheck(input) {
    const { dateOfBirth, issueDate, expirationDate } = input;
    if (input.limitedTerm) {
        return { result: "skipped", detail: "Expiry depends on lawful presence period." };
    }
    if (!dateOfBirth || !issueDate || !expirationDate) {
        return { result: "skipped", detail: "Valid dates of birth, issue, and expiry are required to evaluate the Texas expiration rule." };
    }
    const ageAtIssue = Math.floor((issueDate.getTime() - dateOfBirth.getTime()) / (365.2425 * 24 * 60 * 60 * 1000));
    if (ageAtIssue < texasConfig.minimumAgeAtIssue) {
        const eighteenth = new Date(dateOfBirth.getTime());
        eighteenth.setUTCFullYear(dateOfBirth.getUTCFullYear() + 18);
        const matches = eighteenth.getTime() === expirationDate.getTime();
        return {
            result: matches ? "pass" : "fail",
            detail: matches
                ? "The card expires on the holder's 18th birthday, as expected for a minor card."
                : "Under 18 at issue: the card must expire on the 18th birthday.",
        };
    }
    if (ageAtIssue >= 85) {
        const span = yearsBetween(issueDate, expirationDate);
        const { min, max } = texasConfig.seniorSpanYears;
        const inWindow = span >= min && span <= max;
        return {
            result: inWindow ? "pass" : "review",
            detail: inWindow
                ? `Age 85+ at issue: the ${span.toFixed(1)}-year span is within the expected 1-4 year window.`
                : `Age 85+ at issue: the ${span.toFixed(1)}-year span is outside the expected 1-4 year window and needs manual review.`,
        };
    }
    const birthdayMatches = sameMonthDay(expirationDate, dateOfBirth);
    const span = yearsBetween(issueDate, expirationDate);
    const { min, max } = texasConfig.standardSpanYears;
    const spanInWindow = span >= min && span <= max;
    if (birthdayMatches && spanInWindow) {
        return {
            result: "pass",
            detail: "The expiry month/day matches the date of birth and the span is inside the expected window.",
        };
    }
    const reasons = [];
    if (!birthdayMatches)
        reasons.push("the expiry month/day does not match the date of birth");
    if (!spanInWindow) {
        reasons.push(span < min
            ? `the span is ${span.toFixed(1)} years, shorter than expected`
            : `the span is ${span.toFixed(1)} years, longer than expected`);
    }
    return {
        result: "review",
        detail: `Needs review: ${reasons.join("; ")}. A new Texas license expires about 8 years out; shorter spans are possible for late renewals.`,
    };
}
export function texasDirectorCheck(input) {
    if (!input.directorName.trim()) {
        return { result: "skipped", detail: "Director name not provided." };
    }
    if (!input.issueDate) {
        return { result: "skipped", detail: "A valid issue date is required to look up the DPS director." };
    }
    const issued = input.issueDate.toISOString().slice(0, 10);
    const office = texasConfig.directors.find((entry) => {
        const afterStart = issued >= entry.from;
        const beforeEnd = entry.through === null || issued <= entry.through;
        return afterStart && beforeEnd;
    });
    if (!office) {
        return { result: "skipped", detail: "The issue date is before the configured director table, so no comparison is possible." };
    }
    const matches = input.directorName.trim().toUpperCase() === office.name.toUpperCase();
    return {
        result: matches ? "pass" : "fail",
        detail: matches
            ? `${office.name} was the DPS director on the issue date.`
            : `Expected ${office.name} for the issue date, found ${input.directorName}.`,
    };
}
export function texasStarCheck(input) {
    if (input.starColor === "unknown") {
        return { result: "skipped", detail: "Star color not provided." };
    }
    if (input.issueDate && formatIso(input.issueDate) >= texasConfig.redesignDate && input.starColor === "gold") {
        return {
            result: "review",
            detail: "A gold star is unusual on cards issued on or after the August 18, 2025 redesign and needs manual review.",
        };
    }
    return { result: "pass", detail: "The REAL ID star marking is consistent with the issue date." };
}
export function texasDdLengthCheck(dd) {
    if (texasConfig.ddLength === null) {
        return { result: "skipped", detail: "DD length not configured; confirm on real cards first." };
    }
    const matches = dd.length === texasConfig.ddLength;
    return {
        result: matches ? "pass" : "review",
        detail: matches
            ? `The document discriminator has the configured ${texasConfig.ddLength}-character length.`
            : `Expected ${texasConfig.ddLength} characters in the document discriminator, found ${dd.length}.`,
    };
}
export function texasPhotoCheck() {
    return { result: "skipped", detail: "Not calibrated for Texas portraits." };
}
function formatIso(date) {
    return date.toISOString().slice(0, 10);
}
