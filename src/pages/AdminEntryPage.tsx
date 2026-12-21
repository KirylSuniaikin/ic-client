import React from "react";
import { useAuth } from "../domains/auth/context/AuthProvider";
import { StaffRoles } from "../domains/auth/types";
import AdminHomePage from "./AdminHomePage";
import PersonalAccountPage from "./PersonalAccountPage";

// A COOK gets the personal account instead of the order desk. Everything else is unchanged.
function AdminEntryPage(): JSX.Element {
    const { role } = useAuth();
    return role === StaffRoles.COOK ? <PersonalAccountPage /> : <AdminHomePage />;
}

export default AdminEntryPage;
