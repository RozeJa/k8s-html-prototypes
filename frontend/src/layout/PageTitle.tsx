import type { ReactNode } from 'react';
import { Box, Typography } from '@mui/material';
import { colors } from '../theme';

/**
 * Nadpis stránky, `action` (např. „Nový prototyp“) na stejném řádku vpravo, `subtitle` pod ním.
 * Při dlouhém nadpisu akce přejdou na další řádek.
 */
export function PageTitle({
  children,
  id,
  action,
  subtitle,
}: {
  children: ReactNode;
  /** Pro `aria-labelledby`, když nadpis pojmenuje obsah stránky. */
  id?: string;
  action?: ReactNode;
  subtitle?: ReactNode;
}) {
  return (
    <Box sx={{ mb: 3.5, pb: 2, borderBottom: `2px solid ${colors.ink}` }}>
      <Box
        sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', columnGap: 2.5, rowGap: 1 }}
      >
        <Typography variant="h1" id={id} sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
          {children}
        </Typography>
        {action && <Box sx={{ ml: 'auto' }}>{action}</Box>}
      </Box>
      {subtitle && <Typography sx={{ mt: 0.5, color: colors.inkMuted }}>{subtitle}</Typography>}
    </Box>
  );
}
