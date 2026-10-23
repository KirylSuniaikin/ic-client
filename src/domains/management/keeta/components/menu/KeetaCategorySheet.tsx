import * as React from "react";
import { useState } from "react";
import { Alert, Box, Button, CircularProgress, TextField } from "@mui/material";
import { useTranslation } from "react-i18next";
import ResponsiveSheet from "../../../_shared/components/ResponsiveSheet";
import { ROUNDED_FIELD_SX } from "../../../_shared/components/roundedSelect";
import type { CategoryRequest, KeetaAvailableTimeTO, KeetaCategoryTO } from "../../types";
import { describeError } from "../../utils/keetaFormat";
import { blankToNull } from "../../utils/productDraft";
import { KEETA_PILL_BUTTON_SX, KEETA_PRIMARY_BUTTON_SX } from "../keetaStyles";
import { KeetaTimeWindowField } from "./KeetaTimeWindowField";

interface KeetaCategorySheetProps {
    open: boolean;
    /** The category being edited; null when a new one is being added. */
    category: KeetaCategoryTO | null;
    /** Rejects with the server's refusal, which the sheet shows and stays open on. */
    onSave: (request: CategoryRequest) => Promise<unknown>;
    onClose: () => void;
}

/** Adds a category, or renames one and sets when it is sold. */
export function KeetaCategorySheet({ open, category, onSave, onClose }: KeetaCategorySheetProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    return (
        <ResponsiveSheet
            open={open}
            onClose={onClose}
            title={category === null ? t("catalog.categories.addTitle") : t("catalog.categories.editTitle")}
            maxWidth={520}
            testId="keeta-category-sheet"
        >
            {/* The sheet mounts its body only while open, so every opening starts from the category given. */}
            <CategoryForm category={category} onSave={onSave} onClose={onClose} />
        </ResponsiveSheet>
    );
}

type CategoryFormProps = Omit<KeetaCategorySheetProps, "open">;

function CategoryForm({ category, onSave, onClose }: CategoryFormProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const [name, setName] = useState<string>(category?.name ?? "");
    const [nameAr, setNameAr] = useState<string>(category?.nameAr ?? "");
    const [availableTime, setAvailableTime] = useState<KeetaAvailableTimeTO | null>(category?.availableTime ?? null);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // A category made from the web menu falls back to its source name when the override is cleared;
    // one made here has nothing to fall back to.
    const inheritedName = category?.sourceCategory ?? null;
    const canSubmit = (name.trim() !== "" || inheritedName !== null) && !submitting;

    const submit = async (): Promise<void> => {
        if (!canSubmit) return;
        setSubmitting(true);
        setError(null);
        try {
            await onSave({ name: blankToNull(name), nameAr: blankToNull(nameAr), availableTime });
            onClose();
        } catch (failure) {
            setError(describeError(failure, t("common.requestFailed")));
            setSubmitting(false);
        }
    };

    return (
        <Box>
            {error && (
                <Alert severity="error" sx={{ mb: 2 }} data-testid="keeta-category-error">
                    {error}
                </Alert>
            )}
            <TextField
                label={t("catalog.categories.name")}
                fullWidth
                value={name}
                onChange={event => setName(event.target.value)}
                placeholder={inheritedName ?? undefined}
                helperText={inheritedName !== null ? t("catalog.categories.nameInherited", { source: inheritedName }) : undefined}
                InputLabelProps={{ shrink: true }}
                sx={{ mb: 2, ...ROUNDED_FIELD_SX }}
                inputProps={{ "data-testid": "keeta-category-name" }}
            />
            <TextField
                label={t("catalog.categories.nameAr")}
                fullWidth
                value={nameAr}
                onChange={event => setNameAr(event.target.value)}
                InputLabelProps={{ shrink: true }}
                sx={{ mb: 2, ...ROUNDED_FIELD_SX }}
                inputProps={{ dir: "rtl", "data-testid": "keeta-category-name-ar" }}
            />
            <Box sx={{ mb: 2.5 }}>
                <KeetaTimeWindowField value={availableTime} onChange={setAvailableTime} disabled={submitting} />
            </Box>
            <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1 }}>
                <Button onClick={onClose} disabled={submitting} sx={KEETA_PILL_BUTTON_SX}>
                    {t("common.cancel")}
                </Button>
                <Button
                    variant="contained"
                    disableElevation
                    onClick={() => void submit()}
                    disabled={!canSubmit}
                    startIcon={submitting ? <CircularProgress size={16} color="inherit" /> : undefined}
                    sx={KEETA_PRIMARY_BUTTON_SX}
                    data-testid="keeta-category-save"
                >
                    {t("common.save")}
                </Button>
            </Box>
        </Box>
    );
}
