// ---------------------------------------------------------------------------
// The command palette's recipe, shared by what is drawn in its shape: the
// command menu itself and Settings. A 40px top row, then captioned groups of
// 32px rows, each an icon, its words and a caption or key at the far end.
// Its words are the sidebar's: its grey, its size, its 40% hints.
// ---------------------------------------------------------------------------

export const paletteRootStyle = 'contents [--ink-body:var(--ink-sidebar)]'

// The `commandHeader` recipe: the palette's top row, with a divider under it.
// Its 12px inset lands the field on the line the row icons sit on (group 4px +
// row 8px).
export const paletteHeaderStyle =
  'flex items-center gap-2 h-10 px-3 border-b border-border-divider shrink-0 text-ink-body'
export const paletteIconStyle = 'shrink-0 size-5'

// The way out: named as the key that does it where there is a key, drawn as
// the button that does it where there is not. The icon button pads its glyph
// by 4px, so it is pulled out by that much to land on the row's own inset.
export const paletteHintStyle =
  'flex items-center gap-1 shrink-0 text-style-caption text-ink-body/40'
export const paletteHintLabelStyle = 'whitespace-nowrap'
export const paletteHotkeyStyle = 'shrink-0 whitespace-nowrap'
export const paletteCloseButtonStyle = '-mr-1'

// `commandList` + `commandGroup`: the scrolling column of groups, each inset
// 4px from the panel. cmdk moves the focus onto the list once the arrows are
// used, so it draws no ring of its own; the highlighted row says where it is.
// In a dialog the list stops at 384px; on the glass palette's window it runs
// as far as the window's bars let the palette stand (main/command-palette.ts).
export const paletteListStyle = 'flex flex-col gap-1 py-2 max-h-96 overflow-y-auto outline-none'
export const paletteListUncappedStyle =
  'flex flex-col gap-1 py-2 min-h-0 overflow-y-auto outline-none'
export const paletteGroupStyle = 'flex flex-col px-1'
export const paletteGroupHeadingStyle =
  'flex items-center h-6 px-2 text-style-caption text-ink-body/50'

// A sidebar row: 32px on an 8px inset, cornered as the sidebar's rows are,
// washed when highlighted — on the glass, the title ink at 6%.
export const paletteItemStyle =
  'flex items-center w-full gap-2 h-8 px-2 rounded-lg cursor-default text-style-body-sm text-ink-body data-[selected=true]:bg-bg-field-hover'
export const paletteItemTitleStyle = 'truncate'

// What a row says at its far end, in the caption at 50%: a note's age, a size.
export const paletteItemCaptionStyle =
  'ml-auto shrink-0 text-style-caption text-ink-body/50 whitespace-nowrap'
// A key is named as the sidebar names New note's: in the caption, at 40%.
export const paletteItemHotkeyStyle =
  'ml-auto shrink-0 text-style-caption text-ink-body/40 whitespace-nowrap'
