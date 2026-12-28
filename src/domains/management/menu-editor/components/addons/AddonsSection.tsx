// Assumed: a size without a Keeta price shows its own price chip plus a "No Keeta price" chip, and a count not yet known reads "—", never "(0)".
import * as React from "react";
import { useEffect, useState } from "react";
import { Alert, Box, Button, ButtonBase, Chip, CircularProgress, Typography } from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import ImageRoundedIcon from "@mui/icons-material/ImageRounded";
import { useTranslation } from "react-i18next";
import { AdminSwitch } from "../../../_shared/components/AdminSwitch";
import { DragHandle, SORTABLE_ROW_SX } from "../../../_shared/components/DragHandle";
import {
    ADMIN_HAIRLINE,
    ADMIN_PAGE_BG,
    ADMIN_PRIMARY_BUTTON_SX,
    ADMIN_TEXT,
    ADMIN_TEXT_MUTED,
} from "../../../_shared/components/adminStyles";
import { useSortableList } from "../../../_shared/hooks/useSortableList";
import type { SortableRowProps } from "../../../_shared/hooks/useSortableList";
import { describeError, knownCount } from "../../../_shared/utils/requestText";
import { formatBd } from "../../../statistics/components/business/businessFormat";
import type { UseAddonsResult } from "../../hooks/useAddons";
import type { ExtraGroupTO, ToppingTO } from "../../types";
import { sizeLabelKey } from "../../utils/menuLabels";
import { sortBySize } from "../../utils/menuRules";
import { UNCHANGED_PHOTO, addonPhotoPreview } from "../../utils/photoDraft";
import { ExtraSheet } from "./ExtraSheet";
import { ToppingSheet } from "./ToppingSheet";

type AddonKind = "extras" | "drizzles";

/** A sheet's state. The row outlives `open`, so the sheet keeps its title and content while it fades out. */
interface ExtraSheetState {
    open: boolean;
    /** The extra to edit; null for a new one. */
    extra: ExtraGroupTO | null;
}

interface DrizzleSheetState {
    open: boolean;
    /** The drizzle to edit; null for a new one. */
    topping: ToppingTO | null;
}

// Outside the component so the sortable list gets the same function on every render.
const getExtraId = (extra: ExtraGroupTO): number => extra.groupId;
const getToppingId = (topping: ToppingTO): number => topping.id;

/** The owner's extras and drizzles: two lists behind two chips, each row opening its sheet. Reads the lists when it mounts. */
export function AddonsSection({ addons }: { addons: UseAddonsResult }): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const { ensureLoaded, status, includeArchived } = addons;
    const [kind, setKind] = useState<AddonKind>("extras");
    const [extraSheet, setExtraSheet] = useState<ExtraSheetState>({ open: false, extra: null });
    const [drizzleSheet, setDrizzleSheet] = useState<DrizzleSheetState>({ open: false, topping: null });
    const [actionError, setActionError] = useState<string | null>(null);
    // D4: a reorder is possible only while the list is the live one, so the sortable lists lock (and the
    // handles disappear) while archived rows are shown. Both lists are set up whichever chip is chosen: a hook
    // cannot be skipped, and only the rows on screen register with it.
    const extraOrder = useSortableList({
        items: addons.extras,
        getId: getExtraId,
        onReorder: ids => {
            setActionError(null);
            return addons.reorderExtras(ids);
        },
        onError: failure => setActionError(describeError(failure, t("common.requestFailed"))),
        disabled: includeArchived,
    });
    const drizzleOrder = useSortableList({
        items: addons.toppings,
        getId: getToppingId,
        onReorder: ids => {
            setActionError(null);
            return addons.reorderToppings(ids);
        },
        onError: failure => setActionError(describeError(failure, t("common.requestFailed"))),
        disabled: includeArchived,
    });

    useEffect(() => {
        ensureLoaded();
    }, [ensureLoaded]);

    const showingExtras = kind === "extras";
    const shownRows = showingExtras ? addons.extras.length : addons.toppings.length;
    const chooseKind = (next: AddonKind): void => {
        setKind(next);
        setActionError(null);
    };
    // A list that is still being read, or could not be, must not claim "(0)".
    const countText = (rows: number): string | number => {
        const known = knownCount(rows, status !== "ready", status === "error");
        return known === undefined ? t("common.none") : known;
    };

    return (
        <Box data-testid="menu-addons">
            <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap", mb: 1.5 }}>
                <Box sx={{ display: "flex", gap: 1, flexGrow: 1, flexWrap: "wrap" }}>
                    <Chip
                        label={t("addons.extras", { total: countText(addons.extras.length) })}
                        color={showingExtras ? "primary" : "default"}
                        variant={showingExtras ? "filled" : "outlined"}
                        onClick={() => chooseKind("extras")}
                        aria-pressed={showingExtras}
                        data-testid="menu-addons-extras"
                    />
                    <Chip
                        label={t("addons.drizzles", { total: countText(addons.toppings.length) })}
                        color={showingExtras ? "default" : "primary"}
                        variant={showingExtras ? "outlined" : "filled"}
                        onClick={() => chooseKind("drizzles")}
                        aria-pressed={!showingExtras}
                        data-testid="menu-addons-drizzles"
                    />
                </Box>
                {/* A wider gap than before: the old switch carried its own padding, the admin switch does not. */}
                <Box component="label" sx={{ display: "flex", alignItems: "center", gap: 1, cursor: "pointer" }}>
                    <AdminSwitch
                        size="small"
                        checked={includeArchived}
                        onChange={on => addons.setIncludeArchived(on)}
                        ariaLabel={t("common.showArchived")}
                        testId="menu-addons-show-archived"
                    />
                    <Typography variant="body2" sx={{ color: ADMIN_TEXT }}>{t("common.showArchived")}</Typography>
                </Box>
                <Button
                    variant="contained"
                    disableElevation
                    startIcon={<AddRoundedIcon />}
                    onClick={() => (showingExtras ? setExtraSheet({ open: true, extra: null }) : setDrizzleSheet({ open: true, topping: null }))}
                    sx={ADMIN_PRIMARY_BUTTON_SX}
                    data-testid="menu-addons-add"
                >
                    {showingExtras ? t("addons.addExtra") : t("addons.addDrizzle")}
                </Button>
            </Box>

            {status === "error" && addons.error !== null && (
                <Alert
                    severity="error"
                    sx={{ mb: 1.5 }}
                    data-testid="menu-addons-error"
                    action={
                        <Button color="inherit" size="small" onClick={() => void addons.reload()} data-testid="menu-addons-retry">
                            {t("common.retry")}
                        </Button>
                    }
                >
                    {t("addons.loadFailed", { error: addons.error })}
                </Alert>
            )}
            {actionError !== null && (
                <Alert severity="error" sx={{ mb: 1.5 }} data-testid="menu-addons-action-error">
                    {actionError}
                </Alert>
            )}
            {shownRows === 0 && (status === "idle" || status === "loading") && (
                <CircularProgress size={22} data-testid="menu-addons-loading" />
            )}
            {shownRows === 0 && status === "ready" && (
                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }} data-testid="menu-addons-empty">
                    {t("addons.empty")}
                </Typography>
            )}

            <Box sx={{ display: "grid", gap: 1 }}>
                {showingExtras
                    ? extraOrder.items.map(extra => (
                        <AddonRow
                            key={extra.groupId}
                            kind="extra"
                            id={extra.groupId}
                            name={extra.name}
                            nameAr={extra.nameAr}
                            photo={extra.photo}
                            rowRef={extraOrder.rowRef(extra.groupId)}
                            rowProps={extraOrder.rowProps(extra.groupId)}
                            handle={
                                includeArchived ? null : (
                                    <DragHandle
                                        {...extraOrder.handleProps(extra.groupId)}
                                        ariaLabel={t("common.dragHandle", { name: extra.name })}
                                        testId={`menu-extra-${extra.groupId}-handle`}
                                    />
                                )
                            }
                            onOpen={() => setExtraSheet({ open: true, extra })}
                        >
                            <ExtraChips extra={extra} />
                        </AddonRow>
                    ))
                    : drizzleOrder.items.map(topping => (
                        <AddonRow
                            key={topping.id}
                            kind="drizzle"
                            id={topping.id}
                            name={topping.name}
                            nameAr={topping.nameAr}
                            photo={topping.photo}
                            rowRef={drizzleOrder.rowRef(topping.id)}
                            rowProps={drizzleOrder.rowProps(topping.id)}
                            handle={
                                includeArchived ? null : (
                                    <DragHandle
                                        {...drizzleOrder.handleProps(topping.id)}
                                        ariaLabel={t("common.dragHandle", { name: topping.name })}
                                        testId={`menu-drizzle-${topping.id}-handle`}
                                    />
                                )
                            }
                            onOpen={() => setDrizzleSheet({ open: true, topping })}
                        >
                            <DrizzleChips topping={topping} />
                        </AddonRow>
                    ))}
            </Box>

            <ExtraSheet
                open={extraSheet.open}
                extra={extraSheet.extra}
                addons={addons}
                onClose={() => setExtraSheet(prev => ({ ...prev, open: false }))}
            />
            <ToppingSheet
                open={drizzleSheet.open}
                topping={drizzleSheet.topping}
                addons={addons}
                onClose={() => setDrizzleSheet(prev => ({ ...prev, open: false }))}
            />
        </Box>
    );
}

interface AddonRowProps {
    /** The test-id family of the row: menu-extra-… or menu-drizzle-…. */
    kind: "extra" | "drizzle";
    id: number;
    name: string;
    nameAr: string | null;
    /** The stored photo, shown raw: the storefront renders an extra's and a drizzle's photo as it is. */
    photo: string | null;
    rowRef: (element: HTMLElement | null) => void;
    /** Makes the whole row carry it, like the handle. */
    rowProps: SortableRowProps;
    /** The drag handle; null while a reorder is not possible. */
    handle: React.ReactNode;
    onOpen: () => void;
    /** The chips under the names. */
    children: React.ReactNode;
}

function AddonRow({ kind, id, name, nameAr, photo, rowRef, rowProps, handle, onOpen, children }: AddonRowProps): React.JSX.Element {
    const thumbnail = addonPhotoPreview(photo, UNCHANGED_PHOTO).url;
    return (
        <Box
            ref={rowRef}
            {...rowProps}
            data-testid={`menu-${kind}-row-${id}`}
            sx={{ display: "flex", alignItems: "center", gap: 0.5, border: `1px solid ${ADMIN_HAIRLINE}`, borderRadius: 3, pr: 0.5, ...(handle === null ? {} : SORTABLE_ROW_SX) }}
        >
            <ButtonBase
                onClick={onOpen}
                data-testid={`menu-${kind}-open-${id}`}
                sx={{ flexGrow: 1, minWidth: 0, display: "flex", gap: 1.5, alignItems: "center", justifyContent: "flex-start", textAlign: "left", p: 1, borderRadius: 3 }}
            >
                {thumbnail !== null ? (
                    <Box
                        component="img"
                        src={thumbnail}
                        alt=""
                        data-testid={`menu-${kind}-thumb-${id}`}
                        sx={{ width: 56, height: 56, objectFit: "cover", borderRadius: 2, flexShrink: 0 }}
                    />
                ) : (
                    <Box
                        data-testid={`menu-${kind}-no-thumb-${id}`}
                        sx={{ width: 56, height: 56, borderRadius: 2, flexShrink: 0, bgcolor: ADMIN_PAGE_BG, display: "grid", placeItems: "center", color: ADMIN_TEXT_MUTED }}
                    >
                        <ImageRoundedIcon />
                    </Box>
                )}
                <Box sx={{ minWidth: 0 }}>
                    <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT, wordBreak: "break-word" }}>{name}</Typography>
                    {nameAr && (
                        <Typography variant="body2" dir="rtl" sx={{ color: ADMIN_TEXT_MUTED, textAlign: "left" }}>
                            {nameAr}
                        </Typography>
                    )}
                    <Box sx={{ display: "flex", gap: 0.75, mt: 0.5, flexWrap: "wrap" }}>{children}</Box>
                </Box>
            </ButtonBase>
            {handle}
        </Box>
    );
}

function ExtraChips({ extra }: { extra: ExtraGroupTO }): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const sizes = sortBySize(extra.sizes);
    const offered = sizes.filter(row => row.available);
    const notOfferedSizes = sizes.filter(row => !row.available).map(row => t(sizeLabelKey(row.size)));
    // Nothing offered reads "Not offered"; some offered names the sizes that are not; all offered says nothing.
    let notOffered: string | null = null;
    if (offered.length === 0) notOffered = t("addons.notOffered");
    else if (notOfferedSizes.length > 0) notOffered = t("addons.notOfferedSizes", { sizes: notOfferedSizes.join(", ") });

    return (
        <>
            {sizes.map(row => {
                const size = t(sizeLabelKey(row.size));
                const price = formatBd(row.price);
                return (
                    <React.Fragment key={row.size}>
                        <Chip
                            size="small"
                            label={row.keetaPrice === null
                                ? t("addons.sizePrice", { size, price })
                                : t("addons.sizePriceKeeta", { size, price, keeta: formatBd(row.keetaPrice) })}
                            data-testid={`menu-extra-size-${extra.groupId}-${row.size}`}
                        />
                        {row.keetaPrice === null && (
                            <Chip
                                size="small"
                                color="warning"
                                label={t("addons.noKeetaPrice")}
                                data-testid={`menu-extra-no-keeta-${extra.groupId}-${row.size}`}
                            />
                        )}
                    </React.Fragment>
                );
            })}
            {notOffered !== null && (
                <Chip size="small" variant="outlined" label={notOffered} data-testid={`menu-extra-not-offered-${extra.groupId}`} />
            )}
            {extra.archived && (
                <Chip size="small" variant="outlined" label={t("common.archived")} data-testid={`menu-extra-archived-${extra.groupId}`} />
            )}
        </>
    );
}

function DrizzleChips({ topping }: { topping: ToppingTO }): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const price = formatBd(topping.price);
    return (
        <>
            <Chip
                size="small"
                label={topping.keetaPrice === null ? price : t("addons.priceKeeta", { price, keeta: formatBd(topping.keetaPrice) })}
                data-testid={`menu-drizzle-price-${topping.id}`}
            />
            {topping.keetaPrice === null && (
                <Chip size="small" color="warning" label={t("addons.noKeetaPrice")} data-testid={`menu-drizzle-no-keeta-${topping.id}`} />
            )}
            {!topping.available && (
                <Chip size="small" variant="outlined" label={t("addons.notOffered")} data-testid={`menu-drizzle-not-offered-${topping.id}`} />
            )}
            {topping.archived && (
                <Chip size="small" variant="outlined" label={t("common.archived")} data-testid={`menu-drizzle-archived-${topping.id}`} />
            )}
        </>
    );
}
