import { jest } from "@jest/globals";
import type { ShiftEventResponse } from "../../types/EventTypes";
import type { ShiftEventPayload, AdminBaseInfo, AvailabilityChange, BaseAppInfoResponse, Order, CreateOrderRequest, GetHistoryParams, GetHistoryResponse, OrderHistoryDetails } from "../../../domains/order/types";
import type { DoughInventoryAmounts } from "../../../domains/management/dough/types";
import type { OrderStatusData } from "../../../domains/order-status/types";
import type { StatsCompareRange, StatsResponse } from "../../../domains/management/statistics/types";
import type { IBranch } from "../../../domains/management/inventory/types";
import type { BenefitPaySession, BpgCheckoutResult, BpgPaymentResult, BpgRetryResult } from '../../../domains/payment/types';

// Manual mock for shared/api/public.ts.
// Exports only the functions used by hook tests.

export const getBaseAdminInfo = jest.fn<Promise<AdminBaseInfo | undefined>, [string]>();

export const sendShiftEvent = jest.fn<Promise<ShiftEventResponse | undefined>, [ShiftEventPayload]>();

export const getOrderStatus = jest.fn<
    Promise<OrderStatusData | { error: true; message: string }>,
    [string]
>();

export const fetchBaseAppInfo = jest.fn<Promise<BaseAppInfoResponse>, [string | null, string]>();

export const fetchPublicBranches = jest.fn<Promise<IBranch[]>, []>();

export const fetchBpgPaymentResult = jest.fn<Promise<BpgPaymentResult>, [string]>();

export const retryBpgPayment = jest.fn<Promise<BpgRetryResult>, [string]>();

export const bpgCheckout = jest.fn<Promise<BpgCheckoutResult>, [unknown]>();

export const benefitPayCheckout = jest.fn<Promise<BenefitPaySession>, [unknown]>();
export const fetchBenefitPaySession = jest.fn();

export const confirmBenefitPayPayment = jest.fn<Promise<string>, [string]>();

export const createOrder = jest.fn<Promise<Order>, [CreateOrderRequest]>();

export const editOrder = jest.fn<Promise<Order>, [unknown, string]>();

export const getAllActiveOrders = jest.fn<Promise<Order[]>, [string]>();

export const getHistory = jest.fn<Promise<GetHistoryResponse>, [GetHistoryParams]>();

export const fetchStatistics = jest.fn<Promise<StatsResponse>, [string, string, string, string, StatsCompareRange?]>();

export const updateAvailability = jest.fn<Promise<string>, [AvailabilityChange[], string, DoughInventoryAmounts?]>();

export const getOrderHistoryDetails = jest.fn<Promise<OrderHistoryDetails>, [string]>();
