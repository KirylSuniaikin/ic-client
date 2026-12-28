import { useRef } from "react";
import type { MouseEvent } from "react";
import { Box, Fab } from "@mui/material";
import { useTranslation } from "react-i18next";
import { TextTitle } from "../shared/components/typography";
import { LanguageToggle } from "../shared/components/LanguageToggle";
import { CustomerIconButton } from "../domains/customer-auth/components/CustomerIconButton";
import BranchScheduleHeader from "../domains/schedule/components/BranchScheduleHeader";
import { useScrolledAboveViewport } from "../shared/hooks/useScrolledAboveViewport";
import type { IBranch } from "../domains/management/inventory/types";
import type { WorkingHoursSchedule } from "../shared/api/management";
import { mediaUrl } from "../shared/config/media";

interface HeroSectionProps {
    isKiosk: boolean;
    branches: IBranch[];
    workingHours: WorkingHoursSchedule | null | undefined;
    // When the customer has an active order the top cluster (branch schedule header +
    // language/account controls) is hidden so the Live-Activity card stands alone.
    hideTopBar?: boolean;
    /**
     * Kiosk only: staff gesture to reopen the branch + terminal pickers. Wired to an invisible
     * hotspot over the top of the hero video (see below).
     */
    onAdminGesture?: (event: MouseEvent<HTMLDivElement>) => void;
    /** Re-entry chip (task-spec.md §6.4): reopens the branch picker mid-session. Never rendered
     * on kiosk — kiosk branch pairing goes through the staff triple-tap gesture instead. */
    onBranchClick?: () => void;
}

export default function HeroSection({ isKiosk, branches, workingHours, hideTopBar = false, onAdminGesture, onBranchClick }: HeroSectionProps): JSX.Element {
    const { t } = useTranslation("home");
    const heroRef = useRef<HTMLDivElement>(null);
    // Hide the branch schedule header once the hero video has scrolled fully above the viewport,
    // so the menu gets the whole screen.
    const heroScrolledAway = useScrolledAboveViewport(heroRef);

    return (
        <Box ref={heroRef} sx={{ position: "relative", width: "100%", height: { xs: "70vh", sm: "70vh", md: "70vh" }, overflow: "hidden", backgroundColor: "#fbfaf6", mb: 0 }}>
            {/* preload="metadata", not "auto": the hero video is several MB and mounts at the same
                moment as the menu photos, so buffering it eagerly starves the images the customer is
                actually looking at. No poster either — public/images/ does not exist, so the old
                poster path 404'd on every visit; the parent Box's cream background stands in until
                the video's first frame. */}
            <Box
                component="video"
                src={mediaUrl(isKiosk ? "/videos/header_vid_2.mp4" : "/videos/header-vid.mp4")}
                autoPlay muted loop playsInline preload="metadata"
                aria-hidden="true"
                disablePictureInPicture
                sx={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", objectFit: "cover", zIndex: 0, pointerEvents: "none" }}
            />
            <Box sx={{ position: "absolute", bottom: 0, width: "100%", height: "40%", background: "#fbfaf6", maskImage: "linear-gradient(to top, rgba(0,0,0,1), rgba(0,0,0,0))", WebkitMaskImage: "linear-gradient(to top, rgba(0,0,0,1), rgba(0,0,0,0))", pointerEvents: "none", zIndex: 1 }} />
            {/* Invisible staff hotspot: three taps here reopen the kiosk setup pickers. Sits at
                zIndex 1 — above the video (0, pointerEvents:none) but below the branch-schedule
                header and the language/account cluster (both zIndex 2), so it can only ever catch
                taps on bare video and never swallows a real control. */}
            {isKiosk && onAdminGesture && (
                <Box
                    data-testid="kiosk-repair-hotspot"
                    onClick={onAdminGesture}
                    sx={{ position: "absolute", top: 0, left: 0, width: "100%", height: "20%", zIndex: 1 }}
                />
            )}
            {/* One label, not two. BranchScheduleHeader already prints the branch name, so the
                separate chip that used to sit beneath it showed the same branch twice. The name
                itself is now the picker trigger; on kiosk no handler is passed and it stays a
                plain label. */}
            {!hideTopBar && !heroScrolledAway && (
                <BranchScheduleHeader
                    branches={branches}
                    workingHours={workingHours}
                    onBranchClick={!isKiosk ? onBranchClick : undefined}
                />
            )}
            {!hideTopBar && (
                <Box sx={{ position: "absolute", top: 16, right: 16, zIndex: 2, display: "flex", gap: 1 }}>
                    {/*<Fab size="medium" onClick={() => window.open("https://url-eu.mykeeta.com/4creMhXz", "_blank")} sx={{ p: 0, minHeight: "unset", minWidth: "unset", width: 40, height: 40, borderRadius: "50%", boxShadow: "none" }}>*/}
                    {/*    <Box component="img" src="/keeta-logo.png" alt="Jahez" sx={{ width: "100%", height: "100%", objectFit: "contain", borderRadius: "50%", display: "block", padding: "3px" }} />*/}
                    {/*</Fab>*/}
                    <LanguageToggle />
                    {/* Kiosk is a shared guest tablet in the restaurant — no personal account entry
                        point (and the post-order account proposal is likewise skipped in useCheckout). */}
                    {!isKiosk && <CustomerIconButton />}
                </Box>
            )}
            <Box sx={{ position: "absolute", bottom: 18, left: 0, width: "100%", zIndex: 2, display: "flex", justifyContent: "center", pointerEvents: "none" }}>
                <TextTitle>{t("hero.tagline")}</TextTitle>
            </Box>
        </Box>
    );
}
