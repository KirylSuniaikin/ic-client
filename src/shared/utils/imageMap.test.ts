import { describe, it, expect } from "@jest/globals";
import {
    OWN_MENU_PHOTO_PATH,
    isOwnMenuPhoto,
    mapItemImage,
    mapOrdersImages,
    menuPhotoFor,
    ownMenuPhotoByName,
} from "./imageMap";
import type { ComboItemTO, Order, OrderItem } from "../../domains/order/types";

const OWN_PHOTO = `https://api.ic-pizza.com${OWN_MENU_PHOTO_PATH}42.webp`;
const OWN_CHILD_PHOTO = `https://api.ic-pizza.com${OWN_MENU_PHOTO_PATH}43.webp`;
const LEGACY_LINK = "https://i.postimg.cc/abc123/legacy.jpg";

// Kept literal on purpose: a changed bundled image should fail here, not follow the map silently.
const MARGHERITA_IMAGE = "/menuImages/Margherita-Pizza.webp";
const PIZZA_COMBO_IMAGE = "/menuImages/Pizza-Combo.webp";
const COLA_IMAGE = "/menuImages/Cola.webp";

const UNMAPPED_NAME = "Chef's Special Pizza";

describe("OWN_MENU_PHOTO_PATH", () => {
    // The other tests build their URLs from this constant, so only a literal here pins the route the backend and the mobile app serve.
    it("is the backend's public menu-photo route", () => {
        expect(OWN_MENU_PHOTO_PATH).toBe("/api/public/menu-photos/");
    });
});

describe("isOwnMenuPhoto", () => {
    it.each([
        ["an https URL", OWN_PHOTO],
        ["a local http URL", `http://localhost:8080${OWN_MENU_PHOTO_PATH}42.webp`],
        ["a URL with a port", `https://icpizza-back.onrender.com:8443${OWN_MENU_PHOTO_PATH}42.webp`],
        ["an upper-case scheme", `HTTPS://api.ic-pizza.com${OWN_MENU_PHOTO_PATH}42.webp`],
        ["an upper-case host", `https://API.IC-PIZZA.COM${OWN_MENU_PHOTO_PATH}42.webp`],
        ["a version query after the file name", `${OWN_PHOTO}?v=2`],
    ])("recognises %s as ours", (_label: string, url: string) => {
        expect(isOwnMenuPhoto(url)).toBe(true);
    });

    it.each([
        ["a postimg URL", LEGACY_LINK],
        ["a relative path to our route", `${OWN_MENU_PHOTO_PATH}1.webp`],
        ["a bundled /menuImages path", MARGHERITA_IMAGE],
        ["null", null],
        ["undefined", undefined],
        ["an empty string", ""],
        ["the marker in the query string of a link with a path", `${LEGACY_LINK}?next=${OWN_MENU_PHOTO_PATH}1.webp`],
        ["the marker in the query string of a bare host", `https://i.postimg.cc?next=${OWN_MENU_PHOTO_PATH}1.webp`],
        ["the marker after # on a link with a path", `${LEGACY_LINK}#${OWN_MENU_PHOTO_PATH}1.webp`],
        ["the marker after # on a bare host", `https://i.postimg.cc#${OWN_MENU_PHOTO_PATH}1.webp`],
        ["the marker after another path segment", `https://api.ic-pizza.com/v2${OWN_MENU_PHOTO_PATH}42.webp`],
        ["the marker with no file name after it", `https://api.ic-pizza.com${OWN_MENU_PHOTO_PATH}`],
        ["the marker with only a query after it", `https://api.ic-pizza.com${OWN_MENU_PHOTO_PATH}?v=2`],
    ])("does not recognise %s as ours", (_label: string, value: string | null | undefined) => {
        expect(isOwnMenuPhoto(value)).toBe(false);
    });
});

describe("menuPhotoFor", () => {
    it("lets our uploaded photo beat the bundled image", () => {
        expect(menuPhotoFor("Margherita", OWN_PHOTO)).toBe(OWN_PHOTO);
    });

    it("lets the bundled image beat a legacy postimg link", () => {
        expect(menuPhotoFor("Margherita", LEGACY_LINK)).toBe(MARGHERITA_IMAGE);
    });

    it("lets the bundled image beat the relative path to our route, which is not ours", () => {
        expect(menuPhotoFor("Margherita", `${OWN_MENU_PHOTO_PATH}1.webp`)).toBe(MARGHERITA_IMAGE);
    });

    it("keeps a link for a name the map does not know", () => {
        expect(menuPhotoFor(UNMAPPED_NAME, LEGACY_LINK)).toBe(LEGACY_LINK);
    });

    it("keeps our uploaded photo for a name the map does not know", () => {
        expect(menuPhotoFor(UNMAPPED_NAME, OWN_PHOTO)).toBe(OWN_PHOTO);
    });

    it("gives undefined for an unmapped name with no photo", () => {
        expect(menuPhotoFor(UNMAPPED_NAME, undefined)).toBeUndefined();
    });

    it("gives the bundled image for a mapped name with no photo", () => {
        expect(menuPhotoFor("Margherita", undefined)).toBe(MARGHERITA_IMAGE);
    });

    it("gives the bundled image for a mapped name whose photo is empty", () => {
        expect(menuPhotoFor("Margherita", "")).toBe(MARGHERITA_IMAGE);
    });

    it("keeps an empty photo for an unmapped name", () => {
        expect(menuPhotoFor(UNMAPPED_NAME, "")).toBe("");
    });

    it.each([
        ["a null name", null],
        ["an undefined name", undefined],
        ["an empty name", ""],
    ])("gives our photo for %s", (_label: string, name: string | null | undefined) => {
        expect(menuPhotoFor(name, OWN_PHOTO)).toBe(OWN_PHOTO);
    });

    it.each([
        ["a null name", null],
        ["an undefined name", undefined],
        ["an empty name", ""],
    ])("gives the stored link for %s", (_label: string, name: string | null | undefined) => {
        expect(menuPhotoFor(name, LEGACY_LINK)).toBe(LEGACY_LINK);
    });
});

describe("ownMenuPhotoByName", () => {
    const SECOND_OWN_PHOTO = `https://api.ic-pizza.com${OWN_MENU_PHOTO_PATH}44.webp`;

    it("gives our photo for the row with the exact name", () => {
        const menu = [
            { name: "Pepperoni", photo: OWN_CHILD_PHOTO },
            { name: "Margherita", photo: OWN_PHOTO },
        ];

        expect(ownMenuPhotoByName(menu, "Margherita")).toBe(OWN_PHOTO);
    });

    it("gives the first own photo when several rows share the name", () => {
        const menu = [
            { name: "Margherita", photo: OWN_PHOTO },
            { name: "Margherita", photo: SECOND_OWN_PHOTO },
        ];

        expect(ownMenuPhotoByName(menu, "Margherita")).toBe(OWN_PHOTO);
    });

    it("skips a same-name legacy row in favour of a later own photo", () => {
        const menu = [
            { name: "Margherita", photo: LEGACY_LINK },
            { name: "Margherita", photo: OWN_PHOTO },
        ];

        expect(ownMenuPhotoByName(menu, "Margherita")).toBe(OWN_PHOTO);
    });

    it("skips a same-name row with no photo in favour of a later own photo", () => {
        const menu = [
            { name: "Margherita", photo: null },
            { name: "Margherita", photo: undefined },
            { name: "Margherita", photo: OWN_PHOTO },
        ];

        expect(ownMenuPhotoByName(menu, "Margherita")).toBe(OWN_PHOTO);
    });

    it("never adopts a legacy link", () => {
        const menu = [
            { name: "Margherita", photo: LEGACY_LINK },
            { name: "Margherita", photo: LEGACY_LINK },
        ];

        expect(ownMenuPhotoByName(menu, "Margherita")).toBeUndefined();
    });

    it("never adopts the relative path to our route, which is not ours", () => {
        const menu = [{ name: "Margherita", photo: `${OWN_MENU_PHOTO_PATH}42.webp` }];

        expect(ownMenuPhotoByName(menu, "Margherita")).toBeUndefined();
    });

    it("gives undefined for a name the menu does not have", () => {
        const menu = [{ name: "Margherita", photo: OWN_PHOTO }];

        expect(ownMenuPhotoByName(menu, UNMAPPED_NAME)).toBeUndefined();
    });

    it("gives undefined for an empty menu", () => {
        expect(ownMenuPhotoByName([], "Margherita")).toBeUndefined();
    });

    it("gives undefined when only the letter case differs", () => {
        const menu = [{ name: "Margherita", photo: OWN_PHOTO }];

        expect(ownMenuPhotoByName(menu, "margherita")).toBeUndefined();
    });

    // An order line keeps the name the item had when it was ordered, so a row whose name merely looks
    // like it (a Detroit Brick of the same pizza, an item renamed since) is another item.
    it.each([
        ["starts with the requested name", "Pepperoni Detroit Brick", "Pepperoni"],
        ["ends with the requested name", "Spicy Pepperoni", "Pepperoni"],
        ["is only the start of the requested name", "Pepperoni", "Pepperoni Detroit Brick"],
        ["differs from the requested name by a trailing space", "Pepperoni ", "Pepperoni"],
    ])("gives undefined for a row whose name %s", (_label: string, rowName: string, name: string) => {
        expect(ownMenuPhotoByName([{ name: rowName, photo: OWN_PHOTO }], name)).toBeUndefined();
    });

    // fetchBaseAppInfo has already swapped a mapped name's photo for the bundled path, and a new item
    // can come with no photo at all: both are the usual state of a published row with no upload of ours.
    it.each([
        ["a null photo", null],
        ["an undefined photo", undefined],
        ["an empty photo", ""],
        ["a bundled image path", MARGHERITA_IMAGE],
    ])("gives undefined for a row with %s", (_label: string, photo: string | null | undefined) => {
        expect(ownMenuPhotoByName([{ name: "Margherita", photo }], "Margherita")).toBeUndefined();
    });

    it("gives undefined for a row that has no photo field at all", () => {
        expect(ownMenuPhotoByName([{ name: "Margherita" }], "Margherita")).toBeUndefined();
    });
});

// ComboItemTO does not declare photo, but the API sends it at runtime.
type ComboChild = ComboItemTO & { photo?: string };
type MappableItem = Parameters<typeof mapItemImage>[0];
type ComboField = "comboItemTO" | "comboItems";

function comboChild(name: string, photo: string | undefined): ComboChild {
    return {
        name, size: "M", category: "Pizzas", isThinDough: false, isGarlicCrust: false,
        description: "", quantity: 1, photo,
    };
}

function orderItem(name: string, photo: string | undefined): OrderItem {
    return { name, category: "Pizzas", size: "M", quantity: 1, amount: 3.5, description: "", photo };
}

function comboWithChildren(field: ComboField, children: ComboChild[]): MappableItem {
    const combo = orderItem("Pizza Combo", LEGACY_LINK);
    return field === "comboItemTO" ? { ...combo, comboItemTO: children } : { ...combo, comboItems: children };
}

describe("mapItemImage", () => {
    describe("the item itself", () => {
        it("keeps our uploaded photo over the bundled image", () => {
            expect(mapItemImage(orderItem("Margherita", OWN_PHOTO)).photo).toBe(OWN_PHOTO);
        });

        it("lets the bundled image beat a legacy link", () => {
            expect(mapItemImage(orderItem("Pizza Combo", LEGACY_LINK)).photo).toBe(PIZZA_COMBO_IMAGE);
        });

        it("keeps a legacy link on an item the map does not know", () => {
            expect(mapItemImage(orderItem(UNMAPPED_NAME, LEGACY_LINK)).photo).toBe(LEGACY_LINK);
        });

        it("keeps the other fields of the item", () => {
            const mapped = mapItemImage(orderItem("Margherita", LEGACY_LINK));

            expect(mapped).toMatchObject({ name: "Margherita", size: "M", quantity: 1, amount: 3.5 });
        });
    });

    describe.each([["comboItemTO"], ["comboItems"]])("the children in %s", (field: ComboField) => {
        it("keeps a child's uploaded photo over the bundled image", () => {
            const mapped = mapItemImage(comboWithChildren(field, [comboChild("Pepperoni", OWN_CHILD_PHOTO)]));

            expect(mapped[field]?.map((child) => child.photo)).toEqual([OWN_CHILD_PHOTO]);
        });

        it("lets the bundled image beat a legacy link on a mapped child", () => {
            const mapped = mapItemImage(comboWithChildren(field, [comboChild("Coca Cola", LEGACY_LINK)]));

            expect(mapped[field]?.map((child) => child.photo)).toEqual([COLA_IMAGE]);
        });

        it("keeps a legacy link on a child the map does not know", () => {
            const mapped = mapItemImage(comboWithChildren(field, [comboChild("Chef's Dip", LEGACY_LINK)]));

            expect(mapped[field]?.map((child) => child.photo)).toEqual([LEGACY_LINK]);
        });

        it("maps each child on its own", () => {
            const mapped = mapItemImage(comboWithChildren(field, [
                comboChild("Pepperoni", OWN_CHILD_PHOTO),
                comboChild("Coca Cola", LEGACY_LINK),
                comboChild("Chef's Dip", LEGACY_LINK),
            ]));

            expect(mapped[field]?.map((child) => child.photo)).toEqual([OWN_CHILD_PHOTO, COLA_IMAGE, LEGACY_LINK]);
        });

        it("keeps a child's photo when the child has no name", () => {
            const mapped = mapItemImage(comboWithChildren(field, [
                comboChild("", OWN_CHILD_PHOTO),
                comboChild("", LEGACY_LINK),
            ]));

            expect(mapped[field]?.map((child) => child.photo)).toEqual([OWN_CHILD_PHOTO, LEGACY_LINK]);
        });

        it("keeps the other fields of a child", () => {
            const mapped = mapItemImage(comboWithChildren(field, [comboChild("Coca Cola", LEGACY_LINK)]));

            expect(mapped[field]?.[0]).toMatchObject({ name: "Coca Cola", size: "M", quantity: 1 });
        });
    });

    describe("an item that is not a combo", () => {
        it("leaves absent combo arrays undefined", () => {
            const mapped = mapItemImage(orderItem("Margherita", OWN_PHOTO));

            expect(mapped.comboItemTO).toBeUndefined();
            expect(mapped.comboItems).toBeUndefined();
        });

        it("passes a null combo field through unchanged", () => {
            // A payload can carry null where the item type allows only an array or nothing; JSON.parse stands in for the wire so no cast is needed.
            const fromWire: MappableItem = JSON.parse(
                '{"name":"Margherita","category":"Pizzas","size":"M","quantity":1,"amount":3.5,"description":"","comboItemTO":null,"comboItems":null}',
            );

            const mapped = mapItemImage(fromWire);

            expect(mapped.comboItemTO).toBeNull();
            expect(mapped.comboItems).toBeNull();
        });
    });
});

function makeOrder(id: string, items: OrderItem[]): Order {
    return {
        id,
        order_no: Number(id),
        tel: "12345678",
        customer_name: "Test",
        delivery_method: "Pick Up",
        payment_type: "Cash",
        address: "",
        notes: "",
        items,
        amount_paid: 0,
        order_type: "Pick Up",
        external_id: null,
        phone_number: "12345678",
        order_created: "2026-10-25T10:00:00.000Z",
        status: "Kitchen Phase",
        isPaid: true,
        branch_id: "branch-1",
    };
}

describe("mapOrdersImages", () => {
    it("maps the items of every order", () => {
        const orders = [
            makeOrder("1", [orderItem("Margherita", OWN_PHOTO)]),
            makeOrder("2", [orderItem("Margherita", LEGACY_LINK), orderItem(UNMAPPED_NAME, LEGACY_LINK)]),
        ];

        const mapped = mapOrdersImages(orders);

        expect(mapped.map((order) => order.items.map((item) => item.photo))).toEqual([
            [OWN_PHOTO],
            [MARGHERITA_IMAGE, LEGACY_LINK],
        ]);
    });
});
