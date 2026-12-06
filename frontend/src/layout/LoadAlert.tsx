import { Alert } from '@mui/material';
import { errorText } from '../api/client';

/**
 * Chyba dotazu. Se starými daty jen upozorní, že nejsou čerstvá, data zůstanou zobrazená.
 * `subject` je podmět věty, např. „Seznam prototypů“.
 */
export function LoadAlert({
  subject,
  error,
  stale,
}: {
  subject: string;
  error: unknown;
  stale: boolean;
}) {
  return (
    <Alert severity="error" sx={{ mb: 2 }}>
      {stale
        ? `${subject} se nepodařilo obnovit, zobrazené údaje nemusí být aktuální. `
        : `${subject} se nepodařilo načíst. `}
      {errorText(error)}
    </Alert>
  );
}
