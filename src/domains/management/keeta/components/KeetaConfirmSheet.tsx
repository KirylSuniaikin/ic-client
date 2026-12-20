import * as React from "react";
import { useTranslation } from "react-i18next";
import { ConfirmSheet } from "../../_shared/components/ConfirmSheet";
import type { ConfirmSheetProps } from "../../_shared/components/ConfirmSheet";

type KeetaConfirmSheetProps = Omit<ConfirmSheetProps, "cancelLabel">;

/** The shared confirm sheet, with its Cancel button worded in the screen's language. */
export function KeetaConfirmSheet(props: KeetaConfirmSheetProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    return <ConfirmSheet {...props} cancelLabel={t("common.cancel")} />;
}
