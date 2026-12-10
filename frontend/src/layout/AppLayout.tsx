import type { ReactNode } from 'react';
import { Box, Button } from '@mui/material';
import { useMutation } from '@tanstack/react-query';
import { Link, Outlet, useLocation } from 'react-router';
import { errorText, logout } from '../api/client';
import { useConfig, useMe } from '../api/queries';
import { colors, fonts } from '../theme';

/** Na úzkém okně lišta nahoře, od `md` vlevo po celé výšce. */
const RAIL_WIDTH = '15rem';

const tabs = [
  {
    to: '/',
    label: 'Prototypy',
    matches: (path: string) => path === '/' || path.startsWith('/prototypy/'),
  },
  {
    to: '/historie',
    label: 'Historie nasazení',
    matches: (path: string) => path.startsWith('/historie'),
  },
];

const errorStyle = { fontSize: '0.8125rem', color: '#FF8A80' } as const;

/** Nenápadný stav na místě údaje, který se nepodařilo načíst; detail v `title`. */
function LoadFailed({ label, error }: { label: string; error: unknown }) {
  return (
    <Box component="span" title={errorText(error)} sx={errorStyle}>
      {label}
    </Box>
  );
}

/** `children` nahradí `<Outlet />`, když se rozvržení vykresluje jako chybová stránka. */
export function AppLayout({ children }: { children?: ReactNode }) {
  const { pathname } = useLocation();
  const me = useMe();
  const config = useConfig();
  const domain = config.data?.domain;
  const logoutMutation = useMutation({ mutationFn: logout });

  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', md: `${RAIL_WIDTH} minmax(0, 1fr)` },
        gridTemplateRows: { xs: 'auto 1fr', md: '1fr' },
        minHeight: '100vh',
      }}
    >
      <Box
        component="header"
        sx={{
          bgcolor: colors.rail,
          color: colors.railText,
          display: 'flex',
          flexDirection: { xs: 'row', md: 'column' },
          alignItems: { xs: 'center', md: 'stretch' },
          flexWrap: 'wrap',
          gap: { xs: 2, md: 0 },
          px: { xs: 2, md: 0 },
          py: { xs: 1, md: 0 },
          position: { md: 'sticky' },
          top: 0,
          height: { md: '100vh' },
        }}
      >
        <Box sx={{ px: { md: 2.5 }, pt: { md: 2.5 }, pb: { md: 3 } }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box aria-hidden sx={{ width: 12, height: 12, bgcolor: colors.signal, flexShrink: 0 }} />
            <Box component="span" sx={{ fontFamily: fonts.mono, fontWeight: 600, letterSpacing: '0.02em' }}>
              portál prototypů
            </Box>
          </Box>
          {config.isError && <LoadFailed label="Doména nenačtena" error={config.error} />}
          {domain && (
            <Box
              component="span"
              sx={{
                display: 'block',
                mt: 0.5,
                pl: { md: 2.5 },
                fontFamily: fonts.mono,
                fontSize: '0.75rem',
                color: colors.railMuted,
              }}
            >
              *.{domain}
            </Box>
          )}
        </Box>
        <Box
          component="nav"
          aria-label="Sekce"
          sx={{ display: 'flex', flexDirection: { xs: 'row', md: 'column' }, gap: { xs: 2, md: 0 } }}
        >
          {tabs.map((tab) => {
            const active = tab.matches(pathname);
            return (
              <Box
                key={tab.to}
                component={Link}
                to={tab.to}
                aria-current={active ? 'page' : undefined}
                sx={{
                  py: { xs: 0.5, md: 1.25 },
                  px: { md: 2.5 },
                  fontWeight: 500,
                  textDecoration: 'none',
                  color: active ? '#FFFFFF' : colors.railMuted,
                  bgcolor: { md: active ? 'rgba(255, 255, 255, 0.07)' : 'transparent' },
                  borderLeft: { md: `3px solid ${active ? colors.signal : 'transparent'}` },
                  borderBottom: { xs: `2px solid ${active ? colors.signal : 'transparent'}`, md: 0 },
                  '&:hover': { color: '#FFFFFF' },
                  '&:focus-visible': { outline: `2px solid ${colors.signal}`, outlineOffset: -2 },
                }}
              >
                {tab.label}
              </Box>
            );
          })}
        </Box>
        <Box sx={{ flexGrow: 1 }} />
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 1,
            px: { md: 2.5 },
            py: { md: 2 },
            borderTop: { md: '1px solid rgba(255, 255, 255, 0.1)' },
          }}
        >
          {logoutMutation.isError && (
            <Box role="alert" sx={{ ...errorStyle, flexBasis: '100%' }}>
              Odhlášení se nezdařilo. {errorText(logoutMutation.error)}
            </Box>
          )}
          {me.isError && <LoadFailed label="Uživatel nenačten" error={me.error} />}
          {me.data && (
            <Box
              component="span"
              title={me.data.name}
              sx={{ fontFamily: fonts.mono, fontSize: '0.8125rem', flexGrow: 1 }}
            >
              {me.data.login}
            </Box>
          )}
          <Button
            variant="text"
            onClick={() => logoutMutation.mutate()}
            disabled={logoutMutation.isPending}
            sx={{
              fontSize: '0.8125rem',
              color: colors.railMuted,
              '&:hover': { color: '#FFFFFF', backgroundColor: 'transparent' },
              '&.Mui-focusVisible': { outline: `2px solid ${colors.signal}`, outlineOffset: 2 },
            }}
          >
            Odhlásit
          </Button>
        </Box>
      </Box>
      <Box
        component="main"
        sx={{
          minWidth: 0,
          px: 'clamp(1.25rem, 3.5vw, 4.5rem)',
          py: 'clamp(1.5rem, 3vw, 3.5rem)',
        }}
      >
        <Box sx={{ maxWidth: '110rem' }}>{children ?? <Outlet />}</Box>
      </Box>
    </Box>
  );
}
