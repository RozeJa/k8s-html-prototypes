import { useId } from 'react';
import { Box, Typography } from '@mui/material';
import type { CheckError } from '../api/types';
import { plural } from '../format';
import { colors, fonts } from '../theme';

const rule = `1px solid ${colors.rule}`;
// `li`, ne `&`: souhrnná položka má jinou třídu než řádky, linku nad sebou ale potřebuje taky.
const rowSx = { px: 2.5, py: 0.75, '& + li': { borderTop: rule } };

/**
 * Chyby kontroly archivu a subdomény (422), všechny najednou (FR-07).
 * `total` chybí u starší odpovědi, pak platí délka seznamu.
 */
export function CheckErrorList({
  errors,
  total = errors.length,
}: {
  errors: CheckError[];
  total?: number;
}) {
  const titleId = useId();
  // Souhrnnou položku pozná FE jen podle počtu, `file: null` mají i chyby S1, K1 a K2.
  const truncated = total > errors.length;
  const rows = truncated ? errors.slice(0, -1) : errors;
  const summary = truncated ? errors.at(-1) : undefined;
  return (
    <Box
      component="section"
      aria-labelledby={titleId}
      sx={{ bgcolor: colors.surface, border: rule, borderTop: `2px solid ${colors.error}` }}
    >
      <Typography id={titleId} variant="h2" sx={{ px: 2.5, pt: 1.5, pb: 1, color: colors.error }}>
        Kontrola neprošla: {plural(total, 'chyba', 'chyby', 'chyb')}
      </Typography>
      <Box
        component="ul"
        aria-label="Chyby kontroly"
        sx={{ m: 0, p: 0, listStyle: 'none', borderTop: rule }}
      >
        {rows.map((error, i) => (
          <Box
            component="li"
            key={i}
            sx={{
              ...rowSx,
              display: 'grid',
              gridTemplateColumns: '4ch minmax(0, 16ch) minmax(0, 1fr)',
              columnGap: 1.5,
              alignItems: 'baseline',
            }}
          >
            <Box
              component="span"
              sx={{
                justifySelf: 'start',
                px: 0.5,
                fontFamily: fonts.mono,
                fontSize: '0.75rem',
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
              sx={{ fontFamily: fonts.mono, fontSize: '0.8125rem', overflowWrap: 'anywhere' }}
            >
              {error.file}
            </Box>
            <span>{error.message}</span>
          </Box>
        ))}
        {summary && (
          <Box component="li" sx={{ ...rowSx, color: colors.inkMuted }}>
            {summary.message}
          </Box>
        )}
      </Box>
    </Box>
  );
}
