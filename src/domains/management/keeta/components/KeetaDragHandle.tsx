import * as React from "react";
import { useTranslation } from "react-i18next";
import { DragHandle } from "../../_shared/components/DragHandle";
import type { SortableHandleProps } from "../../_shared/hooks/useSortableList";

export interface KeetaDragHandleProps extends SortableHandleProps {
    /** The row's name, for the screen-reader label. */
    label: string;
    testId: string;
}

/** The shared drag handle, named in the screen's language after the row it moves. */
export function KeetaDragHandle({ label, ...handle }: KeetaDragHandleProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    return <DragHandle {...handle} ariaLabel={t("catalog.dragHandle", { name: label })} />;
}
