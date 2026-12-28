import React from "react";
import { useAuth } from "../domains/auth/context/AuthProvider";
import { StaffRoles } from "../domains/auth/types";
import AdminHomePage from "./AdminHomePage";
import PersonalAccountPage from "./PersonalAccountPage";
import { LearnScreen } from "../domains/learning/components/LearnScreen";

// A COOK gets the personal account instead of the order desk. Everything else is unchanged.
// Learn opens over either home while the address is under /admin/learn.
function AdminEntryPage(): JSX.Element {
    const { role } = useAuth();
    return (
        <>
            {role === StaffRoles.COOK ? <PersonalAccountPage /> : <AdminHomePage />}
            <LearnScreen />
        </>
    );
}

export default AdminEntryPage;
