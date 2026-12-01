import * as React from "react";
import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { Portal } from "@mui/material";
import { useTranslation } from "react-i18next";
import ErrorSnackbar from "../../../../shared/components/ErrorSnackbar";

export type MenuNoticeKind = "created" | "saved" | "archived" | "restored" | "deleted";

export type MenuNoticeSeverity = "success" | "warning" | "error";

/** What a form reports once the server has taken a write: what happened, to what, and what the server remarked on. */
export interface MenuWriteNotice {
    kind: MenuNoticeKind;
    name: string;
    warnings: string[];
}

/** A finished sentence the caller worded itself (the Keeta status switches), shown as is with its own severity. */
export interface MenuMessageNotice {
    kind: "message";
    text: string;
    severity: MenuNoticeSeverity;
}

export type MenuNotice = MenuWriteNotice | MenuMessageNotice;

type Notify = (notice: MenuNotice) => void;

const WARNING_DURATION_MS = 10000;

// A no-op default, unlike the ingredient store: the forms also render standalone (their tests, no screen above), and a
// notice that has nowhere to show is harmless there. Only the Menu screen shows them.
// Exported for tests, which pass a jest.fn as the value; production code goes through MenuNoticeProvider and useMenuNotice.
export const MenuNoticeContext = createContext<Notify>(() => undefined);

function describeNotice(
    notice: MenuNotice | null,
    t: (key: string, values?: Record<string, string>) => string
): { message: string; severity: MenuNoticeSeverity } {
    if (notice === null) return { message: "", severity: "success" };
    if (notice.kind === "message") return { message: notice.text, severity: notice.severity };
    const message = [t(`notices.${notice.kind}`, { name: notice.name }), ...notice.warnings].join(" ");
    return { message, severity: notice.warnings.length > 0 ? "warning" : "success" };
}

/** Renders the one snackbar of the Menu screen; a newer notice replaces the older one. */
export function MenuNoticeProvider({ children }: { children: React.ReactNode }): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const [state, setState] = useState<{ notice: MenuNotice | null; open: boolean }>({ notice: null, open: false });

    const notify = useCallback<Notify>((notice: MenuNotice): void => {
        setState({ notice, open: true });
    }, []);
    const handleClose = useCallback((): void => {
        setState(prev => ({ ...prev, open: false }));
    }, []);

    const { notice, open } = state;
    const { message, severity } = describeNotice(notice, t);
    const longLived = severity !== "success";

    const value = useMemo(() => notify, [notify]);
    return (
        <MenuNoticeContext.Provider value={value}>
            {children}
            {/* Portaled to the body: inside the screen's Dialog the snackbar would sit in that Dialog's stacking
                context and be painted over by the item editor's own Dialog. */}
            <Portal>
                <ErrorSnackbar
                    open={open}
                    message={message}
                    severity={severity}
                    duration={longLived ? WARNING_DURATION_MS : undefined}
                    handleClose={handleClose}
                />
            </Portal>
        </MenuNoticeContext.Provider>
    );
}

export function useMenuNotice(): Notify {
    return useContext(MenuNoticeContext);
}
