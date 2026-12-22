import {
  useId,
  useRef,
  useState,
  type FC,
  type KeyboardEvent,
  type RefObject,
  type SVGProps
} from 'react'
import { GEMMA_MODEL, type AssistantModelCopy, type ModelSource } from '@shared/domain/assistant'
import { useAssistantModels } from '@/hooks/use-assistant'
import { useHasCursor } from '@/hooks/use-has-cursor'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { ModelDownloadProgress } from '@/components/model-download-progress'
import {
  paletteCloseButtonStyle,
  paletteGroupHeadingStyle,
  paletteGroupStyle,
  paletteHeaderStyle,
  paletteHintLabelStyle,
  paletteHintStyle,
  paletteHotkeyStyle,
  paletteIconStyle,
  paletteItemCaptionStyle,
  paletteItemStyle,
  paletteItemTitleStyle,
  paletteListStyle,
  paletteRootStyle
} from '@/components/palette-recipe'
import { Dialog } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import CloseIcon from '@/assets/icons/close.svg'
import SettingsIcon from '@/assets/icons/settings.svg'
import SystemIcon from '@/assets/icons/system.svg'
import LightIcon from '@/assets/icons/light.svg'
import DarkIcon from '@/assets/icons/dark.svg'
import DownloadIcon from '@/assets/icons/download.svg'
import TrashIcon from '@/assets/icons/trash.svg'
import NoteSparkleIcon from '@/assets/icons/note-sparkle.svg'

// ---------------------------------------------------------------------------
// The application's settings, opened from the gear at the foot of the
// sidebar, drawn in the command palette's shape and standing where it stands:
// the title where the palette's field is, then captioned groups of the
// palette's rows. The theme is one row holding its three icons; Gemma's row
// downloads it, cancels its download, or deletes a copy, picked as a palette
// row is, by the pointer or by the arrows and Enter. A note's own settings are
// its properties rail, not this.
// ---------------------------------------------------------------------------

export type ThemeChoice = 'light' | 'dark' | 'system'

export interface SettingsDialogProps {
  open: boolean
  onClose: () => void
  theme: ThemeChoice
  onThemeChange: (theme: ThemeChoice) => void
}

const THEME_OPTIONS: { value: ThemeChoice; label: string; Icon: FC<SVGProps<SVGSVGElement>> }[] = [
  { value: 'system', label: 'System', Icon: SystemIcon },
  { value: 'light', label: 'Light', Icon: LightIcon },
  { value: 'dark', label: 'Dark', Icon: DarkIcon }
]

/** Where a copy lives, as the person knows the place. */
const SOURCE_NAMES: Record<ModelSource, string> = {
  huggingface: 'Hugging Face cache',
  'lm-studio': 'LM Studio',
  ollama: 'Ollama',
  'llama.cpp': 'llama.cpp cache',
  'node-llama-cpp': 'node-llama-cpp'
}

const titleStyle = 'flex-1 min-w-0'
// A palette row that holds a control rather than being one: never washed.
const controlRowStyle = 'flex items-center w-full gap-2 h-8 px-2 text-style-body-sm text-ink-body'
// The icon buttons the glass holds everywhere, 2px apart as the rail's are, the
// theme in force pressed. Pulled out by a button's 4px pad, so its last glyph
// lands on the line the rows' captions end on.
const themeToolbarStyle = 'ml-auto -mr-1 flex items-center gap-0.5'
const listboxStyle = 'flex flex-col outline-none'
// A row that cannot be picked — Ollama's copy — at the hint's depth, never washed.
const disabledItemStyle =
  'flex items-center w-full gap-2 h-8 px-2 rounded-lg cursor-default text-style-body-sm text-ink-body/50'
// What stands under a row rather than in one — a download's bar, why something
// failed — starts where the row's words do: its 8px inset, the icon and the gap.
const underRowStyle = 'pl-9 pr-2 pt-1 pb-2'
const errorStyle = 'pl-9 pr-2 pb-2 text-style-caption text-ink-error'

function gigabytes(bytes: number): string {
  return `${(bytes / 1e9).toFixed(1)} GB`
}

export function SettingsDialog({ open, onClose, theme, onThemeChange }: SettingsDialogProps) {
  // The keys open on the theme in force: the close button, first in the panel,
  // gives way to the Esc hint a render after opening where there is a keyboard.
  const themeRef = useRef<HTMLButtonElement>(null)
  return (
    <Dialog
      open={open}
      onClose={onClose}
      align="palette"
      size="palette"
      material="glass"
      initialFocus={themeRef}
    >
      <SettingsPanel
        theme={theme}
        themeRef={themeRef}
        onThemeChange={onThemeChange}
        onClose={onClose}
      />
    </Dialog>
  )
}

function SettingsPanel({
  theme,
  themeRef,
  onThemeChange,
  onClose
}: Omit<SettingsDialogProps, 'open'> & { themeRef: RefObject<HTMLButtonElement | null> }) {
  // Key hints name keys; a device without a keyboard gets a close button instead.
  const hasCursor = useHasCursor()
  const ThemeIcon = THEME_OPTIONS.find((option) => option.value === theme)?.Icon ?? SystemIcon

  return (
    <div className={paletteRootStyle}>
      <div className={paletteHeaderStyle}>
        <SettingsIcon className={paletteIconStyle} aria-hidden />
        <Dialog.Title className={titleStyle}>Settings</Dialog.Title>
        {hasCursor ? (
          <div className={paletteHintStyle}>
            <kbd className={paletteHotkeyStyle}>Esc</kbd>
            <span className={paletteHintLabelStyle}>to exit</span>
          </div>
        ) : (
          <Button aria-label="Close settings" className={paletteCloseButtonStyle} onClick={onClose}>
            <CloseIcon />
          </Button>
        )}
      </div>

      <div className={paletteListStyle}>
        <div className={paletteGroupStyle}>
          <div className={paletteGroupHeadingStyle}>Appearance</div>
          <div className={controlRowStyle}>
            <ThemeIcon className={paletteIconStyle} aria-hidden />
            <span className={paletteItemTitleStyle}>Theme</span>
            <div role="toolbar" aria-label="Theme" className={themeToolbarStyle}>
              {THEME_OPTIONS.map(({ value, label, Icon }) => (
                <Button
                  key={value}
                  ref={theme === value ? themeRef : undefined}
                  aria-label={label}
                  aria-pressed={theme === value}
                  onClick={() => onThemeChange(value)}
                >
                  <Icon aria-hidden />
                </Button>
              ))}
            </div>
          </div>
        </div>
        <ModelGroup />
      </div>
    </div>
  )
}

/** One of the model group's rows that can be picked. */
interface ModelRow {
  value: string
  run: () => void
}

/**
 * The copies of Gemma on this computer, Newline's download or another app's;
 * with none, the row that downloads it. Its rows are a listbox read as the
 * palette's: the arrows move the highlight, Enter or a click takes it.
 */
function ModelGroup() {
  const { copies, status, error, remove, download, cancel } = useAssistantModels(true)
  const [confirming, setConfirming] = useState<AssistantModelCopy | null>(null)
  // Washed only while the keys are in the rows or the pointer is on one.
  const [highlight, setHighlight] = useState<string | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const id = useId()
  const headingId = `${id}-heading`

  if (!copies || !status) return null

  const missing = copies.length === 0 && status.state !== 'ready'
  const downloading = missing && status.state === 'downloading' ? status : null
  const failed = missing && status.state === 'error' ? status.message : null

  const rows: ModelRow[] = [
    ...(missing ? [{ value: 'download', run: downloading ? cancel : download }] : []),
    ...copies.flatMap((copy, index) =>
      copy.deletable ? [{ value: `copy:${index}`, run: () => setConfirming(copy) }] : []
    )
  ]
  const current = rows.find((row) => row.value === highlight) ?? null
  const rowId = (value: string) => `${id}-${value}`
  const rowProps = (value: string) => ({
    id: rowId(value),
    role: 'option',
    'aria-selected': current?.value === value,
    'data-selected': current?.value === value,
    className: paletteItemStyle,
    onPointerMove: () => {
      if (current?.value !== value) setHighlight(value)
    },
    onClick: () => rows.find((row) => row.value === value)?.run()
  })

  function move(to: (at: number) => number) {
    if (rows.length === 0) return
    const at = current ? rows.indexOf(current) : -1
    setHighlight(rows[(to(at) + rows.length) % rows.length].value)
  }

  function handleKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault()
        move((at) => at + 1)
        break
      case 'ArrowUp':
        e.preventDefault()
        move((at) => (at < 0 ? -1 : at - 1))
        break
      case 'Home':
        e.preventDefault()
        move(() => 0)
        break
      case 'End':
        e.preventDefault()
        move(() => -1)
        break
      case 'Enter':
        if (!current) return
        e.preventDefault()
        current.run()
        break
    }
  }

  return (
    <div className={paletteGroupStyle}>
      <div id={headingId} className={paletteGroupHeadingStyle}>
        Models
      </div>
      <div
        ref={listRef}
        role="listbox"
        aria-labelledby={headingId}
        aria-activedescendant={current ? rowId(current.value) : undefined}
        tabIndex={rows.length > 0 ? 0 : -1}
        className={listboxStyle}
        onKeyDown={handleKeyDown}
        onFocus={() => {
          if (!current && rows.length > 0) setHighlight(rows[0].value)
        }}
        onBlur={() => setHighlight(null)}
        onPointerLeave={() => {
          if (document.activeElement !== listRef.current) setHighlight(null)
        }}
      >
        {missing && (
          <div {...rowProps('download')}>
            {downloading ? (
              <CloseIcon className={paletteIconStyle} aria-hidden />
            ) : (
              <DownloadIcon className={paletteIconStyle} aria-hidden />
            )}
            <span className={paletteItemTitleStyle}>
              {downloading ? 'Cancel download' : `Download ${GEMMA_MODEL.label}`}
            </span>
            <span className={paletteItemCaptionStyle}>
              {downloading
                ? `${(downloading.receivedBytes / 1e9).toFixed(1)} of ${gigabytes(downloading.totalBytes)}`
                : gigabytes(GEMMA_MODEL.size)}
            </span>
          </div>
        )}
        {copies.map((copy, index) =>
          copy.deletable ? (
            <div key={copy.path} {...rowProps(`copy:${index}`)}>
              <TrashIcon className={paletteIconStyle} aria-hidden />
              <span className={paletteItemTitleStyle}>Delete {GEMMA_MODEL.label}</span>
              <span className={paletteItemCaptionStyle}>
                {gigabytes(copy.sizeBytes)} · {SOURCE_NAMES[copy.source]}
              </span>
            </div>
          ) : (
            <div
              key={copy.path}
              role="option"
              aria-selected={false}
              aria-disabled
              className={disabledItemStyle}
            >
              <NoteSparkleIcon className={paletteIconStyle} aria-hidden />
              <span className={paletteItemTitleStyle}>{GEMMA_MODEL.label}</span>
              <span className={paletteItemCaptionStyle}>
                {gigabytes(copy.sizeBytes)} · {SOURCE_NAMES[copy.source]} · Remove it with Ollama
              </span>
            </div>
          )
        )}
      </div>
      {downloading && (
        <div className={underRowStyle}>
          <ModelDownloadProgress
            receivedBytes={downloading.receivedBytes}
            totalBytes={downloading.totalBytes}
          />
        </div>
      )}
      {(failed ?? error) && (
        <p role="alert" className={errorStyle}>
          {failed ?? error}
        </p>
      )}

      <ConfirmDialog
        open={confirming !== null}
        title="Delete Model"
        message={
          confirming
            ? `You are about to delete ${GEMMA_MODEL.label} (${gigabytes(confirming.sizeBytes)}) from ${confirming.source === 'huggingface' ? 'the Hugging Face cache, which other apps may share' : SOURCE_NAMES[confirming.source]}. This cannot be undone.`
            : ''
        }
        confirmLabel="Delete"
        confirmIcon={TrashIcon}
        onConfirm={() => {
          if (confirming) void remove(confirming.path)
        }}
        onClose={() => setConfirming(null)}
      />
    </div>
  )
}
