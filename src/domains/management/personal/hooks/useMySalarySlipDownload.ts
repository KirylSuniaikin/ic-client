import { useCallback, useState } from "react";
import { canSaveFiles } from "../../../../shared/platform/saveFile";
import { downloadMySalarySlip } from "../../../../shared/api/management";
import { logger } from "../../../../shared/utils/logger";
import { downloadBlob } from "../../discipline/utils/downloadBlob";

export type UseMySalarySlipDownloadResult = {
    /** yearMonth of the slip being downloaded, null when idle. */
    downloading: string | null;
    error: string | null;
    canDownload: boolean;
    download: (yearMonth: string) => Promise<void>;
};

export function useMySalarySlipDownload(): UseMySalarySlipDownloadResult {
    const [downloading, setDownloading] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    // A blob cannot be saved from the Android WebView shell.
    const canDownload = canSaveFiles();

    const download = useCallback(async (yearMonth: string): Promise<void> => {
        setDownloading(yearMonth);
        setError(null);
        try {
            const { blob, filename } = await downloadMySalarySlip(yearMonth);
            await downloadBlob(blob, filename);
        } catch (err) {
            logger.error("Failed to download own salary slip:", err);
            setError("Could not download the salary slip. Please try again.");
        } finally {
            setDownloading(null);
        }
    }, []);

    return { downloading, error, canDownload, download };
}
