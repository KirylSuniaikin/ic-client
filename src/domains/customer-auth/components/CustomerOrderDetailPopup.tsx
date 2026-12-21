// Detail-order bottom Drawer opened by tapping an order card in CustomerProfilePopup.
// Follows the same brand-red Drawer/loading/error conventions as CustomerProfilePopup.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Box, Chip, CircularProgress, Divider, IconButton, Stack, Typography } from "@mui/material";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import { fetchOrderDetail } from "../../../shared/api/customerAuth";
import { useCustomerAuth } from "../context/CustomerAuthProvider";
import { useCustomerAuthUi } from "../context/CustomerAuthUiProvider";
import { useOrderLiveStatus } from "../hooks/useOrderLiveStatus";
import { menuPhotoFor, ownMenuPhotoByName } from "../../../shared/utils/imageMap";
import { getStatusLabel } from "../utils/orderStatusLabel";
import { buildDisplay, OPTION_VALUES } from "../../menu/utils/buildDisplay";
import type { BuildDisplayMenuData } from "../../menu/utils/buildDisplay";
import { useOptionLabel } from "../../../shared/hooks/useOptionLabel";
import { OUT_FOR_DELIVERY_STATUS, isDeliveryOrder } from "../../../shared/utils/orderStages";
import { useCourierTracking } from "../../order-status/hooks/useCourierTracking";
import { CourierTrackingMap } from "../../order-status/components/CourierTrackingMap";
import { DeliveryPartsProgress } from "../../order-status/components/DeliveryPartsProgress";
import { CustomerAuthApiError } from "../types";
import type { CustomerOrderDetail, CustomerOrderDetailComboItem, CustomerOrderDetailItem } from "../types";
import { statusStyle } from "./CustomerProfilePopup";
import { CustomerSheet } from "../../../shared/components/CustomerSheet";
import type { CustomerSheetDesktop } from "../../../shared/components/CustomerSheet";
import { ACCOUNT_SHEET_BACKGROUND } from "./accountSheetStyles";
import { DESKTOP_DIALOG_MAX_HEIGHT } from "../../../shared/utils/desktopDialog";

// PC: a centred dialog. Over the profile's dialog it is a narrower card of the same height, one step
// deeper, and an outside click or Esc steps back to the profile. A fixed height keeps the title bar
// put while the body scrolls, as it does in the phone sheet.
const ORDER_DETAIL_DESKTOP = {
    placement: "center",
    width: 440,
    height: DESKTOP_DIALOG_MAX_HEIGHT,
    paperSx: { background: ACCOUNT_SHEET_BACKGROUND },
} satisfies CustomerSheetDesktop;

const brandRed = "#E44B4C";
const brandRedTint = "#FCE9E9";
const brandGreen = "#1E7B41";

type Props = {
    open: boolean;
    onClose: () => void;
    orderId: number | null;
};

function formatDateLabel(dateTime: string): string {
    const datePart = dateTime.split(" ")[0];
    return datePart ?? dateTime;
}

// Structural data present (customizations, or a dough/crust flag) -> build the ingredient
// string from it via buildDisplay. Empty/absent -> legacy fallback: old orders may predate
// structured customizations, so show the stored (English) description as-is instead.
function resolveDisplayText(
    source: { description: string } & Parameters<typeof buildDisplay>[0],
    menu: BuildDisplayMenuData,
    isArabic: boolean,
): string {
    const hasStructure = (source.customizations?.length ?? 0) > 0 || !!source.isThinDough || !!source.isGarlicCrust;
    if (!hasStructure) return source.description || "";
    return buildDisplay(source, menu, isArabic);
}

// Adapted from OrderCard.renderComboDescription: bold name+size per combo item, followed by
// red "+ extra" lines built from that combo item's structured customizations/dough flags (with
// a legacy raw-description fallback for pre-migration orders), and the combo child's own
// free-text note rendered as a separate, un-translated line underneath.
function renderComboItems(
    comboItems: CustomerOrderDetailComboItem[],
    menu: BuildDisplayMenuData,
    isArabic: boolean,
): React.JSX.Element[] {
    return comboItems.map((comboItem, index) => {
        const extras = resolveDisplayText(comboItem, menu, isArabic)
            .replace(/[()]/g, "")
            .split("+")
            .map((segment) => segment.trim())
            .filter(Boolean);

        return (
            <Box key={comboItem.name + "-" + index} sx={{ mt: 0.5 }}>
                <Typography sx={{ fontWeight: 700, fontSize: 13 }}>
                    {comboItem.name}
                    {comboItem.size ? " (" + comboItem.size + ")" : ""}
                </Typography>
                {extras.length > 0 && (
                    <Typography sx={{ color: brandRed, fontSize: 12.5 }}>
                        {extras.map((extra, extraIndex) => (
                            <span key={extraIndex}>+ {extra} </span>
                        ))}
                    </Typography>
                )}
                {comboItem.note && (
                    <Typography sx={{ color: "#8a8a8a", fontSize: 12.5, fontStyle: "italic" }}>
                        {comboItem.note}
                    </Typography>
                )}
            </Box>
        );
    });
}

// Same ingredient text for a top-level (non-combo) item, e.g. a customized pizza ordered on its
// own — its own free-text note renders as a separate line, same convention as combo children.
function renderItemExtras(
    item: CustomerOrderDetailItem,
    menu: BuildDisplayMenuData,
    isArabic: boolean,
): React.JSX.Element | null {
    const extras = resolveDisplayText(item, menu, isArabic)
        .replace(/[()]/g, "")
        .split("+")
        .map((segment) => segment.trim())
        .filter(Boolean);

    if (extras.length === 0 && !item.note) return null;

    return (
        <Box sx={{ mt: 0.5 }}>
            {extras.length > 0 && (
                <Typography sx={{ color: brandRed, fontSize: 12.5 }}>
                    {extras.map((extra, extraIndex) => (
                        <span key={extraIndex}>+ {extra} </span>
                    ))}
                </Typography>
            )}
            {item.note && (
                <Typography sx={{ color: "#8a8a8a", fontSize: 12.5, fontStyle: "italic" }}>
                    {item.note}
                </Typography>
            )}
        </Box>
    );
}

function formatTime12Hour(dateTime: string): string {
    const timePart = dateTime.split(" ")[1] ?? dateTime;
    const [hoursRaw, minutesRaw] = timePart.split(":");
    const hours = Number(hoursRaw);
    if (!minutesRaw || Number.isNaN(hours)) return timePart;
    const period = hours >= 12 ? "PM" : "AM";
    const hour12 = hours % 12 === 0 ? 12 : hours % 12;
    return hour12 + ":" + minutesRaw + " " + period;
}

export function CustomerOrderDetailPopup({ open, onClose, orderId }: Props): React.JSX.Element {
    const { t, i18n } = useTranslation(["customerAuth", "common"]);
    const { token } = useCustomerAuth();
    const { menuLocalizationData } = useCustomerAuthUi();
    const optionLabel = useOptionLabel();
    const isArabic = i18n.language.startsWith("ar");
    const [detail, setDetail] = useState<CustomerOrderDetail | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Sourced from CustomerAuthUiProvider (see MenuLocalizationCatalog) — HomePage's own
    // useMenuData(), published there since this popup mounts at the app root without menu data
    // of its own. useOptionLabel is a hook, so it's resolved here and threaded into the pure util.
    const doughLabels: Record<string, string> = Object.fromEntries(
        OPTION_VALUES.map((value) => [value, optionLabel(value)])
    );
    const displayMenu: BuildDisplayMenuData = {
        toppings: menuLocalizationData.toppings,
        extras: menuLocalizationData.extraIngredients,
        menuItems: menuLocalizationData.menuData,
        doughLabels,
    };

    // fetchOrderDetail routes through customerAuthFetch (task-spec.md §6), which already
    // retries once after a silent refresh — so a 401 reaching this catch means that retry
    // (or the refresh itself) failed. Never call the context logout() here: that additionally
    // POSTs /auth/logout and permanently ends the customer's session on every device
    // (including their phone's) over what may be a single failed request. customerAuthFetch
    // already clears the in-memory access token itself when a refresh genuinely fails, so
    // only a failed refresh — never this handler — ends the session; this just surfaces
    // that to the UI.
    const handleSessionExpired = useCallback((): void => {
        setError(t("errors.sessionExpired"));
    }, [t]);

    const loadDetail = useCallback(async (id: number): Promise<void> => {
        if (!token) return;
        setIsLoading(true);
        try {
            const result = await fetchOrderDetail(token, id);
            setDetail(result);
        } catch (err) {
            if (err instanceof CustomerAuthApiError && err.status === 401) {
                handleSessionExpired();
            } else {
                setError(t("errors.orderDetailLoadFailed"));
            }
        } finally {
            setIsLoading(false);
        }
    }, [token, handleSessionExpired, t]);

    const loadDetailRef = useRef(loadDetail);
    loadDetailRef.current = loadDetail;

    useEffect(() => {
        if (!open || orderId === null) return;
        setDetail(null);
        setError(null);
        void loadDetailRef.current(orderId);
    }, [open, orderId]);

    // Live tracking (task-spec.md §4.14/§6.6-7): subscribes to this order's branch topic
    // while the popup is open with a loaded detail, and on any forward status transition
    // refetches the full detail via REST so the status chip + statusHistory timeline reflect
    // the live state — no client-side timestamp synthesis for the new timeline entry.
    const { resyncTick } = useOrderLiveStatus(detail?.branchId ?? null, orderId);

    useEffect(() => {
        if (resyncTick > 0 && orderId !== null) {
            void loadDetailRef.current(orderId);
        }
    }, [resyncTick, orderId]);

    // The home screen's active-order pill opens THIS popup, so during a ride it is where the
    // customer looks for the courier — the status page is not on that path. `detail` outlives a
    // close (it is only cleared on the next open), so the id is withheld while closed: that is
    // what stops the hook polling for a sheet nobody can see. It is also withheld until the
    // detail is the one requested: the open effect clears `detail` only AFTER the first render of
    // a reopen, so on that render it still holds the previous order, and passing its id would
    // poll that order and could paint its rider under the new one. The live resync above
    // refetches `detail`, which is how the status reaches "Out for delivery" without a reopen.
    const isDelivery = isDeliveryOrder(detail?.orderType);
    const trackedOrderId = open && orderId !== null && detail?.id === orderId ? orderId : null;
    const { couriers, parts, destination } = useCourierTracking(trackedOrderId, isDelivery, detail?.status ?? null);
    const isRiding = isDelivery && detail?.status === OUT_FOR_DELIVERY_STATUS;

    const chip = detail ? statusStyle(detail.status) : null;
    const hasNotes = Boolean(detail?.notes && detail.notes.trim().length > 0);

    return (
        <CustomerSheet
            open={open}
            onClose={onClose}
            desktop={ORDER_DETAIL_DESKTOP}
            PaperProps={{
                sx: {
                    height: "100dvh",
                    "@supports not (height: 100dvh)": { height: "100vh" },
                    width: "100%",
                    maxWidth: { sm: 480 },
                    mx: { sm: "auto" },
                    borderTopLeftRadius: { xs: 20, sm: 28 },
                    borderTopRightRadius: { xs: 20, sm: 28 },
                    overflow: "hidden",
                    background: ACCOUNT_SHEET_BACKGROUND,
                },
            }}
        >
            <Box sx={{ display: "flex", flexDirection: "column", height: "100%" }}>
                <Box sx={{ position: "relative", display: "flex", alignItems: "center", justifyContent: "center", minHeight: 56, px: 1 }}>
                    <Typography sx={{ fontWeight: 800, fontSize: 18, letterSpacing: "-0.01em" }}>
                        {t("orderDetail.title")}
                    </Typography>
                    <IconButton aria-label={t("profile.close")} onClick={onClose} sx={{ position: "absolute", right: 4, color: "#333" }}>
                        <CloseRoundedIcon sx={{ fontSize: 22 }} />
                    </IconButton>
                </Box>

                <Box sx={{ flex: 1, overflowY: "auto", px: { xs: 3, sm: 4 }, pt: 1, pb: 4 }}>
                    {error && (
                        <Box
                            sx={{
                                display: "flex",
                                alignItems: "center",
                                gap: 0.75,
                                bgcolor: brandRedTint,
                                borderRadius: 2.5,
                                px: 1.5,
                                py: 1,
                                mb: 2,
                            }}
                        >
                            <ErrorOutlineRoundedIcon sx={{ fontSize: 18, color: brandRed }} />
                            <Typography sx={{ color: brandRed, fontSize: 13.5, fontWeight: 500 }}>
                                {error}
                            </Typography>
                        </Box>
                    )}

                    {isLoading && !detail ? (
                        <Box sx={{ display: "flex", justifyContent: "center", py: 3 }}>
                            <CircularProgress size={28} sx={{ color: brandRed }} />
                        </Box>
                    ) : (
                        detail && (
                            <>

                                <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 0.5 }}>
                                    <Typography sx={{ color: brandRed, fontWeight: 800, fontSize: 16 }}>
                                        {t("orderDetail.orderIdLabel", { number: detail.orderNumber })}
                                    </Typography>
                                    {chip && (
                                        <Chip
                                            label={getStatusLabel(detail.status, t)}
                                            size="small"
                                            sx={{
                                                bgcolor: chip.bg,
                                                color: chip.color,
                                                fontWeight: 700,
                                                fontSize: 12,
                                                height: 24,
                                                borderRadius: 999,
                                            }}
                                        />
                                    )}
                                </Stack>
                                <Typography sx={{ color: "#8a8a8a", fontSize: 13, mb: 2.5 }}>
                                    {formatDateLabel(detail.createdAt)} - {formatTime12Hour(detail.createdAt)}
                                </Typography>

                                {isRiding && (
                                    // Both children render nothing until the first fix arrives
                                    // (and the parts list only for a split order); `:empty` stops
                                    // that from leaving a blank gap above the items. It is a glance
                                    // map, read while scrolling the sheet, so it keeps the riders and
                                    // home in frame itself (`keepInFrame`).
                                    <Box data-testid="order-detail-courier-tracking" sx={{ mb: 2.5, "&:empty": { display: "none" } }}>
                                        <CourierTrackingMap
                                            couriers={couriers}
                                            destination={destination}
                                            split={parts.length > 1}
                                            gestureHandling="cooperative"
                                            keepInFrame
                                        />
                                        <DeliveryPartsProgress parts={parts} />
                                    </Box>
                                )}

                                <Stack spacing={0} sx={{ mb: 2.5 }}>
                                    {detail.items.map((item, index) => (
                                        <Stack
                                            key={item.name + "-" + index}
                                            direction="row"
                                            alignItems="center"
                                            spacing={1.5}
                                            sx={{ py: 1.25, borderBottom: index < detail.items.length - 1 ? "1px solid #f2f2f2" : "none" }}
                                        >
                                            <Box
                                                component="img"
                                                src={menuPhotoFor(item.name, ownMenuPhotoByName(menuLocalizationData.menuData, item.name))}
                                                alt={item.name}
                                                sx={{ width: 48, height: 48, borderRadius: 2, objectFit: "cover", bgcolor: "#f2f2f2", flexShrink: 0 }}
                                            />
                                            <Box sx={{ flex: 1, minWidth: 0 }}>
                                                <Typography noWrap sx={{ fontWeight: 700, fontSize: 14 }}>
                                                    {item.name}
                                                </Typography>
                                                <Typography sx={{ color: brandRed, fontWeight: 700, fontSize: 14 }}>
                                                    {item.unitAmount.toFixed(2)} {t("currency", { ns: "common" })}
                                                </Typography>
                                                {item.comboItems.length > 0
                                                    ? renderComboItems(item.comboItems, displayMenu, isArabic)
                                                    : renderItemExtras(item, displayMenu, isArabic)}
                                            </Box>
                                            <Typography sx={{ color: "#8a8a8a", fontSize: 12.5, whiteSpace: "nowrap" }}>
                                                {t("orderDetail.qty", { count: item.quantity })}
                                            </Typography>
                                        </Stack>
                                    ))}
                                </Stack>

                                <Box sx={{ bgcolor: "#F4F4F4", borderRadius: 3, p: 2, mb: hasNotes ? 2 : 2.5 }}>
                                    <Stack direction="row" justifyContent="space-between" sx={{ mb: 1 }}>
                                        <Typography sx={{ color: "#6b6b6b", fontSize: 13.5 }}>
                                            {t("orderDetail.amount")}
                                        </Typography>
                                        <Typography sx={{ fontWeight: 700, fontSize: 13.5 }}>
                                            {detail.amount.toFixed(2)} {t("currency", { ns: "common" })}
                                        </Typography>
                                    </Stack>
                                    <Stack direction="row" justifyContent="space-between" sx={{ mb: 1.5 }}>
                                        <Typography sx={{ color: "#6b6b6b", fontSize: 13.5 }}>
                                            {t("orderDetail.discount")}
                                        </Typography>
                                        <Typography sx={{ fontWeight: 700, fontSize: 13.5 }}>
                                            -{detail.discount.toFixed(2)} {t("currency", { ns: "common" })}
                                        </Typography>
                                    </Stack>
                                    <Divider sx={{ borderColor: "#e5e5e5", mb: 1.5 }} />
                                    <Stack direction="row" justifyContent="space-between" alignItems="center">
                                        <Typography sx={{ color: "#6b6b6b", fontSize: 13.5 }}>
                                            {t("orderDetail.paymentMethod")}: {detail.paymentType}
                                        </Typography>
                                        <Chip
                                            label={detail.isPaid ? t("orderDetail.paid") : t("orderDetail.unpaid")}
                                            size="small"
                                            sx={{ bgcolor: detail.isPaid ? "#E7F6EC" : "#FCE9E9", color: detail.isPaid ? brandGreen : "#E44B4C", fontWeight: 700, fontSize: 12, height: 24, borderRadius: 999 }}
                                        />
                                    </Stack>
                                </Box>

                                {hasNotes && (
                                    <Box sx={{ bgcolor: "#F4F4F4", borderRadius: 3, p: 2, mb: 2.5 }}>
                                        <Typography sx={{ fontWeight: 700, fontSize: 13, color: "#8a8a8a", textTransform: "uppercase", letterSpacing: "0.06em", mb: 0.75 }}>
                                            {t("orderDetail.notes")}
                                        </Typography>
                                        <Typography sx={{ fontSize: 14 }}>{detail.notes}</Typography>
                                    </Box>
                                )}

                                <Typography sx={{ mb: 1.5, fontWeight: 700, fontSize: 13, color: "#8a8a8a", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                                    {t("orderDetail.timeline")}
                                </Typography>
                                <Stack spacing={0}>
                                    {detail.statusHistory.map((entry, index) => (
                                        <Stack key={entry.status + "-" + index} direction="row" alignItems="flex-start" spacing={1.5}>
                                            <Stack alignItems="center" sx={{ width: 22 }}>
                                                <CheckCircleRoundedIcon sx={{ fontSize: 22, color: brandGreen }} />
                                                {index < detail.statusHistory.length - 1 && (
                                                    <Box sx={{ width: 2, flex: 1, minHeight: 22, bgcolor: brandGreen, my: 0.25 }} />
                                                )}
                                            </Stack>
                                            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ flex: 1, pb: 2.25 }}>
                                                <Typography sx={{ fontWeight: 600, fontSize: 14 }}>
                                                    {getStatusLabel(entry.status, t)}
                                                </Typography>
                                                <Typography sx={{ color: "#8a8a8a", fontSize: 13 }}>
                                                    {formatTime12Hour(entry.changedAt)}
                                                </Typography>
                                            </Stack>
                                        </Stack>
                                    ))}
                                </Stack>
                            </>
                        )
                    )}
                </Box>
            </Box>
        </CustomerSheet>
    );
}

export default CustomerOrderDetailPopup;
