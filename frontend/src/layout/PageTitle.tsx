import type { ReactNode } from 'react';
import { Box, Typography } from '@mui/material';

/** Nadpis stránky, `action` stojí hned vedle něj (např. „Nový prototyp“). */
export function PageTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2.5, mb: 3 }}>
      <Typography variant="h1">{children}</Typography>
      {action}
    </Box>
  );
}
