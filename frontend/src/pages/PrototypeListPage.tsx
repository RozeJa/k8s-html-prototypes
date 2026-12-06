import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import {
  Alert,
  Box,
  Button,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router';
import { usePrototypes } from '../api/queries';
import type { PrototypeListItem, Step } from '../api/types';
import { StepLog } from '../deploy/DeployProgress';
import { formatDateTime } from '../format';
import { ExternalLink } from '../layout/ExternalLink';
import { LoadAlert } from '../layout/LoadAlert';
import { PageTitle } from '../layout/PageTitle';
import { colors, fitColumn, focusRing, fonts, monoCell } from '../theme';

/** Stav navigace z detailu po úspěšném smazání, s upozorněními a kroky výsledku (SVC-08). */
export interface DeletedState {
  deleted: string;
  warnings: string[];
  steps: Step[];
}

export function PrototypeListPage() {
  const prototypes = usePrototypes();
  const location = useLocation();
  const navigate = useNavigate();
  const [deleted] = useState(location.state as DeletedState | null);
  const deletedRef = useRef<HTMLDivElement>(null);

  // Fokus z detailu spadl na body a vložený status s textem čtečka často neohlásí.
  useEffect(() => deletedRef.current?.focus(), []);

  // Hláška patří jen k návratu ze smazání, po Zpět nebo obnovení stránky už ne.
  useEffect(() => {
    if (location.state) void navigate('.', { replace: true, state: null });
  }, [location.state, navigate]);

  return (
    <>
      <PageTitle
        action={
          <Button component={RouterLink} to="/prototypy/novy" variant="contained">
            Nový prototyp
          </Button>
        }
      >
        Prototypy
      </PageTitle>
      {prototypes.isPending && (
        <Typography role="status" sx={{ color: colors.inkMuted }}>
          Načítání…
        </Typography>
      )}
      {deleted && (
        <Stack spacing={1} sx={{ mb: 2 }}>
          <Alert
            severity="success"
            role="status"
            tabIndex={-1}
            ref={deletedRef}
            sx={{ '&:focus-visible': focusRing }}
          >
            Prototyp{' '}
            <Box component="span" sx={{ fontFamily: fonts.mono }}>
              {deleted.deleted}
            </Box>{' '}
            byl smazán.
          </Alert>
          {deleted.warnings.map((warning) => (
            <Alert key={warning} severity="warning">
              {warning}
            </Alert>
          ))}
          {deleted.steps.some((step) => step.status === 'CHYBA') && (
            <div>
              <Typography variant="overline" component="h2" sx={{ display: 'block', mb: 0.5 }}>
                Kroky s chybou
              </Typography>
              <StepLog steps={deleted.steps} label="Kroky s chybou" failedOnly />
            </div>
          )}
        </Stack>
      )}
      {prototypes.isError && (
        <LoadAlert subject="Seznam prototypů" error={prototypes.error} stale={!!prototypes.data} />
      )}
      {prototypes.data?.length === 0 && (
        <Typography>Zatím není nasazený žádný prototyp.</Typography>
      )}
      {!!prototypes.data?.length && <PrototypeTable items={prototypes.data} />}
    </>
  );
}

function PrototypeTable({ items }: { items: PrototypeListItem[] }) {
  return (
    <TableContainer>
      <Table>
        <TableHead>
          <TableRow sx={{ '& th': { whiteSpace: 'nowrap' } }}>
            <TableCell>Subdoména</TableCell>
            <TableCell sx={fitColumn}>Aktuální verze</TableCell>
            <TableCell sx={fitColumn}>Nahrál</TableCell>
            <TableCell sx={fitColumn}>Nahráno</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {items.map((item) => (
            <PrototypeRow key={item.id} item={item} />
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

function PrototypeRow({ item }: { item: PrototypeListItem }) {
  const navigate = useNavigate();
  const openDetail = () => void navigate(`/prototypy/${item.id}`);
  const version = item.currentVersion;

  // Odkaz na prototyp vede jinam než řádek, jeho klik ani Enter detail otevřít nesmí.
  // Klik po označení textu myší je kopírování, ne volba řádku.
  const onClick = (event: MouseEvent) => {
    if ((event.target as Element).closest('a') || window.getSelection()?.toString()) return;
    openDetail();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Enter' && event.target === event.currentTarget) openDetail();
  };

  return (
    <TableRow
      hover
      tabIndex={0}
      onClick={onClick}
      onKeyDown={onKeyDown}
      sx={{
        cursor: 'pointer',
        '&:focus-visible': { outline: `2px solid ${colors.signal}`, outlineOffset: -2 },
      }}
    >
      <TableCell>
        <ExternalLink href={item.url}>{item.subdomain}</ExternalLink>
      </TableCell>
      <TableCell sx={version ? monoCell : { color: colors.inkMuted, whiteSpace: 'nowrap' }}>
        {version ? `v${version.number}` : 'bez verze'}
      </TableCell>
      <TableCell sx={monoCell}>{version?.uploadedBy}</TableCell>
      <TableCell sx={monoCell}>{version && formatDateTime(version.uploadedAt)}</TableCell>
    </TableRow>
  );
}
