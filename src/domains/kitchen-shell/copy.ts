// Plain English, hardcoded: staff surfaces (AuthPage, AdminHomePage) do not use i18n, and these
// strings must stay out of the customer namespaces. Flagged for owner sign-off.
export const KITCHEN_SHELL_COPY = {
    workstationOnly: {
        title: "This app is for kitchen workstation accounts",
        body: "The account you signed in with can't use IC Workstation, so you have been signed out. Sign in with the workstation account for this branch.",
        button: "Back to sign in",
    },
    personalOnly: {
        title: "This app is for personal accounts",
        body: "You signed in with a workstation account, so you have been signed out. Use IC Workstation on the kitchen tablet, and sign in here with your own account.",
        button: "Back to sign in",
    },
    updateRequired: {
        title: "Update required",
        body: "This version of IC Workstation is no longer supported. Install the latest version from Google Play to keep receiving orders.",
        crewBody: "This version of IC Crew is no longer supported. Install the latest version to keep using it.",
        installedLabel: "Installed version",
        minimumLabel: "Minimum required version",
        openStore: "Open Google Play",
        openAppStore: "Open the App Store",
        contactSupport: "Contact support",
    },
    updateAvailable: {
        title: "A new version is available",
        body: "Update IC Workstation when you have a moment.",
        crewBody: "Update IC Crew when you have a moment.",
        versionLabel: "New version",
        update: "Update",
        later: "Later",
    },
} as const;
