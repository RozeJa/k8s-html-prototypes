import { useEffect, useState } from 'react';
import { Alert, Box, LinearProgress, Stack, Typography } from '@mui/material';
import type { UploadProgress } from '../api/client';
import type { Action, DeployResult, Step } from '../api/types';
import { formatDuration, formatSize } from '../format';
import { ExternalLink } from '../layout/ExternalLink';
import { colors, fonts } from '../theme';

export interface DeployProgressProps {
  /** Výsledek z API. Dokud chybí, nasazení probíhá a běží čas od připojení komponenty. */
  result?: DeployResult;
  /** Odeslané a celkové bajty archivu. Bez nich je linka průběhu neurčitá. */
  upload?: UploadProgress;
}

const rule = `1px solid ${colors.rule}`;

/**
 * Průběh a výsledek nasazení (T5 kap. 7). Čas běží od připojení, nový pokus potřebuje nový `key`.
 * Linka nahoře: během nasazení `signal`, po dokončení barva výsledku.
 */
export function DeployProgress({ result, upload }: DeployProgressProps) {
  const elapsed = useElapsed(!result);
  const tone = result && (result.outcome === 'USPECH' ? colors.ok : colors.error);

  return (
    <Box
      component="section"
      aria-label="Průběh a výsledek nasazení"
      sx={{ bgcolor: colors.surface, border: rule, borderTop: 0 }}
    >
      {result ? <Box sx={{ height: 2, bgcolor: tone }} /> : <ProgressLine upload={upload} />}
      <Box sx={{ px: 2.5, pt: 1.5, pb: 2 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
          <Typography variant="overline">{result ? resultTitles[result.action] : 'Nasazení'}</Typography>
          <Box
            component="span"
            title="Čas od začátku"
            sx={{ fontFamily: fonts.mono, fontSize: '0.75rem', color: colors.inkMuted }}
          >
            {formatDuration(elapsed)}
          </Box>
        </Box>
        {/* Živá oblast drží jen větu a chybu, celý log kroků by čtečka četla zbytečně.
            Bez role="status", ta na stránce patří stavu načítání a potvrzení smazání. */}
        <Box aria-live="polite" aria-atomic="true">
          <Typography variant="h2" sx={{ color: tone }}>
            {result ? sentence(result) : 'Probíhá nasazení'}
          </Typography>
          {result?.error && <Typography sx={{ mt: 0.5 }}>{result.error}</Typography>}
        </Box>
        {result ? <Result result={result} /> : upload && <UploadState upload={upload} />}
      </Box>
    </Box>
  );
}

function useElapsed(running: boolean) {
  const [start] = useState(() => Date.now());
  const [now, setNow] = useState(start);
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    // Skutečná délka i tehdy, když prohlížeč intervaly na pozadí zpomalil.
    return () => {
      clearInterval(timer);
      setNow(Date.now());
    };
  }, [running]);
  return now - start;
}

const uploading = (upload: UploadProgress) => upload.total > 0 && upload.loaded < upload.total;

/** Po odeslání archivu backend ještě kontroluje a nasazuje, proto linka přejde na neurčitou. */
function ProgressLine({ upload }: { upload?: UploadProgress }) {
  return upload && uploading(upload) ? (
    <LinearProgress
      aria-label="Odesílání archivu"
      variant="determinate"
      value={(upload.loaded / upload.total) * 100}
    />
  ) : (
    <LinearProgress aria-label="Probíhá nasazení" />
  );
}

function UploadState({ upload }: { upload: UploadProgress }) {
  return (
    <Typography sx={{ mt: 0.5, fontSize: '0.75rem', color: colors.inkMuted, fontFamily: fonts.mono }}>
      {uploading(upload)
        ? `odesláno ${formatSize(upload.loaded)} z ${formatSize(upload.total)}`
        : `odesláno ${formatSize(upload.total)}, čeká se na výsledek`}
    </Typography>
  );
}

const resultTitles: Record<Action, string> = {
  NOVY_PROTOTYP: 'Výsledek nasazení',
  NOVA_VERZE: 'Výsledek nasazení',
  NAVRAT_VERZE: 'Výsledek návratu na verzi',
  SMAZANI: 'Výsledek smazání',
};

function sentence({ outcome, action, versionNumber }: DeployResult): string {
  if (outcome === 'USPECH') {
    switch (action) {
      case 'NOVY_PROTOTYP':
        return 'Nasazeno';
      case 'NOVA_VERZE':
        return `Nasazeno, verze ${versionNumber}`;
      case 'NAVRAT_VERZE':
        return `Aktuální je verze ${versionNumber}`;
      case 'SMAZANI':
        return 'Prototyp smazán';
    }
  }
  switch (action) {
    case 'NAVRAT_VERZE':
      return `Návrat na verzi ${versionNumber} se nezdařil`;
    case 'SMAZANI':
      return 'Smazání se nezdařilo';
    default:
      return 'Nasazení se nezdařilo';
  }
}

/** `https://demo.proto.localhost/` -> `demo.proto.localhost` */
const displayUrl = (url: string) => url.replace(/^https?:\/\//, '').replace(/\/$/, '');

function Result({ result }: { result: DeployResult }) {
  return (
    <>
      {result.url && (
        <Box sx={{ mt: 1 }}>
          <ExternalLink href={result.url}>{displayUrl(result.url)}</ExternalLink>
        </Box>
      )}
      {result.warnings.length > 0 && (
        <Stack spacing={1} sx={{ mt: 1.5 }}>
          {result.warnings.map((warning) => (
            <Alert key={warning} severity="warning">
              {warning}
            </Alert>
          ))}
        </Stack>
      )}
      <Typography variant="overline" component="h3" sx={{ display: 'block', mt: 2, mb: 0.5 }}>
        Kroky
      </Typography>
      <StepLog steps={result.steps} />
    </>
  );
}

/** Log kroků. `failedOnly` ukáže jen kroky s chybou, čísla zůstanou podle pořadí v celém logu. */
export function StepLog({
  steps,
  label = 'Kroky nasazení',
  failedOnly = false,
}: {
  steps: Step[];
  label?: string;
  failedOnly?: boolean;
}) {
  const rows = steps
    .map((step, i) => ({ step, number: i + 1 }))
    .filter(({ step }) => !failedOnly || step.status === 'CHYBA');
  return (
    <Box
      component="ol"
      aria-label={label}
      sx={{ m: 0, p: 0, listStyle: 'none', fontFamily: fonts.mono, fontSize: '0.8125rem', borderTop: rule }}
    >
      {rows.map(({ step, number }) => (
        <Box
          component="li"
          key={number}
          sx={{
            display: 'grid',
            gridTemplateColumns: '2ch 5ch minmax(0, 1fr)',
            columnGap: 1.5,
            py: 0.5,
            borderBottom: rule,
            lineHeight: 1.5,
          }}
        >
          <Box component="span" sx={{ color: colors.inkMuted }}>
            {String(number).padStart(2, '0')}
          </Box>
          <Box
            component="span"
            sx={{ fontWeight: 500, color: step.status === 'OK' ? colors.ok : colors.error }}
          >
            {step.status === 'OK' ? 'ok' : 'chyba'}
          </Box>
          <span>{step.name}</span>
          {step.detail && (
            <Box
              component="span"
              sx={{ gridColumn: 3, fontSize: '0.75rem', color: colors.inkMuted, overflowWrap: 'anywhere' }}
            >
              {step.detail}
            </Box>
          )}
        </Box>
      ))}
    </Box>
  );
}
