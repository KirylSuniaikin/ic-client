import { jest } from "@jest/globals";
import type {
    PrepSaveRequest,
    PrepSummaryTO,
    PrepTO,
    RecipeItemSaveRequest,
    RecipeItemSummaryTO,
    RecipeItemTO,
} from "../../../domains/management/menu-editor/types";

// Manual mock for shared/api/recipes.ts.
export const fetchRecipeItems = jest.fn<Promise<RecipeItemSummaryTO[]>, []>();
export const fetchRecipeItem = jest.fn<Promise<RecipeItemTO>, [number]>();
export const saveRecipeItem = jest.fn<Promise<RecipeItemTO>, [number, RecipeItemSaveRequest]>();
export const fetchPreps = jest.fn<Promise<PrepSummaryTO[]>, []>();
export const fetchPrep = jest.fn<Promise<PrepTO>, [number]>();
export const createPrep = jest.fn<Promise<PrepTO>, [PrepSaveRequest]>();
export const updatePrep = jest.fn<Promise<PrepTO>, [number, PrepSaveRequest]>();
