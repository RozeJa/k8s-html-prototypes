import { useId, useState, type DragEvent, type RefObject } from 'react';
import { Box, Typography } from '@mui/material';
import { formatSize } from '../format';
import { colors, fonts } from '../theme';

const visuallyHidden = {
  position: 'absolute',
  width: 1,
  height: 1,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
} as const;

/**
 * Výběr `.zip` přetažením i dialogem. Soubor drží volající, protože přetažený soubor do
 * `input.files` dát nejde. Přes `inputRef` volající vyprázdní i vstup (FR-07).
 */
export function ArchivePicker({
  file,
  onChange,
  inputRef,
  maxBytes,
  disabled,
}: {
  file: File | null;
  onChange: (file: File | null) => void;
  inputRef: RefObject<HTMLInputElement | null>;
  maxBytes?: number;
  disabled?: boolean;
}) {
  const id = useId();
  const [dragging, setDragging] = useState(false);

  const allowDrop = (event: DragEvent) => {
    if (disabled) return;
    event.preventDefault();
    setDragging(true);
  };
  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    const dropped = event.dataTransfer.files[0];
    if (disabled || !dropped) return;
    // Starý výběr z dialogu by ve vstupu zůstal viset vedle přetaženého souboru.
    if (inputRef.current) inputRef.current.value = '';
    onChange(dropped);
  };

  return (
    <div>
      <Box
        component="label"
        htmlFor={id}
        sx={{ display: 'block', mb: 0.5, fontSize: 13, fontWeight: 500 }}
      >
        Archiv
      </Box>
      <Box
        component="label"
        htmlFor={id}
        onDragOver={allowDrop}
        onDragEnter={allowDrop}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        sx={{
          position: 'relative',
          display: 'flex',
          alignItems: 'baseline',
          flexWrap: 'wrap',
          columnGap: 1.5,
          minHeight: 72,
          px: 2,
          py: 2.5,
          boxSizing: 'border-box',
          border: `1px dashed ${dragging ? colors.signal : colors.inkMuted}`,
          borderRadius: '2px',
          bgcolor: dragging ? colors.paper : colors.surface,
          cursor: disabled ? 'default' : 'pointer',
          color: disabled ? colors.inkMuted : colors.ink,
          '&:hover': disabled ? undefined : { borderColor: colors.ink },
          '&:has(input:focus-visible)': { outline: `2px solid ${colors.signal}`, outlineOffset: 2 },
        }}
      >
        <Box
          component="input"
          ref={inputRef}
          id={id}
          type="file"
          accept=".zip,application/zip"
          disabled={disabled}
          onChange={(event) => onChange(event.currentTarget.files?.[0] ?? null)}
          sx={visuallyHidden}
        />
        {file ? (
          <>
            <Box
              component="span"
              sx={{ fontFamily: fonts.mono, fontWeight: 500, overflowWrap: 'anywhere' }}
            >
              {file.name}
            </Box>
            <Box
              component="span"
              sx={{ fontFamily: fonts.mono, fontSize: 13, color: colors.inkMuted }}
            >
              {formatSize(file.size)}
            </Box>
            <Typography variant="caption" sx={{ ml: 'auto' }}>
              jiný soubor přetáhněte nebo klikněte
            </Typography>
          </>
        ) : (
          <>
            <span>Přetáhněte .zip nebo vyberte soubor</span>
            {maxBytes !== undefined && (
              <Typography variant="caption" sx={{ ml: 'auto' }}>
                nejvýš {formatSize(maxBytes)}
              </Typography>
            )}
          </>
        )}
      </Box>
    </div>
  );
}
