import type {
    StaffAddonAvailabilityResultTO,
    StaffAddonAvailabilityTO,
    StaffDrizzleTO,
    StaffExtraTO,
    StaffKeetaOptionGroupTO,
    StaffKeetaOptionTO,
    StaffOptionAvailabilityResultTO,
    StaffOptionGroupTO,
} from "./modifierAvailabilityTypes";

/** Builders for the staff modifier tests; `.testutil.ts` keeps CRA's testMatch from collecting it. */

export function makeStaffExtra(overrides: Partial<StaffExtraTO> = {}): StaffExtraTO {
    return { groupId: 1, name: "Extra cheese", available: true, ...overrides };
}

export function makeStaffDrizzle(overrides: Partial<StaffDrizzleTO> = {}): StaffDrizzleTO {
    return { id: 1, name: "Ranch", available: true, ...overrides };
}

export function makeStaffAddons(overrides: Partial<StaffAddonAvailabilityTO> = {}): StaffAddonAvailabilityTO {
    return {
        extras: [makeStaffExtra({ groupId: 1, name: "Extra cheese" }), makeStaffExtra({ groupId: 2, name: "Mushrooms" })],
        drizzles: [makeStaffDrizzle({ id: 11, name: "Ranch" }), makeStaffDrizzle({ id: 12, name: "Garlic" })],
        ...overrides,
    };
}

export function makeStaffAddonResult(overrides: Partial<StaffAddonAvailabilityResultTO> = {}): StaffAddonAvailabilityResultTO {
    return { ...makeStaffAddons(), requiredGroups: [], ...overrides };
}

export function makeStaffOptionGroups(): StaffOptionGroupTO[] {
    return [
        {
            groupId: 3,
            groupName: "Extras",
            options: [
                { optionId: 31, name: "Extra cheese", available: true },
                { optionId: 32, name: "Mushrooms", available: false },
            ],
        },
        { groupId: 4, groupName: "Drizzles", options: [{ optionId: 41, name: "Ranch", available: true }] },
    ];
}

export function makeStaffOptionResult(overrides: Partial<StaffOptionAvailabilityResultTO> = {}): StaffOptionAvailabilityResultTO {
    return { groups: makeStaffOptionGroups(), warnings: [], requiredGroups: [], ...overrides };
}

export function makeStaffKeetaOption(overrides: Partial<StaffKeetaOptionTO> = {}): StaffKeetaOptionTO {
    return { optionId: 101, code: "opt-101", name: "Cutlery", enabled: true, ...overrides };
}

export function makeStaffKeetaGroups(): StaffKeetaOptionGroupTO[] {
    return [
        {
            groupId: 5,
            groupName: "Extras for Keeta",
            options: [
                makeStaffKeetaOption({ optionId: 101, name: "Cutlery" }),
                makeStaffKeetaOption({ optionId: 102, name: "Napkins" }),
            ],
        },
        {
            groupId: 6,
            groupName: "Sauces for Keeta",
            options: [makeStaffKeetaOption({ optionId: 201, name: "Hot sauce" })],
        },
    ];
}
