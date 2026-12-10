import { useId, useRef, useState, type FormEvent } from 'react';
import {
  Alert,
  Box,
  Button,
  FormHelperText,
  InputAdornment,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link as RouterLink } from 'react-router';
import { ApiError, apiUpload, errorText, type UploadProgress } from '../api/client';
import { useConfig } from '../api/queries';
import type { CheckFailedResponse, Config, DeployResult } from '../api/types';
import { colors, fonts } from '../theme';
import { ArchivePicker } from './ArchivePicker';
import { CheckErrorList } from './CheckErrorList';
import { DeployProgress } from './DeployProgress';
import { SimulateChoice, type SimulateValue } from './SimulateChoice';

/** Šířka sloupce formuláře i výsledku, log kroků se do ní vejde bez zalomení. */
const COLUMN = 640;

interface UploadFormProps {
  /** `POST` multipart endpoint, `/api/prototypes` nebo `/api/prototypes/:id/versions`. */
  endpoint: string;
  /** Host nové verze jen k zobrazení (AK-11). Bez něj formulář má pole subdomény. */
  fixedHost?: string;
}

/** Formulář nahrání archivu pro nový prototyp i novou verzi (UC-01, UC-02). */
export function UploadForm(props: UploadFormProps) {
  const config = useConfig();
  if (config.isPending)
    return (
      <Typography role="status" sx={{ color: colors.inkMuted }}>
        Načítání…
      </Typography>
    );
  if (config.isError)
    return <Alert severity="error">Formulář nelze zobrazit. {errorText(config.error)}</Alert>;
  return <LoadedUploadForm {...props} config={config.data} />;
}

const checkFailureOf = (error: unknown) => {
  const body =
    error instanceof ApiError && error.status === 422
      ? (error.body as Partial<CheckFailedResponse> | null)
      : null;
  return body?.errors ? { errors: body.errors, total: body.total } : undefined;
};

function LoadedUploadForm({ endpoint, fixedHost, config }: UploadFormProps & { config: Config }) {
  const queryClient = useQueryClient();
  const [subdomain, setSubdomain] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [description, setDescription] = useState('');
  const [simulate, setSimulate] = useState<SimulateValue>('');
  const [upload, setUpload] = useState<UploadProgress>();
  const [attempt, setAttempt] = useState(0);
  const fileInput = useRef<HTMLInputElement>(null);
  const counterId = useId();

  const deploy = useMutation({
    mutationFn: (form: FormData) => apiUpload<DeployResult>(endpoint, form, setUpload),
    onSuccess: () => {
      // Simulace platí jen pro nasazení, které proběhlo; po 422 se nic nenasadilo a zůstane.
      setSimulate('');
      return queryClient.invalidateQueries({ queryKey: ['prototypes'] });
    },
    onError: (error) => {
      if (!checkFailureOf(error)) return;
      // FR-07: subdoména a popis zůstanou, archiv se vybírá znovu.
      setFile(null);
      if (fileInput.current) fileInput.current.value = '';
    },
  });

  const pending = deploy.isPending;
  const result = deploy.data;
  const checkFailure = checkFailureOf(deploy.error);
  const subdomainInvalid = !!checkFailure?.errors.some((e) => e.rule.startsWith('S'));
  const canSubmit = !!file && (!!fixedHost || subdomain.trim() !== '') && !pending;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!canSubmit || !file) return;
    const form = new FormData();
    if (!fixedHost) {
      // Mezery z vložení ze schránky; pole ukáže, co skutečně odešlo.
      const trimmed = subdomain.trim();
      setSubdomain(trimmed);
      form.append('subdomain', trimmed);
    }
    if (description.trim()) form.append('description', description.trim());
    if (simulate) form.append('simulate', simulate);
    // Soubor poslední, backend tak má textová pole dřív než data archivu.
    form.append('archive', file);
    setUpload(undefined);
    setAttempt((n) => n + 1);
    deploy.mutate(form);
  };

  const max = config.maxDescriptionLength;

  return (
    <Stack spacing={3} sx={{ maxWidth: COLUMN }}>
      {result?.outcome !== 'USPECH' && (
        <Stack component="form" spacing={2.5} noValidate onSubmit={submit}>
          {fixedHost ? (
            <div>
              <Typography sx={{ mb: 0.5, fontSize: '0.8125rem', fontWeight: 500 }}>Subdoména</Typography>
              <Typography sx={{ fontFamily: fonts.mono, fontWeight: 500 }}>{fixedHost}</Typography>
            </div>
          ) : (
            <TextField
              label="Subdoména"
              value={subdomain}
              onChange={(event) => setSubdomain(event.target.value)}
              disabled={pending}
              error={subdomainInvalid}
              fullWidth
              slotProps={{
                // Text vstupu doprava, aby se zadaná subdoména napojila na pevnou příponu.
                htmlInput: {
                  autoComplete: 'off',
                  autoCapitalize: 'off',
                  spellCheck: false,
                  sx: { textAlign: 'right', fontFamily: fonts.mono, pr: 0 },
                },
                input: {
                  endAdornment: (
                    <InputAdornment
                      position="end"
                      disablePointerEvents
                      sx={{
                        ml: 0,
                        mr: '-4px',
                        fontFamily: fonts.mono,
                        color: colors.inkMuted,
                      }}
                    >
                      .{config.domain}
                    </InputAdornment>
                  ),
                },
              }}
            />
          )}

          <ArchivePicker
            file={file}
            onChange={setFile}
            inputRef={fileInput}
            maxBytes={config.maxArchiveBytes}
            disabled={pending}
          />

          <div>
            <TextField
              label="Popis změny"
              value={description}
              onChange={(event) => setDescription(event.target.value.slice(0, max))}
              disabled={pending}
              fullWidth
              multiline
              minRows={3}
              slotProps={{ htmlInput: { maxLength: max, 'aria-describedby': counterId } }}
            />
            <FormHelperText
              id={counterId}
              sx={{ textAlign: 'right', fontFamily: fonts.mono, color: colors.inkMuted }}
            >
              {description.length} / {max}
            </FormHelperText>
          </div>

          {config.demoFaults && (
            <SimulateChoice
              options={['NEDOSTUPNOST', 'CHYBA_ZAPISU']}
              value={simulate}
              onChange={setSimulate}
              disabled={pending}
            />
          )}

          <Box>
            <Button type="submit" variant="contained" disabled={!canSubmit}>
              Nasadit
            </Button>
          </Box>
        </Stack>
      )}

      {(pending || result) && <DeployProgress key={attempt} result={result} upload={upload} />}
      {checkFailure && <CheckErrorList {...checkFailure} />}
      {deploy.isError && !checkFailure && <Alert severity="error">{errorText(deploy.error)}</Alert>}
      {result?.outcome === 'USPECH' && (
        <Box>
          <Button component={RouterLink} to={`/prototypy/${result.prototypeId}`} variant="outlined">
            Detail prototypu
          </Button>
        </Box>
      )}
    </Stack>
  );
}
