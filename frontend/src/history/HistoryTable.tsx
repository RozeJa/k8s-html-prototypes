import { Table, TableBody, TableCell, TableContainer, TableHead, TableRow } from '@mui/material';
import type { HistoryEntry } from '../api/types';
import { formatDateTime } from '../format';
import { actionLabels, outcomeLabels } from '../labels';
import { colors, fitColumn, fonts, monoCell } from '../theme';

/**
 * Záznamy historie nasazení v pořadí z API. Tabulku pojmenuje nadpis `labelledBy`.
 * `showSubdomain` pro historii přes všechny prototypy, detail ho nepotřebuje.
 */
export function HistoryTable({
  entries,
  labelledBy,
  showSubdomain = false,
}: {
  entries: HistoryEntry[];
  labelledBy: string;
  showSubdomain?: boolean;
}) {
  return (
    <TableContainer>
      <Table aria-labelledby={labelledBy}>
        <TableHead>
          <TableRow>
            <TableCell sx={fitColumn}>Čas</TableCell>
            <TableCell sx={fitColumn}>Uživatel</TableCell>
            {showSubdomain && <TableCell>Subdoména</TableCell>}
            <TableCell sx={fitColumn}>Akce</TableCell>
            <TableCell sx={fitColumn}>Verze</TableCell>
            <TableCell sx={fitColumn}>Výsledek</TableCell>
            <TableCell>Chyba</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {entries.map((entry) => (
            <TableRow key={entry.id}>
              <TableCell sx={monoCell}>{formatDateTime(entry.time)}</TableCell>
              <TableCell sx={monoCell}>{entry.user}</TableCell>
              {showSubdomain && (
                // Prostý text, ne odkaz: smazaný prototyp už nemá kam vést.
                <TableCell sx={{ fontFamily: fonts.mono, overflowWrap: 'anywhere' }}>
                  {entry.subdomain}
                </TableCell>
              )}
              <TableCell sx={{ whiteSpace: 'nowrap' }}>{actionLabels[entry.action]}</TableCell>
              <TableCell sx={monoCell}>
                {entry.versionNumber !== null && `v${entry.versionNumber}`}
              </TableCell>
              <TableCell
                sx={{
                  whiteSpace: 'nowrap',
                  fontWeight: 500,
                  color: entry.outcome === 'USPECH' ? colors.ok : colors.error,
                }}
              >
                {outcomeLabels[entry.outcome]}
              </TableCell>
              <TableCell sx={{ overflowWrap: 'anywhere' }}>{entry.error}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
