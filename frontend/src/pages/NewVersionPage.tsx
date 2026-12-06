import { Alert, Typography } from '@mui/material';
import { useParams } from 'react-router';
import { errorText } from '../api/client';
import { usePrototype } from '../api/queries';
import { UploadForm } from '../deploy/UploadForm';
import { PageTitle } from '../layout/PageTitle';
import { colors } from '../theme';

export function NewVersionPage() {
  const id = useParams().id!;
  const prototype = usePrototype(id);

  return (
    <>
      <PageTitle>Nová verze</PageTitle>
      {prototype.isPending && (
        <Typography role="status" sx={{ color: colors.inkMuted }}>
          Načítání…
        </Typography>
      )}
      {prototype.isError && <Alert severity="error">{errorText(prototype.error)}</Alert>}
      {prototype.data && (
        <UploadForm
          endpoint={`/api/prototypes/${encodeURIComponent(id)}/versions`}
          fixedHost={new URL(prototype.data.url).host}
        />
      )}
    </>
  );
}
