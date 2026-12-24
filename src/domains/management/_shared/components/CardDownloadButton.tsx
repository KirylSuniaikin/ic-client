import React, {useState} from "react";
import {CircularProgress, IconButton} from "@mui/material";
import DownloadRoundedIcon from "@mui/icons-material/DownloadRounded";
import { canSaveFiles } from "../../../../shared/platform/saveFile";
import {downloadBlob} from "../../discipline/utils/downloadBlob";
import ErrorSnackbar from "../../../../shared/components/ErrorSnackbar";

export type CardDownload = {blob: Blob; filename: string};

type Props = {
    /** Names the card in the accessible label: "Download <cardName>". */
    cardName: string;
    onDownload: () => Promise<CardDownload>;
};

/**
 * Icon button that fetches a file and saves it. It sits inside clickable headers, so its click
 * must never reach them. Renders nothing in the native shell, which cannot save a blob download.
 */
export default function CardDownloadButton({cardName, onDownload}: Props): React.JSX.Element | null {
    const [busy, setBusy] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);

    if (!canSaveFiles()) return null;

    const handleClick = async (event: React.MouseEvent): Promise<void> => {
        event.stopPropagation();
        if (busy) return;
        setBusy(true);
        setError(null);
        try {
            const {blob, filename} = await onDownload();
            await downloadBlob(blob, filename);
        } catch (e: unknown) {
            setError(e instanceof Error ? e.message : "Something went wrong");
        } finally {
            setBusy(false);
        }
    };

    return (
        <>
            <IconButton
                size="small"
                aria-label={`Download ${cardName}`}
                disabled={busy}
                onClick={(e) => void handleClick(e)}
            >
                {busy ? <CircularProgress size={18} role="progressbar" aria-label="Downloading"/> : <DownloadRoundedIcon fontSize="small"/>}
            </IconButton>
            <ErrorSnackbar
                open={error !== null}
                severity="error"
                message={error ?? ""}
                handleClose={() => setError(null)}
                duration={6000}
            />
        </>
    );
}
