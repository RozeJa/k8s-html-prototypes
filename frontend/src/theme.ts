import { createTheme, type Shadows } from '@mui/material/styles';

/** Barvy z docs/design.md. */
export const colors = {
  paper: '#ECEFF1',
  surface: '#FFFFFF',
  ink: '#101418',
  inkMuted: '#56606A',
  rule: '#D2D8DE',
  // Jen jako výplň nebo pruh, jako text na světlé ploše nemá kontrast.
  signal: '#FFD21F',
  ok: '#17703F',
  error: '#C2261B',
  /** Postranní lišta. */
  rail: '#101418',
  railText: '#E7EBEE',
  railMuted: '#8D98A3',
};

export const fonts = {
  sans: '"Archivo", system-ui, sans-serif',
  mono: '"JetBrains Mono", ui-monospace, monospace',
};

/** Data v mono. Rozvolněné mezery mezi slovy z `body` patří jen k Archivu. */
export const monoText = { fontFamily: fonts.mono, wordSpacing: 'normal' } as const;

/** Popisky sloupců a sekcí. */
export const labelStyle = {
  ...monoText,
  fontSize: '0.6875rem',
  fontWeight: 500,
  lineHeight: 1.5,
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
  color: colors.inkMuted,
} as const;

/** Údaj v buňce tabulky: mono a bez zalomení. */
export const monoCell = { ...monoText, whiteSpace: 'nowrap' } as const;

/** Sloupec tabulky široký podle obsahu, zbytek šířky dostane sloupec bez šířky. */
export const fitColumn = { width: '1%', whiteSpace: 'nowrap' } as const;

const rule = `1px solid ${colors.rule}`;
const hover = 'rgba(255, 210, 31, 0.12)';
/** Obrys fokusu z klávesnice. */
export const focusRing = { outline: `2px solid ${colors.ink}`, outlineOffset: 2 };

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
      selected: 'rgba(16, 20, 24, 0.08)',
      disabled: colors.inkMuted,
      disabledBackground: colors.rule,
    },
  },
  shape: { borderRadius: 0 },
  // Žádná plocha nemá stín, ani dialogy a nabídky s vlastní elevation.
  shadows: Array(25).fill('none') as Shadows,
  typography: {
    fontFamily: fonts.sans,
    fontSize: 14,
    h1: { fontSize: '1.875rem', fontWeight: 600, lineHeight: 1.2, letterSpacing: '-0.015em' },
    h2: { fontSize: '1.0625rem', fontWeight: 600, lineHeight: 1.4, letterSpacing: '-0.005em' },
    h3: { fontSize: '0.875rem', fontWeight: 600, lineHeight: 1.4, letterSpacing: 0 },
    body1: { fontSize: '0.875rem', lineHeight: 1.5 },
    body2: { fontSize: '0.8125rem', lineHeight: 1.5 },
    button: { fontSize: '0.875rem', fontWeight: 500, textTransform: 'none', letterSpacing: '0.005em' },
    overline: labelStyle,
    caption: { fontSize: '0.75rem', color: colors.inkMuted },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        // Celé UI je v rem, na velkém monitoru se zvětší najednou.
        html: {
          fontSize: '106.25%',
          '@media (min-width: 1920px)': { fontSize: '112.5%' },
          '@media (min-width: 2400px)': { fontSize: '118.75%' },
        },
        // Archivo má v malých velikostech těsné mezery mezi slovy.
        body: { fontVariantNumeric: 'tabular-nums', letterSpacing: '0.005em', wordSpacing: '0.08em' },
        'a:focus-visible': focusRing,
        '::selection': { backgroundColor: colors.signal, color: colors.ink },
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
          borderRadius: 0,
          padding: '6px 16px',
          fontWeight: 600,
          wordSpacing: '0.08em',
          minWidth: 0,
          boxShadow: 'none',
          variants: [
            {
              props: { variant: 'contained', color: 'primary' },
              style: { '&:hover': { backgroundColor: colors.signal, color: colors.ink } },
            },
            // Šedá výplň rule by s textem inkMuted měla kontrast 3,8:1, obrys na papíře má 5:1.
            {
              props: { variant: 'contained' },
              style: {
                '&.Mui-disabled': {
                  backgroundColor: 'transparent',
                  color: colors.inkMuted,
                  border: rule,
                  padding: '5px 15px',
                },
              },
            },
          ],
        },
        outlined: {
          borderColor: 'currentColor',
          backgroundColor: colors.surface,
          '&:hover': { borderColor: 'currentColor', backgroundColor: hover },
        },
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
            borderColor: colors.ink,
            borderWidth: 2,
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
          fontSize: '0.8125rem',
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
    MuiFormHelperText: { styleOverrides: { root: { marginLeft: 0, fontSize: '0.75rem' } } },
    MuiTableContainer: {
      styleOverrides: { root: { backgroundColor: colors.surface, border: rule } },
    },
    MuiTableCell: {
      styleOverrides: {
        root: { borderBottom: rule, padding: '10px 14px', fontSize: '0.8125rem', lineHeight: 1.45 },
        head: {
          ...labelStyle,
          color: colors.ink,
          backgroundColor: colors.paper,
          borderBottom: `1px solid ${colors.ink}`,
          paddingTop: 10,
          paddingBottom: 8,
        },
      },
    },
    MuiTableRow: {
      styleOverrides: { root: { '&.MuiTableRow-hover:hover': { backgroundColor: hover } } },
    },
    MuiDialog: {
      styleOverrides: {
        paper: { borderRadius: 0, border: `1px solid ${colors.ink}`, borderTop: `4px solid ${colors.ink}`, backgroundColor: colors.surface },
      },
    },
    MuiBackdrop: {
      styleOverrides: {
        root: { '&:not(.MuiBackdrop-invisible)': { backgroundColor: 'rgba(16, 20, 24, 0.45)' } },
      },
    },
    MuiDialogTitle: {
      styleOverrides: { root: { fontSize: '1rem', fontWeight: 600, padding: '16px 20px 8px' } },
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
            borderRadius: 0,
            border: `1px solid ${tone}`,
            // Signal je výplň s textem ink, ostatní štítky jen obrys.
            backgroundColor: ownerState.color === 'warning' ? colors.signal : 'transparent',
            color: ownerState.color === 'warning' ? colors.ink : tone,
            fontWeight: 600,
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
          borderRadius: 0,
          border: rule,
          borderLeft: `4px solid ${theme.palette[ownerState.severity ?? 'success'].main}`,
          backgroundColor: colors.surface,
          color: colors.ink,
          padding: '8px 12px',
          fontSize: '0.875rem',
        }),
        message: { padding: 0 },
        action: { paddingTop: 0 },
      },
    },
    MuiAlertTitle: {
      styleOverrides: { root: { fontSize: '0.875rem', fontWeight: 600, margin: '0 0 2px' } },
    },
    MuiLinearProgress: {
      styleOverrides: {
        root: { height: 4, borderRadius: 0, backgroundColor: colors.rule },
        bar: { borderRadius: 0, backgroundColor: colors.ink },
      },
    },
    MuiPopover: { styleOverrides: { paper: { border: rule } } },
    MuiMenu: { styleOverrides: { paper: { border: rule } } },
    MuiTooltip: {
      styleOverrides: {
        tooltip: {
          backgroundColor: colors.ink,
          color: colors.paper,
          borderRadius: 0,
          fontSize: '0.75rem',
        },
      },
    },
    MuiLink: {
      defaultProps: { underline: 'hover', color: 'inherit' },
    },
  },
});
