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
    update: {
        title: { optional: "New update is ready", required: "Update required" },
        fixes: "Bug fixes and improvements",
        action: "Update",
        later: "Not now",
        contactSupport: "Contact support",
    },
} as const;
