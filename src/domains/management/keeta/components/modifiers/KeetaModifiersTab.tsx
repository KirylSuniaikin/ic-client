import * as React from "react";
import { Box, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { FoldableCard } from "../../../_shared/components/FoldableCard";
import { ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import { knownCount } from "../../../_shared/utils/requestText";
import { MenuNoticeProvider } from "../../../menu-editor/context/MenuNoticeContext";
import { KeetaStatusProvider } from "../../context/KeetaStatusContext";
import { useKeetaGroupList } from "../../hooks/useKeetaGroups";
import { useKeetaProductList } from "../../hooks/useKeetaProductList";
import { GroupList } from "./GroupList";
import { ProductList } from "./ProductList";

/**
 * The Modifiers sub-tab of the Keeta tab: Keeta's choice groups and their options, and the groups each product
 * offers. Its writes report through the menu editor's notice snackbar, so the wording of "saved" and "deleted" is
 * the same on both screens.
 */
export function KeetaModifiersTab(): React.JSX.Element {
    return (
        <MenuNoticeProvider>
            <KeetaStatusProvider>
                <ModifiersContent />
            </KeetaStatusProvider>
        </MenuNoticeProvider>
    );
}

function ModifiersContent(): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const groups = useKeetaGroupList();
    const products = useKeetaProductList();

    return (
        <Box data-testid="keeta-modifiers" sx={{ display: "grid", gap: 2 }}>
            <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED }} data-testid="keeta-modifiers-hint">
                {t("modifiers.hint")}
            </Typography>
            <FoldableCard
                title={t("modifiers.groups.title")}
                memoryKey="keetaAdmin.modifiers.groups"
                defaultExpanded
                lazy
                testId="keeta-modifiers-groups"
                count={knownCount(groups.groups.length, groups.status !== "ready", groups.status === "error")}
            >
                <GroupList list={groups} products={products} />
            </FoldableCard>
            <FoldableCard
                title={t("modifiers.products.title")}
                memoryKey="keetaAdmin.modifiers.products"
                defaultExpanded={false}
                lazy
                testId="keeta-modifiers-products"
                count={knownCount(products.products.length, products.status !== "ready", products.status === "error")}
            >
                <ProductList products={products} groups={groups} />
            </FoldableCard>
        </Box>
    );
}
