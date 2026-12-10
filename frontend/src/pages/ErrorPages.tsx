import type { ReactNode } from 'react';
import { Box, Link, Typography } from '@mui/material';
import { Link as RouterLink, useLocation, useRouteError } from 'react-router';
import { PageTitle } from '../layout/PageTitle';
import { colors, fonts } from '../theme';

const mono = { fontFamily: fonts.mono, fontSize: '0.8125rem' } as const;

function ErrorContent({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <PageTitle>{title}</PageTitle>
      <Typography sx={{ mb: 2 }}>{children}</Typography>
      <Link component={RouterLink} to="/" underline="always">
        Zpět na seznam prototypů
      </Link>
    </>
  );
}

export function NotFoundPage() {
  const { pathname } = useLocation();
  return (
    <ErrorContent title="Stránka neexistuje">
      Na adrese{' '}
      <Box component="span" sx={mono}>
        {pathname}
      </Box>{' '}
      portál nic nemá.
    </ErrorContent>
  );
}

export function RouteErrorPage() {
  const error = useRouteError();
  const detail = error instanceof Error ? error.message : null;
  return (
    <ErrorContent title="Stránku nelze zobrazit">
      Při zobrazení stránky nastala chyba. Načtěte ji znovu, případně se vraťte na seznam.
      {detail && (
        <Box component="span" sx={{ ...mono, display: 'block', mt: 1, color: colors.inkMuted }}>
          {detail}
        </Box>
      )}
    </ErrorContent>
  );
}
