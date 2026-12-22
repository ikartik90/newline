import { useEffect, useState, type ComponentType, type SVGProps } from 'react'
import { Command } from 'cmdk'
import { Dialog } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { useHasCursor } from '@/hooks/use-has-cursor'
import { useNoteSearch } from '@/hooks/use-note-search'
import { formatRelativeTime, noteDisplayTitle } from '@/utils/note-display'
import { shortcutLabel } from '@/utils/keyboard-shortcut'
import SearchIcon from '@/assets/icons/search.svg'
import CrossIcon from '@/assets/icons/close.svg'
import DraftIcon from '@/assets/icons/draft.svg'
import {
  paletteCloseButtonStyle as closeButtonStyle,
  paletteGroupHeadingStyle as groupHeadingStyle,
  paletteGroupStyle as groupStyle,
  paletteHeaderStyle as headerStyle,
  paletteHintLabelStyle as hintLabelStyle,
  paletteHintStyle as hintStyle,
  paletteHotkeyStyle as hotkeyStyle,
  paletteIconStyle as iconStyle,
  paletteItemCaptionStyle as itemTimeStyle,
  paletteItemHotkeyStyle as itemHotkeyStyle,
  paletteItemStyle as itemStyle,
  paletteItemTitleStyle as itemTitleStyle,
  paletteListStyle as listStyle,
  paletteListUncappedStyle as uncappedListStyle,
  paletteRootStyle as rootStyle
} from '@/components/palette-recipe'

// ---------------------------------------------------------------------------
// The command menu — ⌘K, then type. Ported from kartik.to's command palette,
// in the same panel the confirm dialog borrows: a 40px top row holding the
// field, then groups of menu rows.
//
// Every note is a row. On an empty field the most recent few; once something
// is typed, main's full-text search over titles, tags and text — which is why
// cmdk's own filter is off. cmdk still owns what a palette is (the roving
// highlight, Enter, the groups, the empty state); it just does not decide
// which notes answer, because a note is answered by words that are not in its
// row. The app's actions are matched here by name, the one place cmdk's
// filter would otherwise have been used.
//
// The highlight is the menu's rather than cmdk's own. cmdk puts it on the
// first row it has when the field changes — and the actions are there at once
// where the notes arrive over IPC a beat later, so left to itself it would sit
// on an action under a list of notes. Whenever the rows change, the highlight
// goes back to the first of them.
//
// The dialog's children mount only while it is open, so the field and the
// search start empty on every open with nothing to reset. On macOS 27 and
// later the same panel stands in a window of its own, on AppKit's glass
// (components/command-palette.tsx), remounted for every showing. Its classes
// are the palette's recipe (palette-recipe.ts), which Settings is drawn in too.
// ---------------------------------------------------------------------------

type Icon = ComponentType<SVGProps<SVGSVGElement>>

export interface CommandMenuAction {
  id: string
  label: string
  icon: Icon
  /** The bare key, written for the platform beside the label — `N` ⇒ `⌘N`. */
  shortcut?: string
  /** The heading it stands under; `Actions` when unnamed. */
  group?: string
  run: () => void
}

export interface CommandMenuProps {
  open: boolean
  onClose: () => void
  actions: CommandMenuAction[]
  onOpenNote: (note: Note) => void
}

/** How many notes an empty field offers — the ones you were just in. */
export const RECENT_LIMIT = 8

const inputStyle =
  'flex-1 min-w-0 bg-transparent border-none outline-none text-style-body-sm text-ink-body placeholder:text-ink-body/50'
const emptyStyle = 'px-3 py-6 text-style-body-sm text-ink-body/50 text-center'

export function CommandMenu({ open, onClose, actions, onOpenNote }: CommandMenuProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      align="palette"
      size="palette"
      material="frosted"
      aria-label="Command menu"
    >
      <CommandMenuPanel actions={actions} onOpenNote={onOpenNote} onClose={onClose} />
    </Dialog>
  )
}

/** The menu itself, in whatever holds it: the dialog, or the glass palette's window. */
export function CommandMenuPanel({
  actions,
  onOpenNote,
  onClose,
  autoFocus = false,
  uncapped = false,
  onNotesAnswered
}: Omit<CommandMenuProps, 'open'> & {
  /** Take the focus on mount, where no dialog hands it over. */
  autoFocus?: boolean
  /** Run the list as far as what holds it allows, rather than stopping it at 384px. */
  uncapped?: boolean
  /** Once main has first answered with the notes, so the rows are all there. */
  onNotesAnswered?: () => void
}) {
  const [query, setQuery] = useState('')
  // Key chips name keys; a device without a keyboard is shown none, and gets a
  // close button in the Esc chip's place.
  const hasCursor = useHasCursor()
  const found = useNoteSearch(query)
  const answered = found !== null
  const notes = found ?? []
  useEffect(() => {
    if (answered) onNotesAnswered?.()
  }, [answered, onNotesAnswered])
  const needle = query.trim().toLowerCase()
  const shown = needle ? notes : notes.slice(0, RECENT_LIMIT)
  const matching = needle
    ? actions.filter((action) => action.label.toLowerCase().includes(needle))
    : actions
  const groups = groupActions(matching)

  // The rows as they stand, and the highlight among them. Adjusted during the
  // render that changes the rows, so no frame shows the old highlight over the
  // new rows.
  const rowsKey = [
    ...shown.map((note) => `note:${note.id}`),
    ...groups.flatMap(([, members]) => members.map((a) => `action:${a.id}`))
  ]
  const first = rowsKey[0] ?? ''
  const [highlight, setHighlight] = useState({ rows: rowsKey.join('\n'), value: first })
  if (highlight.rows !== rowsKey.join('\n')) {
    setHighlight({ rows: rowsKey.join('\n'), value: first })
  }

  return (
    <Command
      shouldFilter={false}
      loop
      vimBindings={false}
      label="Command menu"
      className={rootStyle}
      value={highlight.value}
      onValueChange={(value) => setHighlight((current) => ({ ...current, value }))}
    >
      <div className={headerStyle}>
        <SearchIcon className={iconStyle} aria-hidden />
        <Command.Input
          value={query}
          onValueChange={setQuery}
          placeholder="Search notes or type a command…"
          className={inputStyle}
          autoFocus={autoFocus}
        />
        {hasCursor ? (
          <div className={hintStyle}>
            <kbd className={hotkeyStyle}>Esc</kbd>
            <span className={hintLabelStyle}>to exit</span>
          </div>
        ) : (
          <Button aria-label="Close" className={closeButtonStyle} onClick={onClose}>
            <CrossIcon />
          </Button>
        )}
      </div>

      <Command.List className={uncapped ? uncappedListStyle : listStyle}>
        <Command.Empty className={emptyStyle}>No results</Command.Empty>

        {shown.length > 0 && (
          <Command.Group className={groupStyle}>
            <div className={groupHeadingStyle}>{needle ? 'Notes' : 'Recent'}</div>
            {shown.map((note) => (
              <Command.Item
                key={note.id}
                value={`note:${note.id}`}
                className={itemStyle}
                onSelect={() => {
                  onClose()
                  onOpenNote(note)
                }}
              >
                <DraftIcon className={iconStyle} aria-hidden />
                <span className={itemTitleStyle}>{noteDisplayTitle(note)}</span>
                <span className={itemTimeStyle}>{formatRelativeTime(note.updatedAt)}</span>
              </Command.Item>
            ))}
          </Command.Group>
        )}

        {groups.map(([heading, members]) => (
          <Command.Group key={heading} className={groupStyle}>
            <div className={groupHeadingStyle}>{heading}</div>
            {members.map((action) => {
              const Glyph = action.icon
              return (
                <Command.Item
                  key={action.id}
                  value={`action:${action.id}`}
                  className={itemStyle}
                  // Closed first: an action may open another dialog, and a
                  // menu still standing over it reads as a press that did
                  // nothing.
                  onSelect={() => {
                    onClose()
                    action.run()
                  }}
                >
                  <Glyph className={iconStyle} aria-hidden />
                  {action.label}
                  {action.shortcut && hasCursor && (
                    <kbd aria-hidden className={itemHotkeyStyle}>
                      {shortcutLabel(action.shortcut)}
                    </kbd>
                  )}
                </Command.Item>
              )
            })}
          </Command.Group>
        ))}
      </Command.List>
    </Command>
  )
}

/** The actions under their headings, each group where its first member stood. */
function groupActions(actions: CommandMenuAction[]): [string, CommandMenuAction[]][] {
  const groups = new Map<string, CommandMenuAction[]>()
  for (const action of actions) {
    const heading = action.group ?? 'Actions'
    groups.set(heading, [...(groups.get(heading) ?? []), action])
  }
  return [...groups]
}
