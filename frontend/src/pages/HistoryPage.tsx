import { useId, useState } from 'react';
import { Box, TextField, Typography } from '@mui/material';
import { useHistory, useHistorySubdomains } from '../api/queries';
import { plural } from '../format';
import { HistoryTable } from '../history/HistoryTable';
import {
  isInverted,
  isUnfinished,
  monthOf,
  periodQuery,
  recentMonths,
  type Period,
} from '../history/period';
import { LoadAlert } from '../layout/LoadAlert';
import { PageTitle } from '../layout/PageTitle';
import { colors } from '../theme';

/** Kolik měsíců nabízí rychlá volba, starší období jde zadat přes Od a Do. */
const MONTHS = 24;

/** Volba měsíce pro období, které žádnému měsíci neodpovídá. Vybrat ji nejde, jen ukazuje stav. */
const CUSTOM = 'custom';

const native = { select: { native: true } } as const;

export function HistoryPage() {
  const [months] = useState(() => recentMonths(new Date(), MONTHS));
  const [period, setPeriod] = useState<Period>(months[0].period);
  // Poslední období bez rozepsaného roku; podle něj se ptá, aby při psaní roku zůstal výsledek.
  const [queried, setQueried] = useState(period);
  const [subdomain, setSubdomain] = useState('');
  const inverted = !isUnfinished(period) && isInverted(period);
  const queriedInverted = isInverted(queried);
  const subdomains = useHistorySubdomains();
  const history = useHistory(
    { subdomain: subdomain || undefined, ...periodQuery(queried) },
    !queriedInverted,
  );
  const titleId = useId();
  const invertedId = useId();

  const changePeriod = (next: Period) => {
    setPeriod(next);
    if (!isUnfinished(next)) setQueried(next);
  };

  const dateField = (label: string, bound: keyof Period) => (
    <TextField
      type="date"
      label={label}
      value={period[bound]}
      onChange={(event) => changePeriod({ ...period, [bound]: event.target.value })}
      error={inverted}
      slotProps={{
        htmlInput: {
          'aria-describedby': inverted ? invertedId : undefined,
          // Výběr v kalendáři prohlížeče nedovolí obrácené období.
          ...(bound === 'from'
            ? { max: period.to || undefined }
            : { min: period.from || undefined }),
        },
      }}
      sx={{ width: 160 }}
    />
  );

  return (
    <>
      <PageTitle id={titleId}>Historie nasazení</PageTitle>

      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, mb: inverted ? 1 : 3 }}>
        <TextField
          select
          label="Měsíc"
          value={monthOf(period, months)?.value ?? CUSTOM}
          onChange={(event) =>
            changePeriod(months.find((m) => m.value === event.target.value)!.period)
          }
          slotProps={native}
          sx={{ width: 180 }}
        >
          {months.map((month) => (
            <option key={month.value} value={month.value}>
              {month.label}
            </option>
          ))}
          <option value={CUSTOM} disabled>
            Vlastní období
          </option>
        </TextField>
        {dateField('Od', 'from')}
        {dateField('Do', 'to')}
        <TextField
          select
          label="Subdoména"
          value={subdomain}
          onChange={(event) => setSubdomain(event.target.value)}
          slotProps={native}
          sx={{ width: 260 }}
        >
          <option value="">Všechny</option>
          {subdomains.data?.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </TextField>
      </Box>
      {inverted && (
        <Typography id={invertedId} sx={{ mb: 3, fontSize: '0.75rem', color: colors.error }}>
          Začátek období je po jeho konci.
        </Typography>
      )}

      {subdomains.isError && (
        <LoadAlert subject="Seznam subdomén" error={subdomains.error} stale={false} />
      )}
      {!queriedInverted && <HistoryResult history={history} labelledBy={titleId} />}
    </>
  );
}

function HistoryResult({
  history,
  labelledBy,
}: {
  history: ReturnType<typeof useHistory>;
  labelledBy: string;
}) {
  const { data } = history;
  if (history.isPending) {
    return (
      <Typography role="status" sx={{ color: colors.inkMuted }}>
        Načítání…
      </Typography>
    );
  }
  return (
    <>
      {history.isError && (
        <LoadAlert subject="Historii nasazení" error={history.error} stale={!!data} />
      )}
      {data && (
        // Předchozí výsledek zůstane do příchodu nového, ztlumený, aby nevypadal jako odpověď.
        <Box
          aria-busy={history.isPlaceholderData}
          sx={{ opacity: history.isPlaceholderData ? 0.5 : 1 }}
        >
          <Summary {...data.summary} />
          {data.entries.length > 0 ? (
            <HistoryTable entries={data.entries} labelledBy={labelledBy} showSubdomain />
          ) : (
            <Typography>Ve zvoleném období nejsou žádné záznamy.</Typography>
          )}
        </Box>
      )}
    </>
  );
}

function Summary({ total, failed }: { total: number; failed: number }) {
  return (
    <Typography sx={{ mb: 1, fontWeight: 500 }}>
      {plural(total, 'změna', 'změny', 'změn')},{' '}
      <Box component="span" sx={{ color: failed > 0 ? colors.error : colors.inkMuted }}>
        {plural(failed, 'neúspěšná', 'neúspěšné', 'neúspěšných')}
      </Box>
    </Typography>
  );
}
