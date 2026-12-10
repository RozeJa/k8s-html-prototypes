import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  Link,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link as RouterLink, useNavigate, useParams } from 'react-router';
import { ApiError, apiDelete, apiPost, errorText } from '../api/client';
import { useConfig, usePrototype } from '../api/queries';
import type {
  DeployResult,
  PrototypeDetail,
  PrototypeListItem,
  SetCurrentVersionRequest,
  Version,
} from '../api/types';
import { DeployProgress } from '../deploy/DeployProgress';
import { SimulateChoice, type SimulateValue } from '../deploy/SimulateChoice';
import { formatDateTime, formatSize } from '../format';
import { HistoryTable } from '../history/HistoryTable';
import { ExternalLink } from '../layout/ExternalLink';
import { LoadAlert } from '../layout/LoadAlert';
import { PageTitle } from '../layout/PageTitle';
import { colors, fitColumn, focusRing, fonts, monoCell } from '../theme';
import type { DeletedState } from './PrototypeListPage';

/** Šířka průběhu a výsledku, stejná jako sloupec formuláře nahrání. */
const COLUMN = 640;

const mono = { fontFamily: fonts.mono } as const;

type Change =
  | { action: 'NAVRAT_VERZE'; versionNumber: number; simulate: SimulateValue }
  | { action: 'SMAZANI'; simulate: SimulateValue };

export function PrototypeDetailPage() {
  const id = useParams().id!;
  const prototype = usePrototype(id);

  if (!prototype.data) {
    return (
      <>
        <PageTitle>Prototyp</PageTitle>
        {prototype.isPending && (
          <Typography role="status" sx={{ color: colors.inkMuted }}>
            Načítání…
          </Typography>
        )}
        {prototype.isError && <DetailLoadError error={prototype.error} />}
      </>
    );
  }
  return (
    <LoadedDetail
      detail={prototype.data}
      refreshError={prototype.isError ? prototype.error : undefined}
    />
  );
}

function DetailLoadError({ error }: { error: unknown }) {
  const notFound = error instanceof ApiError && error.status === 404;
  return (
    <>
      {/* 404 je odpověď, ne porucha: hláška backendu („Prototyp neexistuje.“) stačí sama. */}
      {notFound ? (
        <Alert severity="error" sx={{ mb: 2 }}>
          {errorText(error)}
        </Alert>
      ) : (
        <LoadAlert subject="Prototyp" error={error} stale={false} />
      )}
      <Link component={RouterLink} to="/" underline="always">
        Zpět na seznam prototypů
      </Link>
    </>
  );
}

function LoadedDetail({ detail, refreshError }: { detail: PrototypeDetail; refreshError?: Error }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const demoFaults = useConfig().data?.demoFaults ?? false;
  const [rollbackSimulate, setRollbackSimulate] = useState<SimulateValue>('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const versionsId = useId();
  const historyId = useId();
  const resultRef = useRef<HTMLDivElement>(null);
  const path = `/api/prototypes/${encodeURIComponent(detail.id)}`;
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['prototypes'] });

  const change = useMutation({
    mutationFn: ({ simulate, ...request }: Change) => {
      const fault = simulate ? { simulate } : {};
      if (request.action === 'NAVRAT_VERZE') {
        const body: SetCurrentVersionRequest = { versionNumber: request.versionNumber, ...fault };
        return apiPost<DeployResult>(`${path}/current-version`, body);
      }
      // Bez simulace bez těla (Q-F04-2).
      return apiDelete<DeployResult>(path, simulate ? fault : undefined);
    },
    // Akce zůstanou neaktivní, dokud nedorazí čerstvá data, aby nešlo kliknout na zastaralý řádek.
    onSuccess: async (result) => {
      // Simulace platí jen pro akci, která proběhla, další klik už ji opakovat nemá.
      setRollbackSimulate('');
      if (result.action !== 'SMAZANI' || result.outcome !== 'USPECH') return refresh();
      // Seznam bez smazaného hned, ne až po novém načtení.
      queryClient.setQueryData<PrototypeListItem[]>(['prototypes'], (list) =>
        list?.filter((p) => p.id !== detail.id),
      );
      const state: DeletedState = {
        deleted: result.subdomain,
        warnings: result.warnings,
        steps: result.steps,
      };
      await navigate('/', { state });
      queryClient.removeQueries({ queryKey: ['prototypes', detail.id], exact: true });
      return queryClient.invalidateQueries({ queryKey: ['prototypes'], exact: true });
    },
    // 409 nebo 404 znamená, že stránka ukazuje zastaralý stav; 500 mohl stav změnit napůl.
    onError: refresh,
  });
  const pending = change.isPending;

  // Stisknuté tlačítko je během akce neaktivní nebo zmizí, fokus by spadl na body.
  useEffect(() => {
    if (change.submittedAt) resultRef.current?.focus();
  }, [change.submittedAt]);

  return (
    <>
      <PageTitle
        action={
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button
              component={RouterLink}
              to={`/prototypy/${detail.id}/nova-verze`}
              variant="contained"
            >
              Nahrát novou verzi
            </Button>
            <Button
              variant="outlined"
              color="error"
              disabled={pending}
              onClick={() => setConfirmDelete(true)}
            >
              Smazat prototyp
            </Button>
          </Box>
        }
        subtitle={
          <>
            Založil{' '}
            <Box component="span" sx={mono}>
              {detail.createdBy}
            </Box>
            ,{' '}
            <Box component="span" sx={mono}>
              {formatDateTime(detail.createdAt)}
            </Box>
          </>
        }
      >
        <ExternalLink href={detail.url}>{detail.subdomain}</ExternalLink>
      </PageTitle>

      {refreshError && <LoadAlert subject="Údaje prototypu" error={refreshError} stale />}

      {(pending || change.data || change.isError) && (
        <Box
          ref={resultRef}
          tabIndex={-1}
          sx={{ maxWidth: COLUMN, mb: 4, '&:focus-visible': focusRing }}
        >
          {change.isError ? (
            <Alert severity="error">
              {failedSentence(change.variables)} {errorText(change.error)}
            </Alert>
          ) : (
            <DeployProgress key={change.submittedAt} result={change.data} />
          )}
        </Box>
      )}

      <Section title="Verze" id={versionsId}>
        {demoFaults && (
          <Box sx={{ maxWidth: COLUMN, mb: 1.5 }}>
            <SimulateChoice
              options={['NEDOSTUPNOST', 'CHYBA_ZAPISU']}
              value={rollbackSimulate}
              onChange={setRollbackSimulate}
              disabled={pending}
            />
          </Box>
        )}
        {detail.versions.length > 0 ? (
          <VersionTable
            versions={detail.versions}
            labelledBy={versionsId}
            disabled={pending}
            onSetCurrent={(versionNumber) =>
              change.mutate({ action: 'NAVRAT_VERZE', versionNumber, simulate: rollbackSimulate })
            }
          />
        ) : (
          <Typography>Prototyp zatím nemá žádnou verzi.</Typography>
        )}
      </Section>

      <Section title="Historie" id={historyId}>
        <HistoryTable entries={detail.history} labelledBy={historyId} />
      </Section>

      <DeleteDialog
        open={confirmDelete}
        subdomain={detail.subdomain}
        demoFaults={demoFaults}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={(simulate) => {
          setConfirmDelete(false);
          change.mutate({ action: 'SMAZANI', simulate });
        }}
      />
    </>
  );
}

/** Úvod hlášky, když požadavek akce selhal dřív, než backend vrátil výsledek. */
function failedSentence(change: Change): string {
  return change.action === 'NAVRAT_VERZE'
    ? `Návrat na verzi ${change.versionNumber} se nezdařil.`
    : 'Smazání se nezdařilo.';
}

function Section({ title, id, children }: { title: string; id: string; children: ReactNode }) {
  return (
    <Box component="section" sx={{ mb: 4 }}>
      <Typography id={id} variant="overline" component="h2" sx={{ display: 'block', mb: 1 }}>
        {title}
      </Typography>
      {children}
    </Box>
  );
}

function VersionTable({
  versions,
  labelledBy,
  disabled,
  onSetCurrent,
}: {
  versions: Version[];
  labelledBy: string;
  disabled: boolean;
  onSetCurrent: (versionNumber: number) => void;
}) {
  return (
    <TableContainer>
      <Table aria-labelledby={labelledBy}>
        <TableHead>
          <TableRow>
            <TableCell sx={fitColumn}>Verze</TableCell>
            <TableCell sx={fitColumn}>Nahrál</TableCell>
            <TableCell sx={fitColumn}>Nahráno</TableCell>
            <TableCell>Popis</TableCell>
            <TableCell sx={{ ...fitColumn, textAlign: 'right' }}>Velikost</TableCell>
            <TableCell sx={{ ...fitColumn, textAlign: 'right' }}>Soubory</TableCell>
            <TableCell sx={fitColumn} />
          </TableRow>
        </TableHead>
        <TableBody>
          {versions.map((version) => (
            <TableRow key={version.number}>
              <TableCell
                sx={{
                  ...monoCell,
                  // Pruh signal u aktuální verze. Sloučené okraje tabulky mají v buňce polovinu
                  // šířky pruhu, odsazení ji vyrovná, aby čísla verzí lícovala.
                  ...(version.current && {
                    borderLeft: `3px solid ${colors.signal}`,
                    pl: '10.5px',
                  }),
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <span>v{version.number}</span>
                  {version.current && <Chip label="Aktuální" color="warning" />}
                </Box>
              </TableCell>
              <TableCell sx={monoCell}>{version.uploadedBy}</TableCell>
              <TableCell sx={monoCell}>{formatDateTime(version.uploadedAt)}</TableCell>
              <TableCell sx={{ overflowWrap: 'anywhere' }}>{version.description}</TableCell>
              <TableCell sx={{ ...monoCell, textAlign: 'right' }}>
                {formatSize(version.sizeBytes)}
              </TableCell>
              <TableCell sx={{ ...monoCell, textAlign: 'right' }}>{version.fileCount}</TableCell>
              <TableCell sx={{ whiteSpace: 'nowrap', py: 0.5 }}>
                {/* UC-03 3a: aktuální verzi nastavit nejde. */}
                {!version.current && (
                  <Button
                    variant="outlined"
                    size="small"
                    disabled={disabled}
                    onClick={() => onSetCurrent(version.number)}
                    sx={{ py: '1px', px: 1, fontSize: '0.8125rem' }}
                  >
                    Nastavit jako aktuální
                  </Button>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

function DeleteDialog({
  open,
  subdomain,
  demoFaults,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  subdomain: string;
  demoFaults: boolean;
  onCancel: () => void;
  onConfirm: (simulate: SimulateValue) => void;
}) {
  const [simulate, setSimulate] = useState<SimulateValue>('');
  const textId = useId();

  return (
    <Dialog
      open={open}
      onClose={onCancel}
      aria-labelledby={textId}
      maxWidth="sm"
      // Stránka s průběhem je pro čtečky přístupná hned po potvrzení, ne až po doznění dialogu.
      closeAfterTransition={false}
      // Každé otevření začíná bez simulace.
      slotProps={{ transition: { onExited: () => setSimulate('') } }}
    >
      <DialogContent sx={{ pt: 2.5 }}>
        <Typography id={textId} sx={{ fontSize: '0.9375rem', fontWeight: 500, overflowWrap: 'anywhere' }}>
          Smazat prototyp{' '}
          <Box component="span" sx={mono}>
            {subdomain}
          </Box>{' '}
          včetně všech verzí? Subdoména se uvolní.
        </Typography>
        {demoFaults && (
          <Box sx={{ mt: 2 }}>
            <SimulateChoice options={['CHYBA_MAZANI']} value={simulate} onChange={setSimulate} />
          </Box>
        )}
      </DialogContent>
      <DialogActions>
        {/* Fokus na bezpečné volbě, Enter po otevření nic nesmaže. */}
        <Button variant="outlined" autoFocus onClick={onCancel}>
          Zrušit
        </Button>
        <Button variant="outlined" color="error" onClick={() => onConfirm(simulate)}>
          Smazat prototyp
        </Button>
      </DialogActions>
    </Dialog>
  );
}
