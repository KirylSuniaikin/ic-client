import React, { useState } from "react";
import { Alert, Box, ButtonBase, CircularProgress, Collapse, Typography } from "@mui/material";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import ResponsiveSheet from "../../_shared/components/ResponsiveSheet";
import type { UseStaffDisciplineResult } from "../hooks/useStaffDiscipline";
import { SCORE_COPY } from "../scoreCopy";
import type { ScoreCopy } from "../scoreCopy";
import { ZONE_BANDS, ZONE_STYLE } from "../zone";
import MyViolationSections from "./MyViolationSections";
import ScoreRing from "./ScoreRing";

export type ScoreDetailsSheetProps = {
    open: boolean;
    onClose: () => void;
    discipline: UseStaffDisciplineResult;
    copy?: ScoreCopy;
};

const HowScoringWorks: React.FC<{ title: string; body: string }> = ({ title, body }) => {
    const [expanded, setExpanded] = useState<boolean>(false);
    return (
        <Box sx={{ mt: 2, border: "1px solid #f1eae4", borderRadius: 4, overflow: "hidden" }}>
            <ButtonBase
                onClick={() => setExpanded((v) => !v)}
                aria-expanded={expanded}
                sx={{ width: "100%", justifyContent: "space-between", p: 2, textAlign: "left" }}
            >
                <Typography sx={{ fontWeight: 700, fontSize: 15, color: "#3b352c" }}>{title}</Typography>
                <ExpandMoreRoundedIcon
                    sx={{ color: "#8a807a", transform: expanded ? "rotate(180deg)" : "none", transition: "transform 0.2s" }}
                />
            </ButtonBase>
            <Collapse in={expanded} unmountOnExit>
                <Typography variant="body2" sx={{ px: 2, pb: 2, color: "#8a807a", whiteSpace: "pre-line" }}>
                    {body}
                </Typography>
            </Collapse>
        </Box>
    );
};

const ScoreDetailsSheet: React.FC<ScoreDetailsSheetProps> = ({ open, onClose, discipline, copy = SCORE_COPY }) => {
    const { record, loading, error, refresh } = discipline;
    const hint = record !== null ? copy.zoneHints[record.zone] : "";
    const how = copy.howScoringWorks;

    return (
        <ResponsiveSheet open={open} onClose={onClose} title="Your score" testId="score-details-sheet">
            {error !== null && <Alert severity="error">{error}</Alert>}
            {record === null && error === null && loading && (
                <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
                    <CircularProgress aria-label="Loading score" />
                </Box>
            )}
            {record !== null && (
                <>
                    <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", py: 1 }}>
                        <ScoreRing score={record.score} zone={record.zone} size="lg" testId="sheet-score-ring" />
                        {hint !== "" && (
                            <Typography variant="body2" sx={{ color: "#8a807a", mt: 0.5, textAlign: "center" }}>
                                {hint}
                            </Typography>
                        )}
                    </Box>

                    <Box sx={{ mt: 2, border: "1px solid #f1eae4", borderRadius: 4, p: 2 }}>
                        <Typography sx={{ fontWeight: 700, fontSize: 15, color: "#3b352c", mb: 1 }}>Zones</Typography>
                        <Box sx={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 1 }}>
                            {ZONE_BANDS.map(({ zone, range }) => {
                                const current = zone === record.zone;
                                const { bg, fg } = ZONE_STYLE[zone];
                                return (
                                    <Box
                                        key={zone}
                                        data-testid={`zone-band-${zone}`}
                                        data-current={current}
                                        sx={{
                                            borderRadius: 2,
                                            py: 1,
                                            px: 0.5,
                                            textAlign: "center",
                                            minWidth: 0,
                                            // Tint = the zone colour at ~15% alpha; the current one is solid.
                                            bgcolor: current ? bg : `${bg}26`,
                                            color: current ? fg : "#3b352c",
                                            outline: current ? `2px solid ${bg}` : "none",
                                            outlineOffset: 2,
                                        }}
                                    >
                                        <Typography sx={{ fontWeight: 700, fontSize: 12, color: "inherit" }}>
                                            {ZONE_STYLE[zone].label.replace(" zone", "")}
                                        </Typography>
                                        <Typography sx={{ fontSize: 11, color: "inherit" }}>{range}</Typography>
                                    </Box>
                                );
                            })}
                        </Box>
                    </Box>

                    <MyViolationSections record={record} onChanged={refresh} showHistory={false} />

                    {how.title !== "" && <HowScoringWorks title={how.title} body={how.body} />}
                </>
            )}
        </ResponsiveSheet>
    );
};

export default ScoreDetailsSheet;
