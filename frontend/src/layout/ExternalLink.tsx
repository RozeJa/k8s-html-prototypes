import type { ReactNode } from 'react';
import { Box, Link } from '@mui/material';
import { colors, fonts } from '../theme';

/** Odkaz na prototyp: mono, nový panel, šipka `↗` mimo přístupné jméno. */
export function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      // Subdoména může mít 63 znaků: zalomí se u pomlčky, bez pomlček kdekoli (1024 px, NFR-08).
      sx={{ fontFamily: fonts.mono, fontWeight: 500, overflowWrap: 'anywhere' }}
    >
      {children}
      {/* inline-block, aby podtržení odkazu nešlo pod šipku */}
      <Box
        component="span"
        aria-hidden
        sx={{ display: 'inline-block', ml: 0.5, color: colors.inkMuted }}
      >
        ↗
      </Box>
    </Link>
  );
}
