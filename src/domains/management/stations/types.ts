import type { ReactNode } from "react";
import type { Customization } from "../../menu/types";
import type { Order } from "../../order/types";

// Mirrors the backend station DTOs (task-spec §5.3). Deliberately carries no phone, customer
// name, price or paid flag: those come from the board order, joined by id (flag F1).

export type StationStage = "DOUGH" | "MAKELINE" | "PACKING" | "DONE" | "REMOVED";
export type ProductionStage = "DOUGH" | "MAKELINE" | "PACKING";
export type StationKey = "DOUGH" | "MAKELINE" | "PACKING" | "HANDOFF";
export type DoughLabel = "S" | "M" | "M Thin" | "L" | "L Thin" | "Brick";

export type StationUnit = {
    unitId: number;
    orderItemId: number | null;
    comboItemId: number | null;
    unitNo: number;
    lineQuantity: number;
    name: string;
    parentName: string | null;
    size: string | null;
    hasDough: boolean;
    doughLabel: DoughLabel | null;
    isThinDough: boolean;
    isGarlicCrust: boolean;
    description: string | null;
    note: string | null;
    noteTranslated: string | null;
    customizations: Customization[];
    stage: StationStage;
    removedFromStage: StationStage | null;
    isRemake: boolean;
    remakeCount: number;
    lastChangedAt: string;
};

export type StationOrder = {
    orderId: number;
    orderNo: number | null;
    orderType: string | null;
    status: string;
    createdAt: string | null;
    notes: string | null;
    revision: number;
    units: StationUnit[];
};

export type StationSettings = { doughWidgetEnabled: boolean };

export type StationView = {
    branchId: string;
    generatedAt: string;
    settings: StationSettings;
    orders: StationOrder[];
};

export type StationEventType = "ORDER_CHANGED" | "ORDER_REMOVED";

export type StationEvent = {
    ackKey: number;
    type: StationEventType;
    branchId: string;
    orderId: number;
    revision: number;
    order: StationOrder | null;
};

export type StationConflictCode =
    | "STAGE_MISMATCH"
    | "INVALID_TRANSITION"
    | "ORDER_ALREADY_READY"
    | "ORDER_NOT_LIVE";

export type StationConflict = {
    code: StationConflictCode;
    message: string;
    order: StationOrder | null;
};

/** What a production station (Dough / Makeline / Packing) is handed; P8 renders it. */
export type ProductionStationProps = {
    station: ProductionStage;
    tickets: StationOrder[];
    advance: (unit: StationUnit) => Promise<void>;
    undo: (unit: StationUnit) => Promise<void>;
    remake: (unit: StationUnit) => Promise<void>;
    allDone: (order: StationOrder, stage: ProductionStage) => Promise<void>;
    dismiss: (unit: StationUnit) => Promise<void>;
    doughWidget: ReactNode | null;
};

/** What the Handoff station is handed; P9 renders it. */
export type HandoffStationProps = {
    tickets: StationOrder[];
    orders: Order[];
    onPay: (order: Order) => void;
    onPickedUp: (order: Order) => void;
};
