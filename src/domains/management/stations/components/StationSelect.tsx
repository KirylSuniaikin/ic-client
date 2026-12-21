import { MenuItem, Select } from "@mui/material";
import type { SelectChangeEvent } from "@mui/material";
import { STATION_KEYS } from "../hooks/useSelectedStation";
import type { StationKey } from "../types";
import { BRAND_RED } from "../../../../shared/utils/theme";

const STATION_LABELS: Record<StationKey, string> = {
    DOUGH: "Dough",
    MAKELINE: "Makeline",
    PACKING: "Packing",
    HANDOFF: "Handoff",
};

type Props = {
    value: StationKey;
    onChange: (next: StationKey) => void;
};

function isStationKey(value: string): value is StationKey {
    return STATION_KEYS.some(k => k === value);
}

/** The top-bar dropdown that picks the one station this tablet shows. */
export default function StationSelect({ value, onChange }: Props): JSX.Element {
    const handleChange = (event: SelectChangeEvent): void => {
        const next = event.target.value;
        if (isStationKey(next)) onChange(next);
    };

    return (
        <Select
            size="small"
            value={value}
            onChange={handleChange}
            inputProps={{ "aria-label": "Station", "data-testid": "station-select-input" }}
            data-testid="station-select"
            sx={{
                borderRadius: "9999px",
                fontWeight: 700,
                minWidth: 120,
                height: 40,
                "& .MuiOutlinedInput-notchedOutline": { borderColor: BRAND_RED },
            }}
        >
            {STATION_KEYS.map(key => (
                <MenuItem key={key} value={key}>{STATION_LABELS[key]}</MenuItem>
            ))}
        </Select>
    );
}
