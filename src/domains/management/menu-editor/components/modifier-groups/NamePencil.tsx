import * as React from "react";
import { IconButton } from "@mui/material";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import { useTranslation } from "react-i18next";
import { ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";

/** The pencil after a sheet's title: shows or hides the name fields at the top of the body. */
export function NamePencil({ open, onToggle, testId }: { open: boolean; onToggle: () => void; testId: string }): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    return (
        <IconButton
            onClick={onToggle}
            aria-label={t("modifierGroups.editName")}
            aria-expanded={open}
            data-testid={testId}
            // Negative margin: a 40 px target must not make the header taller than its title.
            sx={{ width: 40, height: 40, my: -1, flexShrink: 0, color: ADMIN_TEXT_MUTED }}
        >
            <EditRoundedIcon fontSize="small" />
        </IconButton>
    );
}
