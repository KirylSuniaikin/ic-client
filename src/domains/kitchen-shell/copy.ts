// Plain English, hardcoded: staff surfaces (AuthPage, AdminHomePage) do not use i18n, and these
// strings must stay out of the customer namespaces. Flagged for owner sign-off.
export const KITCHEN_SHELL_COPY = {
    workstationOnly: {
        title: "This app is for kitchen workstation accounts",
        body: "The account you signed in with can't use IC Kitchen, so you have been signed out. Sign in with the workstation account for this branch.",
        button: "Back to sign in",
    },
    updateRequired: {
        title: "Update required",
        body: "This version of IC Kitchen is no longer supported. Install the latest version from Google Play to keep receiving orders.",
        installedLabel: "Installed version",
        minimumLabel: "Minimum required version",
        openStore: "Open Google Play",
        contactSupport: "Contact support",
    },
} as const;
