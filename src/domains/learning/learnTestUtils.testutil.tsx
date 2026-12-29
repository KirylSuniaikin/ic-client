import React from "react";
import { ThemeProvider, createTheme } from "@mui/material/styles";
import { MemoryRouter, useLocation, useNavigationType } from "react-router-dom";
import type { NavigationType } from "react-router-dom";
import baseTheme from "../../shared/utils/theme";

export type LocationSnapshot = { pathname: string; search: string; navigationType: NavigationType };

export type LocationLog = { entries: LocationSnapshot[] };

export function newLocationLog(): LocationLog {
    return { entries: [] };
}

function LocationProbe({ log }: { log: LocationLog }): null {
    const { pathname, search } = useLocation();
    const navigationType = useNavigationType();
    const last = log.entries[log.entries.length - 1];
    if (!last || last.pathname !== pathname || last.search !== search || last.navigationType !== navigationType) {
        log.entries.push({ pathname, search, navigationType });
    }
    return null;
}

/** MemoryRouter + a probe that records every address the screen visits. */
export function makeRouterWrapper(initialEntries: string[], log: LocationLog): React.FC<{ children: React.ReactNode }> {
    return function Wrapper({ children }: { children: React.ReactNode }): JSX.Element {
        return (
            <MemoryRouter initialEntries={initialEntries}>
                {children}
                <LocationProbe log={log} />
            </MemoryRouter>
        );
    };
}

/** The app theme in a given direction; the staff screens run left to right, the swipe and arrow rules also cover RTL. */
export function UnderTheme({ dir = "ltr", children }: { dir?: "ltr" | "rtl"; children: React.ReactNode }): JSX.Element {
    return (
        <ThemeProvider theme={createTheme(baseTheme, { direction: dir })}>
            <div dir={dir}>{children}</div>
        </ThemeProvider>
    );
}
