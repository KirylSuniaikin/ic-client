import { useAuth } from "../../auth/context/AuthProvider";
import { useCrewPush } from "../hooks/useCrewPush";

/** Renders nothing: mounted by the router in IC Crew only, where it needs router access. */
export function CrewPushBridge(): null {
    const { userId } = useAuth();
    useCrewPush(userId);
    return null;
}
