import * as React from "react";
import { Box, ButtonBase, Typography } from "@mui/material";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import { useTranslation } from "react-i18next";
import { AdminSwitch } from "../../../_shared/components/AdminSwitch";
import { ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import type { ResolvedGroupTO } from "../../modifierGroupTypes";
import type { GroupOverrideDraft } from "../../utils/itemOverrideDraft";
import { ChangedMark } from "./ChangedMark";
import { SWITCH_TARGET_SX } from "./itemRowStyles";

interface ItemGroupRowProps {
    group: ResolvedGroupTO;
    /** What the draft holds for this group; null when it inherits everything. */
    override: GroupOverrideDraft | null;
    disabled: boolean;
    /** The drag handle while the list is being reordered; it takes the place of the switch and the chevron. */
    handle: React.ReactNode | null;
    onOpen: () => void;
    onVisible: (visible: boolean) => void;
}

/** One group in an item's list: its name, whether the item changes it, and the switch. Tapping opens its changes. */
export function ItemGroupRow({ group, override, disabled, handle, onOpen, onVisible }: ItemGroupRowProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const hidden = override?.hidden ?? false;
    const id = group.groupId;
    const name = (
        <Box sx={{ minWidth: 0, display: "flex", alignItems: "center", flexWrap: "wrap", columnGap: 1, rowGap: 0.25 }}>
            <Typography component="span" sx={{ fontWeight: 700, color: hidden ? ADMIN_TEXT_MUTED : ADMIN_TEXT, overflowWrap: "anywhere" }}>
                {group.name}
            </Typography>
            {override !== null && <ChangedMark testId={`item-group-changed-${id}`} />}
        </Box>
    );

    if (handle !== null) {
        return (
            <Box data-testid={`item-group-${id}`} sx={{ display: "flex", alignItems: "center", gap: 1, minHeight: 56, pl: 1.75, pr: 1, py: 0.5 }}>
                <Box sx={{ flexGrow: 1, minWidth: 0 }}>{name}</Box>
                {handle}
            </Box>
        );
    }
    return (
        <Box data-testid={`item-group-${id}`} sx={{ display: "flex", alignItems: "stretch", minHeight: 56 }}>
            <ButtonBase
                onClick={onOpen}
                focusRipple
                data-testid={`item-group-open-${id}`}
                sx={{ flexGrow: 1, minWidth: 0, justifyContent: "flex-start", textAlign: "start", pl: 1.75, pr: 1, py: 1 }}
            >
                {name}
            </ButtonBase>
            <Box component="label" sx={SWITCH_TARGET_SX}>
                <AdminSwitch
                    checked={!hidden}
                    disabled={disabled}
                    onChange={onVisible}
                    ariaLabel={t("modifierGroups.itemSheet.optionVisible", { name: group.name })}
                    testId={`item-group-visible-${id}`}
                />
            </Box>
            {/* The name is the labelled button; the chevron only widens where a finger may land. */}
            <ButtonBase onClick={onOpen} tabIndex={-1} aria-hidden sx={{ width: 40, flexShrink: 0, color: ADMIN_TEXT_MUTED }}>
                <ChevronRightRoundedIcon fontSize="small" sx={theme => (theme.direction === "rtl" ? { transform: "scaleX(-1)" } : {})} />
            </ButtonBase>
        </Box>
    );
}
