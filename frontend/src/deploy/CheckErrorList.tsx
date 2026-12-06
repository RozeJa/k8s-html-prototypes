import { useId } from 'react';
import { Box, Typography } from '@mui/material';
import type { CheckError } from '../api/types';
import { plural } from '../format';
import { colors, fonts } from '../theme';

const rule = `1px solid ${colors.rule}`;

/** Chyby kontroly archivu a subdomény (422), všechny najednou (FR-07). */
export function CheckErrorList({ errors }: { errors: CheckError[] }) {
  const titleId = useId();
  return (
    <Box
      component="section"
      aria-labelledby={titleId}
      sx={{ bgcolor: colors.surface, border: rule, borderTop: `2px solid ${colors.error}` }}
    >
      <Typography id={titleId} variant="h2" sx={{ px: 2.5, pt: 1.5, pb: 1, color: colors.error }}>
        Kontrola neprošla: {plural(errors.length, 'chyba', 'chyby', 'chyb')}
      </Typography>
      <Box
        component="ul"
        aria-label="Chyby kontroly"
        sx={{ m: 0, p: 0, listStyle: 'none', borderTop: rule }}
      >
        {errors.map((error, i) => (
          <Box
            component="li"
            key={i}
            sx={{
              display: 'grid',
              gridTemplateColumns: '4ch minmax(0, 16ch) minmax(0, 1fr)',
              columnGap: 1.5,
              alignItems: 'baseline',
              px: 2.5,
              py: 0.75,
              '& + &': { borderTop: rule },
            }}
          >
            <Box
              component="span"
              sx={{
                justifySelf: 'start',
                px: 0.5,
                fontFamily: fonts.mono,
                fontSize: 12,
                fontWeight: 500,
                lineHeight: 1.5,
                color: colors.error,
                border: `1px solid ${colors.error}`,
                borderRadius: '2px',
              }}
            >
              {error.rule}
            </Box>
            <Box
              component="span"
              sx={{ fontFamily: fonts.mono, fontSize: 13, overflowWrap: 'anywhere' }}
            >
              {error.file}
            </Box>
            <span>{error.message}</span>
          </Box>
        ))}
      </Box>
    </Box>
  );
}
