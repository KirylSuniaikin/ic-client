import * as React from "react";
import { createContext, useContext } from "react";
import { useIngredients } from "../hooks/useIngredients";
import type { UseIngredientsResult } from "../hooks/useIngredients";

/** Thrown by `useIngredientStore` when no `IngredientStoreProvider` is above the caller. */
export class IngredientStoreMissingError extends Error {
    constructor() {
        super("useIngredientStore needs an IngredientStoreProvider above it");
        this.name = "IngredientStoreMissingError";
    }
}

// No default value: a consumer rendered without the provider would otherwise get a store that never loads.
const IngredientStoreContext = createContext<UseIngredientsResult | null>(null);

/**
 * Holds the ingredient list above everything that shows or edits ingredients, so the Ingredients section, the
 * recipe grid and the cost panel read and write one list. It requests nothing until a consumer asks.
 */
export function IngredientStoreProvider({ children }: { children: React.ReactNode }): React.JSX.Element {
    const store = useIngredients();
    return <IngredientStoreContext.Provider value={store}>{children}</IngredientStoreContext.Provider>;
}

export function useIngredientStore(): UseIngredientsResult {
    const store = useContext(IngredientStoreContext);
    if (store === null) throw new IngredientStoreMissingError();
    return store;
}
