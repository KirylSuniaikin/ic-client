import { jest } from "@jest/globals";
import type { StationOrder, StationView } from "../../../domains/management/stations/types";

// Manual mock for shared/api/stations.ts. The error class stays real so `instanceof` checks in
// the code under test keep working. requireActual is needed: a plain re-export of "../stations"
// resolves back to this very mock and recurses forever.
// requireActual is untyped (unknown) in @jest/globals, hence the guard instead of a cast.
const actual: unknown = jest.requireActual("../stations");
const hasErrorClasses = (
    m: unknown,
): m is {
    StationConflictError: typeof import("../stations").StationConflictError;
    StationForbiddenError: typeof import("../stations").StationForbiddenError;
} => typeof m === "object" && m !== null && "StationConflictError" in m && "StationForbiddenError" in m;
if (!hasErrorClasses(actual)) {
    throw new Error("shared/api/stations does not export the station error classes");
}
export const StationConflictError = actual.StationConflictError;
export const StationForbiddenError = actual.StationForbiddenError;

export const fetchStationView = jest.fn<Promise<StationView>, [string]>();
export const advanceStationUnit = jest.fn<Promise<StationOrder>, [number, string]>();
export const undoStationUnit = jest.fn<Promise<StationOrder>, [number, string]>();
export const remakeStationUnit = jest.fn<Promise<StationOrder>, [number, string]>();
export const allDoneStationOrder = jest.fn<Promise<StationOrder>, [number, string]>();
export const dismissStationUnit = jest.fn<Promise<StationOrder>, [number]>();
