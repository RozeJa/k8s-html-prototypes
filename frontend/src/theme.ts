import { createTheme, type Shadows } from '@mui/material/styles';

/** Barvy z docs/design.md. */
export const colors = {
  paper: '#F3F0E8',
  surface: '#FBFAF6',
  ink: '#16150F',
  inkMuted: '#6B675C',
  rule: '#D8D3C4',
  signal: '#E2531B',
  ok: '#2F6B3A',
  error: '#B42318',
};

export const fonts = {
  sans: '"IBM Plex Sans", system-ui, sans-serif',
  mono: '"IBM Plex Mono", ui-monospace, monospace',
};

/** Popisky sloupců a sekcí. */
export const labelStyle = {
  fontSize: 11,
  fontWeight: 500,
  lineHeight: 1.5,
  letterSpacing: '0.06em',
  textTransform: 'uppercase',
  color: colors.inkMuted,
} as const;

/** Údaj v buňce tabulky: mono a bez zalomení. */
export const monoCell = { fontFamily: fonts.mono, whiteSpace: 'nowrap' } as const;

/** Sloupec tabulky široký podle obsahu, zbytek šířky dostane sloupec bez šířky. */
export const fitColumn = { width: '1%', whiteSpace: 'nowrap' } as const;

const rule = `1px solid ${colors.rule}`;
const hover = 'rgba(22, 21, 15, 0.04)';
/** Obrys fokusu z klávesnice. */
export const focusRing = { outline: `2px solid ${colors.signal}`, outlineOffset: 2 };

export const theme = createTheme({
  palette: {
    mode: 'light',
    primary: { main: colors.ink, contrastText: colors.paper },
    secondary: { main: colors.inkMuted, contrastText: colors.paper },
    error: { main: colors.error, contrastText: colors.paper },
    success: { main: colors.ok, contrastText: colors.paper },
    warning: { main: colors.signal, contrastText: colors.ink },
    info: { main: colors.inkMuted, contrastText: colors.paper },
    background: { default: colors.paper, paper: colors.surface },
    text: { primary: colors.ink, secondary: colors.inkMuted, disabled: colors.inkMuted },
    divider: colors.rule,
    action: {
      hover,
      selected: 'rgba(22, 21, 15, 0.08)',
      disabled: colors.inkMuted,
      disabledBackground: colors.rule,
    },
  },
  shape: { borderRadius: 2 },
  // Žádná plocha nemá stín, ani dialogy a nabídky s vlastní elevation.
  shadows: Array(25).fill('none') as Shadows,
  typography: {
    fontFamily: fonts.sans,
    fontSize: 14,
    h1: { fontSize: 22, fontWeight: 600, lineHeight: 1.3, letterSpacing: 0 },
    h2: { fontSize: 16, fontWeight: 600, lineHeight: 1.4, letterSpacing: 0 },
    h3: { fontSize: 14, fontWeight: 600, lineHeight: 1.4, letterSpacing: 0 },
    body1: { fontSize: 14, lineHeight: 1.5 },
    body2: { fontSize: 13, lineHeight: 1.5 },
    button: { fontSize: 14, fontWeight: 500, textTransform: 'none', letterSpacing: 0 },
    overline: labelStyle,
    caption: { fontSize: 12, color: colors.inkMuted },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: { fontVariantNumeric: 'tabular-nums' },
        'a:focus-visible': focusRing,
        '::selection': { backgroundColor: colors.ink, color: colors.paper },
      },
    },
    MuiButtonBase: {
      defaultProps: { disableRipple: true },
      styleOverrides: { root: { '&.Mui-focusVisible': focusRing } },
    },
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: { root: { backgroundImage: 'none' } },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: {
          borderRadius: 2,
          padding: '5px 14px',
          minWidth: 0,
          boxShadow: 'none',
          variants: [
            {
              props: { variant: 'contained', color: 'primary' },
              style: { '&:hover': { backgroundColor: '#3A382F' } },
            },
            // Šedá výplň rule by s textem inkMuted měla kontrast 3,8:1, obrys na papíře má 5:1.
            {
              props: { variant: 'contained' },
              style: {
                '&.Mui-disabled': {
                  backgroundColor: 'transparent',
                  color: colors.inkMuted,
                  border: rule,
                  padding: '4px 13px',
                },
              },
            },
          ],
        },
        outlined: { borderColor: 'currentColor', '&:hover': { borderColor: 'currentColor' } },
        text: { padding: '5px 8px' },
      },
    },
    // Popisek stojí nad polem, ne plovoucí v rámečku.
    MuiOutlinedInput: {
      defaultProps: { notched: false },
      styleOverrides: {
        root: {
          backgroundColor: colors.surface,
          '& .MuiOutlinedInput-notchedOutline': { borderColor: colors.rule },
          '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: colors.inkMuted },
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
            borderColor: colors.signal,
            borderWidth: 1,
          },
        },
        input: { padding: '8px 10px' },
        // Odsazení nese samotná textarea jako u jednořádkového pole, jinak by se sčítalo.
        multiline: { padding: 0 },
      },
    },
    MuiInputLabel: {
      styleOverrides: {
        root: {
          position: 'static',
          transform: 'none',
          maxWidth: 'none',
          marginBottom: 4,
          fontSize: 13,
          fontWeight: 500,
          color: colors.ink,
          '&.Mui-focused': { color: colors.ink },
        },
      },
    },
    // Bez šedého kruhu při najetí, fokus klávesnicí má obrys jako ostatní prvky.
    MuiRadio: {
      defaultProps: { size: 'small' },
      styleOverrides: {
        root: {
          padding: 4,
          marginRight: 2,
          color: colors.inkMuted,
          '&:hover': { backgroundColor: 'transparent', color: colors.ink },
          '&.Mui-checked': { color: colors.ink },
        },
      },
    },
    MuiFormHelperText: { styleOverrides: { root: { marginLeft: 0, fontSize: 12 } } },
    MuiTableContainer: {
      styleOverrides: { root: { backgroundColor: colors.surface, borderTop: rule } },
    },
    MuiTableCell: {
      styleOverrides: {
        root: { borderBottom: rule, padding: '8px 12px', fontSize: 13, lineHeight: 1.45 },
        head: { ...labelStyle, paddingTop: 10, paddingBottom: 6 },
      },
    },
    MuiTableRow: {
      styleOverrides: { root: { '&.MuiTableRow-hover:hover': { backgroundColor: hover } } },
    },
    MuiDialog: {
      styleOverrides: {
        paper: { borderRadius: 2, border: rule, backgroundColor: colors.surface },
      },
    },
    MuiBackdrop: {
      styleOverrides: {
        root: { '&:not(.MuiBackdrop-invisible)': { backgroundColor: 'rgba(22, 21, 15, 0.32)' } },
      },
    },
    MuiDialogTitle: {
      styleOverrides: { root: { fontSize: 16, fontWeight: 600, padding: '16px 20px 8px' } },
    },
    MuiDialogContent: { styleOverrides: { root: { padding: '8px 20px' } } },
    MuiDialogActions: { styleOverrides: { root: { padding: '12px 20px 16px', gap: 8 } } },
    MuiTabs: {
      styleOverrides: {
        root: { minHeight: 36, borderBottom: rule },
        indicator: { height: 2, backgroundColor: colors.ink },
      },
    },
    MuiTab: {
      styleOverrides: {
        root: {
          minHeight: 36,
          minWidth: 0,
          padding: '6px 0',
          marginRight: 24,
          color: colors.inkMuted,
          '&.Mui-selected': { color: colors.ink },
          '&:hover': { color: colors.ink },
        },
      },
    },
    // Štítek jako AKTUÁLNÍ: obrys v barvě štítku, bez výplně a bez kulatých rohů.
    MuiChip: {
      defaultProps: { size: 'small' },
      styleOverrides: {
        root: ({ ownerState, theme }) => {
          const tone =
            !ownerState.color || ownerState.color === 'default'
              ? colors.ink
              : theme.palette[ownerState.color].main;
          return {
            ...labelStyle,
            height: 'auto',
            borderRadius: 2,
            border: `1px solid ${tone}`,
            backgroundColor: 'transparent',
            // Text v signal by měl na papíře kontrast jen 3,5:1, signal nese obrys.
            color: ownerState.color === 'warning' ? colors.ink : tone,
          };
        },
        label: { padding: '1px 6px' },
      },
    },
    // Hláška bez ikony a pastelové výplně, závažnost nese linka vlevo jako u aktuální verze.
    MuiAlert: {
      defaultProps: { icon: false },
      styleOverrides: {
        root: ({ ownerState, theme }) => ({
          borderRadius: 2,
          border: rule,
          borderLeft: `3px solid ${theme.palette[ownerState.severity ?? 'success'].main}`,
          backgroundColor: colors.surface,
          color: colors.ink,
          padding: '8px 12px',
          fontSize: 14,
        }),
        message: { padding: 0 },
        action: { paddingTop: 0 },
      },
    },
    MuiAlertTitle: {
      styleOverrides: { root: { fontSize: 14, fontWeight: 600, margin: '0 0 2px' } },
    },
    MuiLinearProgress: {
      styleOverrides: {
        root: { height: 2, borderRadius: 0, backgroundColor: colors.rule },
        bar: { borderRadius: 0, backgroundColor: colors.signal },
      },
    },
    MuiPopover: { styleOverrides: { paper: { border: rule } } },
    MuiMenu: { styleOverrides: { paper: { border: rule } } },
    MuiTooltip: {
      styleOverrides: {
        tooltip: {
          backgroundColor: colors.ink,
          color: colors.paper,
          borderRadius: 2,
          fontSize: 12,
        },
      },
    },
    MuiLink: {
      defaultProps: { underline: 'hover', color: 'inherit' },
    },
  },
});
