import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { registerCrewPushDevice, setCrewNotificationNavigator } from "../../../shared/platform/crewPush";

/**
 * IC Crew: a tapped notification opens its page inside the app, and a signed-in person's phone is
 * registered for alerts (at sign-in and on every start while signed in).
 */
export function useCrewPush(userId: number | null | undefined): void {
    const navigate = useNavigate();

    useEffect(() => setCrewNotificationNavigator((path: string) => navigate(path)), [navigate]);

    useEffect(() => {
        if (userId === null || userId === undefined) return;
        void registerCrewPushDevice();
    }, [userId]);
}
