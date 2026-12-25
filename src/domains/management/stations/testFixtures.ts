import type { StationOrder, StationUnit } from "./types";

// Shared builders for the station tests. Raw wire shape = what the backend sends.

export function makeUnit(overrides: Partial<StationUnit> = {}): StationUnit {
    return {
        unitId: 1,
        orderItemId: 10,
        comboItemId: null,
        unitNo: 1,
        lineQuantity: 1,
        name: "Margherita",
        parentName: null,
        size: "M",
        hasDough: true,
        doughLabel: "M",
        isThinDough: false,
        isGarlicCrust: false,
        description: null,
        note: null,
        noteTranslated: null,
        customizations: [],
        stage: "DOUGH",
        removedFromStage: null,
        isRemake: false,
        remakeCount: 0,
        lastChangedAt: "2026-12-15T10:00:00",
        ...overrides,
    };
}

export function makeOrder(overrides: Partial<StationOrder> = {}): StationOrder {
    return {
        orderId: 100,
        orderNo: 7,
        orderType: "Pick Up",
        status: "Kitchen Phase",
        createdAt: "2026-12-15T10:00:00",
        notes: null,
        revision: 1,
        units: [makeUnit()],
        ...overrides,
    };
}
