import * as React from "react";
import { createContext, useContext, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Box, ButtonBase, Typography } from "@mui/material";
import type { SxProps, Theme } from "@mui/material";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import InfoHint from "../../statistics/components/business/InfoHint";
import { readSectionExpanded, writeSectionExpanded } from "../utils/sectionMemory";
import { ADMIN_CARD_SX, ADMIN_PAGE_BG, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "./adminStyles";

export interface FoldableCardProps {
    title: string;
    subtitle?: string;
    /** The card's explanation, behind an ⓘ right after the title instead of a paragraph under it. */
    info?: string;
    actions?: React.ReactNode;
    testId?: string;
    /** Full storage key, used verbatim. Present: the title row folds the card and the choice is remembered. Absent: a plain card. Stable for the card's life. */
    memoryKey?: string;
    /** Folds the card without remembering the choice (nothing is read from or written to storage). Ignored when memoryKey is set. */
    foldable?: boolean;
    /** Foldable only: open when the browser holds no usable choice (with `foldable` alone: the starting state). Default true. */
    defaultExpanded?: boolean;
    /** Foldable only: children mount at the first open and stay mounted while folded. Default false. */
    lazy?: boolean;
    /** Shown as "(N)" after the title, folding or not. 0 shows as "(0)"; undefined shows nothing. */
    count?: number;
    children: React.ReactNode;
}

// Block-level flex rather than ButtonBase's inline-flex, so the button adds no line box and the title row keeps
// its height. The padding widens the hit area and the equal negative margins give the room back.
export const FOLD_TOGGLE_SX = {
    display: "flex",
    // ButtonBase centres its content unless told otherwise.
    justifyContent: "flex-start",
    textAlign: "left",
    font: "inherit",
    color: "inherit",
    borderRadius: 2,
    px: 0.5,
    py: 0.5,
    mx: -0.5,
    my: -0.5,
    "&:hover": { bgcolor: ADMIN_PAGE_BG },
} satisfies SxProps<Theme>;

const FOLDED_CARD_SX = { ...ADMIN_CARD_SX, cursor: "pointer", "&:hover": { bgcolor: ADMIN_PAGE_BG } } satisfies SxProps<Theme>;

const HEADER_SLOT_SX = {
    display: "flex",
    gap: 1,
    ml: "auto",
    "&:empty": { display: "none" },
    // Beside the title, not under it, on a 360 px phone too.
    "& .MuiButton-root": { px: { xs: 1.25, sm: 2.5 }, fontSize: { xs: "0.75rem", sm: "0.875rem" }, whiteSpace: "nowrap" },
    "& .MuiButton-startIcon": { ml: { xs: 0, sm: -0.5 }, mr: { xs: 0.25, sm: 1 } },
} satisfies SxProps<Theme>;

// undefined: not inside a folding card. null: the card's title row is not on the page yet.
const HeaderSlotContext = createContext<HTMLElement | null | undefined>(undefined);

/** Puts a button of the card's content at the end of the card's title row; outside a folding card it stays where it is, at the end of its line. */
export function CardHeaderAction({ children }: { children: React.ReactNode }): React.JSX.Element | null {
    const slot = useContext(HeaderSlotContext);
    if (slot === undefined) return <Box sx={{ display: "flex", justifyContent: "flex-end", mb: 1.5 }}>{children}</Box>;
    return slot === null ? null : createPortal(children, slot) as React.JSX.Element;
}

// A press on one of these is its own, not the card's.
const CONTROLS_SELECTOR = "button, a[href], input, textarea, select, label";

function suffixed(testId: string | undefined, suffix: string): string | undefined {
    return testId === undefined ? undefined : `${testId}-${suffix}`;
}

/**
 * One white card of the admin screens: a title row (with optional actions) over its content. With a
 * `memoryKey` the title row folds the card and remembers it; with `foldable` alone it folds and forgets; with neither
 * the card renders as a plain card.
 */
export function FoldableCard({
    title,
    subtitle,
    info,
    actions,
    testId,
    memoryKey,
    foldable: foldableWithoutMemory,
    defaultExpanded,
    lazy,
    count,
    children,
}: FoldableCardProps): React.JSX.Element {
    const bodyId = useId();
    const foldable = memoryKey !== undefined || foldableWithoutMemory === true;
    // Read once at mount: this key is only ever written by this card's own toggle.
    const [expanded, setExpanded] = useState<boolean>(
        () => {
            if (memoryKey !== undefined) return readSectionExpanded(memoryKey, defaultExpanded ?? true);
            return foldableWithoutMemory === true ? defaultExpanded ?? true : true;
        }
    );
    // A lazy card keeps its children once it has shown them, so folding it again never discards what they hold.
    const [openedBefore, setOpenedBefore] = useState<boolean>(expanded);
    const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(null);
    const headerRef = useRef<HTMLElement | null>(null);
    const showChildren = memoryKey === undefined || !lazy || openedBefore;

    const toggle = (): void => {
        if (!foldable) return;
        const next = !expanded;
        setExpanded(next);
        if (next) setOpenedBefore(true);
        if (memoryKey !== undefined) writeSectionExpanded(memoryKey, next);
    };

    // The whole folded card opens it, and the whole title row folds it again. The toggle button stays what the keyboard uses.
    const handleCardClick = (event: React.MouseEvent<HTMLElement>): void => {
        const { target, currentTarget } = event;
        // A tooltip or menu of the card is portalled: inside it for React, outside it on the page.
        if (!(target instanceof Element) || !currentTarget.contains(target) || target.closest(CONTROLS_SELECTOR) !== null) return;
        if (expanded && headerRef.current?.contains(target) !== true) return;
        toggle();
    };

    // A space, not a gap: the heading and the toggle's accessible name read "Categories (6)".
    const titleAndCount = (
        <>
            {title}
            {count !== undefined && (
                <>
                    {" "}
                    <Box component="span" data-testid={suffixed(testId, "count")} sx={{ color: ADMIN_TEXT_MUTED }}>
                        {`(${count})`}
                    </Box>
                </>
            )}
        </>
    );

    const content = (
        <>
            {subtitle && (
                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED, mb: 1.5 }}>
                    {subtitle}
                </Typography>
            )}
            {showChildren && <HeaderSlotContext.Provider value={foldable ? headerSlot : undefined}>{children}</HeaderSlotContext.Provider>}
        </>
    );

    return (
        <Box
            component="section"
            data-testid={testId}
            onClick={foldable ? handleCardClick : undefined}
            sx={foldable && !expanded ? FOLDED_CARD_SX : ADMIN_CARD_SX}
        >
            <Box
                ref={headerRef}
                sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 1,
                    flexWrap: "wrap",
                    mb: expanded ? (subtitle ? 0.5 : 1.5) : 0,
                    ...(foldable ? { cursor: "pointer" } : {}),
                }}
            >
                <Typography
                    component="h2"
                    // With an ⓘ the icon's box takes the free width instead, so the icon sits right after the title.
                    sx={{ fontWeight: 700, fontSize: "1rem", color: ADMIN_TEXT, flexGrow: info ? 0 : 1, ...(foldable ? { minWidth: 0 } : {}) }}
                >
                    {foldable ? (
                        <ButtonBase
                            onClick={toggle}
                            focusRipple
                            aria-expanded={expanded}
                            aria-controls={bodyId}
                            data-testid={suffixed(testId, "toggle")}
                            sx={FOLD_TOGGLE_SX}
                        >
                            {/* One span, so the space before the count survives the button's flex layout. */}
                            <span>{titleAndCount}</span>
                            <ExpandMoreRoundedIcon
                                fontSize="small"
                                sx={{ color: ADMIN_TEXT_MUTED, transform: expanded ? "rotate(180deg)" : "none", transition: "transform 150ms" }}
                            />
                        </ButtonBase>
                    ) : (
                        titleAndCount
                    )}
                </Typography>
                {info && (
                    // Beside the heading, not in it: the icon's "About <title>" name would join the heading's text.
                    <Box data-testid={suffixed(testId, "info")} sx={{ display: "flex", flexGrow: 1 }}>
                        <InfoHint text={info} label={title} />
                    </Box>
                )}
                {expanded && actions}
                {foldable && <Box ref={setHeaderSlot} sx={{ ...HEADER_SLOT_SX, ...(expanded ? {} : { display: "none" }) }} />}
            </Box>
            {foldable ? (
                // Stays mounted while folded so the toggle's aria-controls always resolves.
                <Box id={bodyId} hidden={!expanded} data-testid={suffixed(testId, "body")}>
                    {content}
                </Box>
            ) : (
                content
            )}
        </Box>
    );
}
