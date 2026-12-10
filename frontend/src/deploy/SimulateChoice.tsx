import { useId } from 'react';
import { Box, FormControlLabel, Radio, RadioGroup, Typography } from '@mui/material';
import type { Simulate } from '../api/types';
import { colors } from '../theme';

const simulateLabels: Record<Simulate, string> = {
  NEDOSTUPNOST: 'Nedostupnost',
  CHYBA_ZAPISU: 'Chyba zápisu',
  CHYBA_MAZANI: 'Chyba mazání',
};

/** `''` = žádná simulace. */
export type SimulateValue = Simulate | '';

/**
 * Volba „Simulace chyby“ pro předvedení (DEMO_FAULTS). Odlišená jako ladicí prvek, aby ji nikdo
 * nebral za součást běžného formuláře.
 */
export function SimulateChoice({
  options,
  value,
  onChange,
  disabled,
}: {
  options: Simulate[];
  value: SimulateValue;
  onChange: (value: SimulateValue) => void;
  disabled?: boolean;
}) {
  const labelId = useId();
  return (
    <Box
      sx={{
        border: `1px solid ${colors.rule}`,
        bgcolor: colors.paper,
        px: 1.5,
        py: 1,
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1.5 }}>
        <Typography id={labelId} variant="overline">
          Simulace chyby
        </Typography>
        <Typography variant="caption">ladění, zapnuto přes DEMO_FAULTS</Typography>
      </Box>
      <RadioGroup
        row
        aria-labelledby={labelId}
        value={value}
        onChange={(event) => onChange(event.target.value as SimulateValue)}
      >
        {(['', ...options] as SimulateValue[]).map((option) => (
          <FormControlLabel
            key={option}
            value={option}
            disabled={disabled}
            control={<Radio />}
            label={option ? simulateLabels[option] : 'Žádná'}
            slotProps={{ typography: { sx: { fontSize: '0.8125rem' } } }}
            sx={{ ml: '-4px', mr: 2.5 }}
          />
        ))}
      </RadioGroup>
    </Box>
  );
}
