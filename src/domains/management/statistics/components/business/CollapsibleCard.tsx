import React, {useState} from "react";
import {Box, Card, CardContent, Chip, Collapse, IconButton, Typography} from "@mui/material";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import InfoHint from "./InfoHint";

type Props = {
    title: string;
    /** Rendered next to the title while collapsed, so the card is worth scanning shut. */
    summary?: React.ReactNode;
    /** Draws attention when something inside needs doing — an unclassified chip, a missing fee. */
    badge?: React.ReactNode;
    /** The card's explanation, behind an ⓘ rather than as a paragraph above the figures. */
    info?: React.ReactNode;
    /** A header control (e.g. a download button). Clicking it does not toggle the card. */
    action?: React.ReactNode;
    defaultExpanded?: boolean;
    /** Keep the header on one line, cutting a long title with "…" rather than wrapping the action under it. */
    cropTitle?: boolean;
    children: React.ReactNode;
};

/**
 * One card of the Business tab, collapsed by default.
 *
 * <p>Six full tables on one screen is more than anyone reads at once, so each opens on demand. The
 * summary line matters as much as the collapse: a card that shows nothing while shut forces you to
 * open all six to find the one you wanted, which is the problem restated rather than solved.
 */
export default function CollapsibleCard(
    {title, summary, badge, info, action, defaultExpanded = false, cropTitle = false, children}: Props
): React.JSX.Element {
    const [open, setOpen] = useState<boolean>(defaultExpanded);

    return (
        <Card sx={{borderRadius: 3, boxShadow: 3, mb: 2}}>
            <Box
                onClick={() => setOpen(o => !o)}
                sx={{
                    display: 'flex', alignItems: 'center', gap: 1, flexWrap: cropTitle ? 'nowrap' : 'wrap',
                    px: 2, py: 1.5, cursor: 'pointer',
                    '&:hover': {backgroundColor: '#fbfaf6'},
                }}
            >
                <Typography variant="h6" fontWeight="bold" noWrap={cropTitle} title={cropTitle ? title : undefined}
                            sx={cropTitle ? {minWidth: 0, flexShrink: 1} : undefined}>
                    {title}
                </Typography>
                {info && <InfoHint text={info} label={title}/>}
                {badge}
                {!open && summary && (
                    <Typography variant="body2" sx={{color: '#8a807a', ml: 1}}>
                        {summary}
                    </Typography>
                )}
                {action && (
                    <Box onClick={e => e.stopPropagation()} sx={{ml: 'auto', display: 'flex', flex: 'none'}}>
                        {action}
                    </Box>
                )}
                <IconButton
                    size="small"
                    aria-label={open ? `Collapse ${title}` : `Expand ${title}`}
                    sx={{
                        ml: action ? 0 : 'auto', flex: 'none',
                        transform: open ? 'rotate(180deg)' : 'none',
                        transition: 'transform 150ms',
                    }}
                >
                    <ExpandMoreIcon/>
                </IconButton>
            </Box>

            {/* unmountOnExit: five collapsed DataGrids and Tables would otherwise all stay mounted
                and re-render on every refresh of a card nobody is looking at. */}
            <Collapse in={open} unmountOnExit>
                <CardContent sx={{pt: 0}}>{children}</CardContent>
            </Collapse>
        </Card>
    );
}
