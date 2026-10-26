import * as React from "react";
import { useState } from "react";
import { Alert, Box, Button, Chip, IconButton, Typography } from "@mui/material";
import AccountTreeRoundedIcon from "@mui/icons-material/AccountTreeRounded";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import LinkRoundedIcon from "@mui/icons-material/LinkRounded";
import { useTranslation } from "react-i18next";
import type { UseKeetaCatalogResult } from "../../hooks/useKeetaCatalog";
import type { UseKeetaGroupsResult } from "../../hooks/useKeetaGroups";
import { useSortableList } from "../../../_shared/hooks/useSortableList";
import type { KeetaGroupSummaryTO, KeetaOptionTO } from "../../types";
import { describeError } from "../../utils/keetaFormat";
import { KeetaDragHandle } from "../KeetaDragHandle";
import { KEETA_HAIRLINE, KEETA_PILL_BUTTON_SX, KEETA_TEXT, KEETA_TEXT_MUTED } from "../keetaStyles";
import { KeetaConfirmSheet } from "../KeetaConfirmSheet";
import { KeetaOptionSheet } from "./KeetaOptionSheet";

/** The sheet's state. The option outlives `open`, so the sheet keeps its title and content while it fades out. */
interface SheetState {
    open: boolean;
    /** The option to edit; null for a new one. */
    option: KeetaOptionTO | null;
}

interface KeetaOptionListProps {
    group: KeetaGroupSummaryTO;
    /** The group's live options, in the order Keeta shows them. */
    options: KeetaOptionTO[];
    catalog: UseKeetaCatalogResult;
    actions: UseKeetaGroupsResult;
    /** Rejects with the server's refusal, which the list shows. `ids` is every option, in the wanted order. */
    onReorder: (ids: number[]) => Promise<void>;
    /** Rejects with the server's refusal, which the confirm sheet shows. */
    onDelete: (id: number) => Promise<void>;
    /** An option was written, so the group on screen is out of date. */
    onChanged: () => void;
}

// Outside the component so the sortable list gets the same function on every render.
const getOptionId = (option: KeetaOptionTO): number => option.id;

/** The options of one group, with a drag handle, the editor and the delete of each. */
export function KeetaOptionList({ group, options, catalog, actions, onReorder, onDelete, onChanged }: KeetaOptionListProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const [sheet, setSheet] = useState<SheetState>({ open: false, option: null });
    // `doomed` outlives `confirmingDelete` for the same reason: the question keeps its name while it fades out.
    const [doomed, setDoomed] = useState<KeetaOptionTO | null>(null);
    const [confirmingDelete, setConfirmingDelete] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const sortable = useSortableList({
        items: options,
        getId: getOptionId,
        onReorder: ids => {
            setError(null);
            return onReorder(ids);
        },
        onError: failure => setError(describeError(failure, t("common.requestFailed"))),
    });

    const askDelete = (option: KeetaOptionTO): void => {
        setDoomed(option);
        setDeleteError(null);
        setConfirmingDelete(true);
    };

    const confirmDelete = async (): Promise<void> => {
        if (doomed === null || !confirmingDelete) return;
        setDeleting(true);
        setDeleteError(null);
        try {
            await onDelete(doomed.id);
            setConfirmingDelete(false);
        } catch (failure) {
            setDeleteError(describeError(failure, t("common.requestFailed")));
        } finally {
            setDeleting(false);
        }
    };

    return (
        <Box data-testid="keeta-option-list">
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1 }}>
                <Typography component="h3" sx={{ fontWeight: 700, fontSize: "0.95rem", color: KEETA_TEXT, flexGrow: 1 }}>
                    {t("catalog.options.title")}
                </Typography>
                <Button
                    size="small"
                    startIcon={<AddRoundedIcon />}
                    onClick={() => setSheet({ open: true, option: null })}
                    sx={KEETA_PILL_BUTTON_SX}
                    data-testid="keeta-option-add"
                >
                    {t("catalog.options.add")}
                </Button>
            </Box>
            {error && (
                <Alert severity="error" sx={{ mb: 1.5 }} data-testid="keeta-options-error">
                    {error}
                </Alert>
            )}
            {options.length === 0 && (
                <Typography variant="body2" sx={{ color: KEETA_TEXT_MUTED }} data-testid="keeta-options-empty">
                    {t("catalog.options.empty")}
                </Typography>
            )}

            <Box sx={{ display: "grid", gap: 1 }}>
                {sortable.items.map(option => {
                    const name = option.displayName ?? option.code;
                    return (
                        <Box
                            key={option.id}
                            ref={sortable.rowRef(option.id)}
                            data-testid={`keeta-option-row-${option.id}`}
                            sx={{ display: "flex", alignItems: "center", gap: 0.5, border: `1px solid ${KEETA_HAIRLINE}`, borderRadius: 3, pl: 1.5, pr: 0.5, py: 0.5 }}
                        >
                            <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                                <Typography sx={{ fontWeight: 700, color: KEETA_TEXT, wordBreak: "break-word" }}>{name}</Typography>
                                {option.displayNameAr && (
                                    <Typography variant="body2" dir="rtl" sx={{ color: KEETA_TEXT_MUTED, textAlign: "left" }}>
                                        {option.displayNameAr}
                                    </Typography>
                                )}
                                <Box sx={{ display: "flex", gap: 0.75, mt: 0.5, flexWrap: "wrap" }}>
                                    {option.keetaPrice === null ? (
                                        <Chip size="small" color="warning" label={t("catalog.options.noPrice")} data-testid={`keeta-option-no-price-${option.id}`} />
                                    ) : (
                                        <Chip size="small" label={t("catalog.options.price", { price: option.keetaPrice.toFixed(2) })} data-testid={`keeta-option-price-${option.id}`} />
                                    )}
                                    <Chip size="small" variant="outlined" label={t(`catalog.options.sourceKinds.${option.sourceKind ?? "FREE"}`)} />
                                    {option.relatedProductId !== null && (
                                        <Chip
                                            size="small"
                                            color="info"
                                            icon={<LinkRoundedIcon />}
                                            label={t("catalog.options.boundTo", {
                                                name: option.relatedProductName ?? `#${option.relatedProductId}`,
                                                kind: option.relatedKind ?? "",
                                            })}
                                            data-testid={`keeta-option-related-${option.id}`}
                                        />
                                    )}
                                    {option.nestedGroups.length > 0 && (
                                        <Chip
                                            size="small"
                                            color="info"
                                            icon={<AccountTreeRoundedIcon />}
                                            label={t("catalog.options.opens", { total: option.nestedGroups.length })}
                                            data-testid={`keeta-option-nested-${option.id}`}
                                        />
                                    )}
                                </Box>
                            </Box>
                            <KeetaDragHandle
                                {...sortable.handleProps(option.id)}
                                label={name}
                                testId={`keeta-option-${option.id}-handle`}
                            />
                            <IconButton
                                size="small"
                                aria-label={t("catalog.options.edit", { name })}
                                onClick={() => setSheet({ open: true, option })}
                                data-testid={`keeta-option-edit-${option.id}`}
                            >
                                <EditRoundedIcon fontSize="small" />
                            </IconButton>
                            <IconButton
                                size="small"
                                aria-label={t("catalog.options.delete", { name })}
                                onClick={() => askDelete(option)}
                                data-testid={`keeta-option-delete-${option.id}`}
                            >
                                <DeleteOutlineRoundedIcon fontSize="small" />
                            </IconButton>
                        </Box>
                    );
                })}
            </Box>

            <KeetaOptionSheet
                open={sheet.open}
                group={group}
                option={sheet.option}
                offered={options}
                catalog={catalog}
                actions={actions}
                onChanged={onChanged}
                onClose={() => setSheet(prev => ({ ...prev, open: false }))}
            />
            <KeetaConfirmSheet
                open={confirmingDelete}
                title={t("catalog.options.deleteTitle")}
                message={t("catalog.options.deleteMessage", { name: doomed?.displayName ?? "" })}
                confirmLabel={t("common.delete")}
                busy={deleting}
                error={deleteError}
                onConfirm={() => void confirmDelete()}
                onCancel={() => setConfirmingDelete(false)}
                testId="keeta-option-delete-sheet"
            />
        </Box>
    );
}
