import { describe, it, expect } from "@jest/globals";
import { lessonVideoProblem } from "./lessonVideoFile";

const LIMITS = { maxVideoBytes: 1000, maxVideoSeconds: 60 };
const META = { durationSeconds: 30, width: 640, height: 360 };
const MP4 = { name: "a.mp4", type: "video/mp4", size: 500 };

describe("lessonVideoProblem", () => {
    it("accepts a readable MP4 inside the limits", () => {
        expect(lessonVideoProblem(MP4, META, LIMITS)).toBeNull();
    });

    it("refuses another format", () => {
        expect(lessonVideoProblem({ name: "a.mov", type: "video/quicktime", size: 5 }, META, LIMITS)).toBe("format");
    });

    it("takes the size limit from the server's limits", () => {
        expect(lessonVideoProblem({ ...MP4, size: 1001 }, META, LIMITS)).toBe("size");
        expect(lessonVideoProblem({ ...MP4, size: 1001 }, META, { ...LIMITS, maxVideoBytes: 2000 })).toBeNull();
        expect(lessonVideoProblem({ ...MP4, size: 0 }, META, LIMITS)).toBe("size");
    });

    it("refuses a video longer than the limit", () => {
        expect(lessonVideoProblem(MP4, { ...META, durationSeconds: 61 }, LIMITS)).toBe("duration");
    });

    it("calls a file without metadata unreadable", () => {
        expect(lessonVideoProblem(MP4, null, LIMITS)).toBe("unreadable");
    });
});
