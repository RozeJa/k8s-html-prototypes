import type { ReactNode } from 'react';
import { Typography } from '@mui/material';

export function PageTitle({ children }: { children: ReactNode }) {
  return (
    <Typography variant="h1" sx={{ mb: 3 }}>
      {children}
    </Typography>
  );
}
