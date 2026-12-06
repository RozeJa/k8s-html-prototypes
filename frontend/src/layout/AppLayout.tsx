import type { ReactNode } from 'react';
import { Box, Button } from '@mui/material';
import { useMutation } from '@tanstack/react-query';
import { Link, Outlet, useLocation } from 'react-router';
import { errorText, logout } from '../api/client';
import { useConfig, useMe } from '../api/queries';
import { colors, fonts } from '../theme';

/** Obsah i lišta zarovnané vlevo, šířka obsahu nejvýš 1120px. */
const container = { maxWidth: 1120 + 2 * 32, px: 4 } as const;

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

const errorStyle = { fontSize: 13, color: colors.error } as const;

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
    <>
      <Box component="header" sx={{ borderBottom: `1px solid ${colors.rule}` }}>
        <Box sx={{ ...container, display: 'flex', alignItems: 'center', gap: 1.5, height: 44 }}>
          <Box component="span" sx={{ fontFamily: fonts.mono, fontWeight: 500 }}>
            portál prototypů
          </Box>
          {config.isError && <LoadFailed label="Doména nenačtena" error={config.error} />}
          {domain && (
            <Box
              component="span"
              sx={{ fontFamily: fonts.mono, fontSize: 13, color: colors.inkMuted }}
            >
              *.{domain}
            </Box>
          )}
          <Box sx={{ flexGrow: 1 }} />
          {logoutMutation.isError && (
            <Box role="alert" sx={errorStyle}>
              Odhlášení se nezdařilo. {errorText(logoutMutation.error)}
            </Box>
          )}
          {me.isError && <LoadFailed label="Uživatel nenačten" error={me.error} />}
          {me.data && (
            <Box
              component="span"
              title={me.data.name}
              sx={{ fontFamily: fonts.mono, fontSize: 13 }}
            >
              {me.data.login}
            </Box>
          )}
          <Button
            variant="text"
            color="secondary"
            onClick={() => logoutMutation.mutate()}
            disabled={logoutMutation.isPending}
            sx={{ fontSize: 13, '&:hover': { color: colors.ink, backgroundColor: 'transparent' } }}
          >
            Odhlásit
          </Button>
        </Box>
        <Box component="nav" aria-label="Sekce" sx={{ ...container, display: 'flex', gap: 3 }}>
          {tabs.map((tab) => {
            const active = tab.matches(pathname);
            return (
              <Box
                key={tab.to}
                component={Link}
                to={tab.to}
                aria-current={active ? 'page' : undefined}
                sx={{
                  py: 1,
                  mb: '-1px',
                  fontWeight: 500,
                  textDecoration: 'none',
                  color: active ? colors.ink : colors.inkMuted,
                  borderBottom: `2px solid ${active ? colors.ink : 'transparent'}`,
                  '&:hover': { color: colors.ink },
                }}
              >
                {tab.label}
              </Box>
            );
          })}
        </Box>
      </Box>
      <Box component="main" sx={{ ...container, py: 3.5 }}>
        {children ?? <Outlet />}
      </Box>
    </>
  );
}
