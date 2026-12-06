import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient } from '@tanstack/react-query';
import { Alert, Button, Chip, Dialog, DialogContent, LinearProgress, Paper, TextField } from '@mui/material';
import type { ReactNode } from 'react';
import { AppProviders } from './AppProviders';

// Hodnoty z docs/design.md. Hlídají, že z tématu nezůstal výchozí vzhled MUI (seznam Zakázáno).
const paper = 'rgb(243, 240, 232)';
const ink = 'rgb(22, 21, 15)';
const error = 'rgb(180, 35, 24)';
const ok = 'rgb(47, 107, 58)';
const signal = 'rgb(226, 83, 27)';
const rule = 'rgb(216, 211, 196)';
const surface = 'rgb(251, 250, 246)';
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
  it('stránka je papír a inkoust v IBM Plex Sans', () => {
    renderThemed(null);
    const body = style(document.body);

    expect(body.backgroundColor).toBe(paper);
    expect(body.color).toBe(ink);
    expect(body.fontFamily).toMatch(/^"?IBM Plex Sans"?/);
    expect(body.fontFamily).not.toMatch(/Inter|Roboto/);
  });

  it('primární tlačítko je plné ink s textem paper, zaoblení 2px, bez stínu', () => {
    renderThemed(<Button variant="contained">Nahrát</Button>);
    const button = style(screen.getByRole('button', { name: 'Nahrát' }));

    expect(button.backgroundColor).toBe(ink);
    expect(button.color).toBe(paper);
    expect(button.borderRadius).toBe('2px');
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

  it('dialog nemá stín a má zaoblení 2px', () => {
    renderThemed(
      <Dialog open>
        <DialogContent>Smazat?</DialogContent>
      </Dialog>,
    );
    const dialog = style(screen.getByRole('dialog'));

    expect(dialog.boxShadow).toBe('none');
    expect(dialog.borderRadius).toBe('2px');
  });

  it('textové pole má zaoblení 2px', () => {
    renderThemed(<TextField label="Popis změny" />);

    expect(style(screen.getByRole('textbox', { name: 'Popis změny' }).parentElement!).borderRadius).toBe('2px');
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

  it('štítek je 11px velkými písmeny, bez výplně a bez zaoblení 16px', () => {
    renderThemed(<Chip label="Aktuální" color="warning" />);
    const chip = style(screen.getByText('Aktuální').parentElement!);

    expect(chip.fontSize).toBe('11px');
    expect(chip.textTransform).toBe('uppercase');
    expect(chip.backgroundColor).toBe(transparent);
    expect(chip.borderRadius).toBe('2px');
    expect(chip.borderTopColor).toBe(signal);
    expect(contrast(chip.color, paper)).toBeGreaterThanOrEqual(4.5);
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
    expect(css.borderLeftWidth).toBe('3px');
    expect(css.borderRadius).toBe('2px');
    expect(css.color).toBe(ink);
    expect(alert.querySelector('svg')).toBeNull();
  });

  it('průběh je linka 2px signal na světlé stopě rule', () => {
    renderThemed(<LinearProgress variant="determinate" value={40} aria-label="Nahrávání" />);
    const track = screen.getByRole('progressbar', { name: 'Nahrávání' });
    const bar = track.querySelector('.MuiLinearProgress-bar')!;

    expect(style(track).height).toBe('2px');
    expect(style(track).backgroundColor).toBe(rule);
    expect(style(track).borderRadius).toBe('0px');
    expect(style(bar).backgroundColor).toBe(signal);
  });
});
