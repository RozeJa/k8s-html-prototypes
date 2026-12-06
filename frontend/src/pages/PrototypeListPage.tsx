import type { KeyboardEvent, MouseEvent } from 'react';
import {
  Alert,
  Box,
  Button,
  Link,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { Link as RouterLink, useNavigate } from 'react-router';
import { errorText } from '../api/client';
import { usePrototypes } from '../api/queries';
import type { PrototypeListItem } from '../api/types';
import { formatDateTime } from '../format';
import { PageTitle } from '../layout/PageTitle';
import { colors, fonts } from '../theme';

const mono = { fontFamily: fonts.mono, whiteSpace: 'nowrap' } as const;

export function PrototypeListPage() {
  const prototypes = usePrototypes();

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
      {prototypes.isError && (
        <Alert severity="error">
          Seznam prototypů se nepodařilo načíst. {errorText(prototypes.error)}
        </Alert>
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
            <TableCell sx={{ width: '1%' }}>Aktuální verze</TableCell>
            <TableCell sx={{ width: '1%' }}>Nahrál</TableCell>
            <TableCell sx={{ width: '1%' }}>Nahráno</TableCell>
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
  const onClick = (event: MouseEvent) => {
    if (!(event.target as Element).closest('a')) openDetail();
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
        <Link
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          sx={{ ...mono, fontWeight: 500 }}
        >
          {item.subdomain}
          {/* inline-block, aby podtržení odkazu nešlo pod šipku */}
          <Box
            component="span"
            aria-hidden
            sx={{ display: 'inline-block', ml: 0.5, color: colors.inkMuted }}
          >
            ↗
          </Box>
        </Link>
      </TableCell>
      <TableCell sx={version ? mono : { color: colors.inkMuted, whiteSpace: 'nowrap' }}>
        {version ? `v${version.number}` : 'bez verze'}
      </TableCell>
      <TableCell sx={mono}>{version?.uploadedBy}</TableCell>
      <TableCell sx={mono}>{version && formatDateTime(version.uploadedAt)}</TableCell>
    </TableRow>
  );
}
