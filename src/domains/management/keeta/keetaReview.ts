/**
 * Extra Keeta details on the orders screen (fee breakdown, receipt, orders out for delivery), asked for by Keeta's
 * reviewers. Off unless the build sets REACT_APP_KEETA_REVIEW=true.
 */
export function isKeetaReviewOn(): boolean {
    return process.env.REACT_APP_KEETA_REVIEW === "true";
}
