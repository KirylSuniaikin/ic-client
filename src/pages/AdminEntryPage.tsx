import React from "react";
import { useAuth } from "../domains/auth/context/AuthProvider";
import { StaffRoles } from "../domains/auth/types";
import AdminHomePage from "./AdminHomePage";
import PersonalAccountPage from "./PersonalAccountPage";
import ContentCreatorPage from "./ContentCreatorPage";

// A COOK gets the personal account and a CONTENT_CREATOR only their task board, instead of the
// order desk. Every /admin path lands here, so neither can reach another role's screen by URL.
function AdminEntryPage(): JSX.Element {
    const { role } = useAuth();
    if (role === StaffRoles.CONTENT_CREATOR) return <ContentCreatorPage />;
    return role === StaffRoles.COOK ? <PersonalAccountPage /> : <AdminHomePage />;
}

export default AdminEntryPage;
