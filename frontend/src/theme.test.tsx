import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient } from '@tanstack/react-query';
import { Alert, Button, Chip, Dialog, DialogContent, LinearProgress, Paper, TextField } from '@mui/material';
import type { ReactNode } from 'react';
import { AppProviders } from './AppProviders';

// Hodnoty z docs/design.md. Hlídají, že z tématu nezůstal výchozí vzhled MUI (seznam Zakázáno).
const paper = 'rgb(236, 239, 241)';
const ink = 'rgb(16, 20, 24)';
const error = 'rgb(194, 38, 27)';
const ok = 'rgb(23, 112, 63)';
const signal = 'rgb(255, 210, 31)';
const rule = 'rgb(210, 216, 222)';
const surface = 'rgb(255, 255, 255)';
const transparent = 'rgba(0, 0, 0, 0)';

/** Kontrastní poměr podle WCAG 2 pro barvy `rgb(r, g, b)`. */
function contrast(a: string, b: string) {
  const luminance = (color: string) => {
    const [r, g, b] = color.match(/\d+/g)!.slice(0, 3).map((c) => {
      const s = Number(c) / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

function renderThemed(ui: ReactNode) {
  return render(<AppProviders queryClient={new QueryClient()}>{ui}</AppProviders>);
}

const style = (element: Element) => getComputedStyle(element);

describe('téma podle docs/design.md', () => {
  it('stránka je papír a inkoust v Archivo', () => {
    renderThemed(null);
    const body = style(document.body);

    expect(body.backgroundColor).toBe(paper);
    expect(body.color).toBe(ink);
    expect(body.fontFamily).toMatch(/^"?Archivo"?/);
    expect(body.fontFamily).not.toMatch(/Inter|Roboto/);
  });

  it('primární tlačítko je plné ink s textem paper, ostré rohy, bez stínu', () => {
    renderThemed(<Button variant="contained">Nahrát</Button>);
    const button = style(screen.getByRole('button', { name: 'Nahrát' }));

    expect(button.backgroundColor).toBe(ink);
    expect(button.color).toBe(paper);
    expect(button.borderRadius).toBe('0px');
    expect(button.boxShadow).toBe('none');
  });

  it('destruktivní tlačítko má barvu error', () => {
    renderThemed(
      <Button variant="outlined" color="error">
        Smazat prototyp
      </Button>,
    );

    expect(style(screen.getByRole('button', { name: 'Smazat prototyp' })).color).toBe(error);
  });

  it('plochy nemají stín (elevation 0)', () => {
    renderThemed(<Paper>Obsah</Paper>);

    expect(style(screen.getByText('Obsah')).boxShadow).toBe('none');
  });

  it('dialog nemá stín a má ostré rohy', () => {
    renderThemed(
      <Dialog open>
        <DialogContent>Smazat?</DialogContent>
      </Dialog>,
    );
    const dialog = style(screen.getByRole('dialog'));

    expect(dialog.boxShadow).toBe('none');
    expect(dialog.borderRadius).toBe('0px');
  });

  it('textové pole má ostré rohy', () => {
    renderThemed(<TextField label="Popis změny" />);

    expect(style(screen.getByRole('textbox', { name: 'Popis změny' }).parentElement!).borderRadius).toBe('0px');
  });

  it('neaktivní plné tlačítko má text s kontrastem aspoň 4,5:1', () => {
    renderThemed(
      <Button variant="contained" disabled>
        Nahrát
      </Button>,
    );
    const button = style(screen.getByRole('button', { name: 'Nahrát' }));
    // Průhledné pozadí znamená papír stránky.
    const background = button.backgroundColor === transparent ? paper : button.backgroundColor;

    expect(contrast(button.color, background)).toBeGreaterThanOrEqual(4.5);
  });

  it('štítek AKTUÁLNÍ je malý velkými písmeny, výplň signal s textem ink, ostré rohy', () => {
    renderThemed(<Chip label="Aktuální" color="warning" />);
    const chip = style(screen.getByText('Aktuální').parentElement!);

    // 0.6875rem při kořenu 17px (106,25 %).
    expect(chip.fontSize).toBe('11.6875px');
    expect(chip.textTransform).toBe('uppercase');
    expect(chip.backgroundColor).toBe(signal);
    expect(chip.borderRadius).toBe('0px');
    expect(contrast(chip.color, signal)).toBeGreaterThanOrEqual(4.5);
  });

  it.each([
    ['error', error],
    ['success', ok],
  ] as const)('hláška %s nemá pastelové pozadí ani ikonu, barvu nese linka vlevo', (severity, color) => {
    renderThemed(<Alert severity={severity}>Odhlášení se nezdařilo.</Alert>);
    const alert = screen.getByRole('alert');
    const css = style(alert);

    expect([surface, transparent]).toContain(css.backgroundColor);
    expect(css.borderLeftColor).toBe(color);
    expect(css.borderLeftWidth).toBe('4px');
    expect(css.borderRadius).toBe('0px');
    expect(css.color).toBe(ink);
    expect(alert.querySelector('svg')).toBeNull();
  });

  it('průběh je linka 4px ink na světlé stopě rule', () => {
    renderThemed(<LinearProgress variant="determinate" value={40} aria-label="Nahrávání" />);
    const track = screen.getByRole('progressbar', { name: 'Nahrávání' });
    const bar = track.querySelector('.MuiLinearProgress-bar')!;

    expect(style(track).height).toBe('4px');
    expect(style(track).backgroundColor).toBe(rule);
    expect(style(track).borderRadius).toBe('0px');
    expect(style(bar).backgroundColor).toBe(ink);
  });
});
