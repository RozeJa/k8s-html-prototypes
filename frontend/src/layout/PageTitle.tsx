import type { ReactNode } from 'react';
import { Box, Typography } from '@mui/material';
import { colors } from '../theme';

/**
 * Nadpis stránky, `action` stojí hned vedle něj (např. „Nový prototyp“), `subtitle` pod ním.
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
    <Box sx={{ mb: 3 }}>
      <Box
        sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', columnGap: 2.5, rowGap: 1 }}
      >
        <Typography variant="h1" id={id} sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
          {children}
        </Typography>
        {action}
      </Box>
      {subtitle && <Typography sx={{ mt: 0.5, color: colors.inkMuted }}>{subtitle}</Typography>}
    </Box>
  );
}
