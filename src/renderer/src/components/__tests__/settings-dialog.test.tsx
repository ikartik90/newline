import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act } from 'react'
import {
  GEMMA_MODEL,
  type AssistantModelCopy,
  type AssistantModelStatus
} from '@shared/domain/assistant'
import { SettingsDialog } from '../settings-dialog'
import { HAS_CURSOR_QUERY } from '@/hooks/use-has-cursor'
import { actionStyles } from '@/components/ui/action'
import { onWindowGlass } from '@/test-support'

let copies: AssistantModelCopy[] = []
let status: AssistantModelStatus = { state: 'missing' }
let hasCursor = true
const statusListeners = new Set<(s: AssistantModelStatus) => void>()
const assistant = {
  models: vi.fn(async () => [...copies]),
  deleteModel: vi.fn(async (path: string) => {
    copies = copies.filter((c) => c.path !== path)
  }),
  status: vi.fn(async () => status),
  onStatus: vi.fn((listener: (s: AssistantModelStatus) => void) => {
    statusListeners.add(listener)
    return () => statusListeners.delete(listener)
  }),
  download: vi.fn(async () => {}),
  cancelDownload: vi.fn(async () => {})
}
const emitStatus = (next: AssistantModelStatus) =>
  act(() => statusListeners.forEach((listener) => listener(next)))
const originalMatchMedia = window.matchMedia

beforeEach(() => {
  copies = []
  status = { state: 'missing' }
  hasCursor = true
  statusListeners.clear()
  for (const fn of Object.values(assistant)) fn.mockClear()
  Object.defineProperty(window, 'api', {
    value: { ...window.api, assistant },
    configurable: true,
    writable: true
  })
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn((query: string) => ({
      matches: query === HAS_CURSOR_QUERY ? hasCursor : false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn()
    }))
  })
})

afterEach(() => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: originalMatchMedia
  })
})

// ---------------------------------------------------------------------------
// The application's settings — not a note's — in the command palette's
// shape: its header, then captioned groups of its rows, the theme one row
// holding its segmented control.
// ---------------------------------------------------------------------------

function renderDialog(theme: 'light' | 'dark' | 'system' = 'system') {
  const props = { open: true, onClose: vi.fn(), theme, onThemeChange: vi.fn() }
  render(<SettingsDialog {...props} />)
  return props
}

const dialog = () => screen.getByRole('dialog', { name: 'Settings' })
const option = (name: string | RegExp) => screen.getByRole('option', { name })

describe('SettingsDialog', () => {
  it('is a dialog named Settings', () => {
    renderDialog()
    expect(dialog()).toBeTruthy()
  })

  // As wide as the palette and standing where it stands, so it opens where ⌘K's field does.
  it('stands where the command palette does, at its width', () => {
    renderDialog()
    expect(dialog().getAttribute('data-align')).toBe('palette')
    expect(dialog().getAttribute('data-size')).toBe('palette')
  })

  // Where AppKit glasses the window, it stands on that glass, as the palette does.
  it('stands on the window glass', () => {
    const { restore } = onWindowGlass()
    renderDialog()
    expect(dialog().hasAttribute('data-on-glass')).toBe(true)
    restore()
  })

  it('is headed as the palette is: an icon, its title where the field is, and the way out', async () => {
    renderDialog()
    const header = screen.getByRole('heading', { name: 'Settings' }).parentElement!
    expect(header.querySelector('svg')).toBeTruthy()
    expect(header.className.split(/\s+/)).toEqual(
      expect.arrayContaining(['h-10', 'px-3', 'border-b', 'border-border-divider'])
    )
    expect((await within(header).findByText('Esc')).tagName).toBe('KBD')
    expect(header.textContent).toContain('to exit')
  })

  it('offers a close button in place of the key on a device without one', async () => {
    hasCursor = false
    const props = renderDialog()
    await userEvent.click(screen.getByRole('button', { name: 'Close settings' }))
    expect(props.onClose).toHaveBeenCalled()
  })

  it('closes on Escape', async () => {
    const props = renderDialog()
    await userEvent.keyboard('{Escape}')
    expect(props.onClose).toHaveBeenCalled()
  })

  describe('theme', () => {
    // One row, Theme, holding its three icons as the one segmented control.
    it('offers System, Light and Dark as one control on the Theme row, the one in force pressed', () => {
      renderDialog('dark')
      const toolbar = screen.getByRole('toolbar', { name: 'Theme' })
      const buttons = ['System', 'Light', 'Dark'].map((name) =>
        within(toolbar).getByRole('button', { name })
      )
      expect(buttons.map((button) => button.getAttribute('aria-pressed'))).toEqual([
        'false',
        'false',
        'true'
      ])
      expect(screen.queryByRole('option', { name: /^(System|Light|Dark)$/ })).toBeNull()
      // The row is headed by the theme in force's icon and its name, under Appearance.
      const row = toolbar.closest('div.h-8')!
      expect(row.textContent).toBe('Theme')
      expect(row.parentElement!.textContent).toMatch(/^Appearance/)
    })

    // The buttons every other glyph on the glass is — the rail's, the close button —
    // never the floating toolbar's, which inks and presses its glyphs otherwise.
    it('draws the theme as the icon buttons the glass holds elsewhere', () => {
      renderDialog('light')
      const toolbar = screen.getByRole('toolbar', { name: 'Theme' })
      for (const name of ['System', 'Light', 'Dark']) {
        const button = within(toolbar).getByRole('button', { name })
        expect(button.className).toBe(actionStyles({ variant: 'icon', emphasis: 'tertiary' }))
      }
    })

    // Settings stays to show what changed.
    it('takes a theme that is pressed, and stays open', async () => {
      const props = renderDialog('system')
      await userEvent.click(screen.getByRole('button', { name: 'Light' }))
      expect(props.onThemeChange).toHaveBeenCalledWith('light')
      expect(props.onClose).not.toHaveBeenCalled()
    })

    it('opens with the keys on the theme in force, and takes the next one tabbed to', async () => {
      const props = renderDialog('light')
      await screen.findByRole('listbox', { name: 'Models' })
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Light' }))
      await userEvent.tab()
      await userEvent.keyboard('{Enter}')
      expect(props.onThemeChange).toHaveBeenCalledWith('dark')
    })
  })

  describe('models', () => {
    const ours: AssistantModelCopy = {
      path: '/hf/gemma.gguf',
      source: 'huggingface',
      sizeBytes: 5.15e9,
      deletable: true
    }
    const ollama: AssistantModelCopy = {
      path: '/ollama/blob',
      source: 'ollama',
      sizeBytes: 9.6e9,
      deletable: false
    }

    // A control, never a line about one: with no copy on this computer, the row downloads it.
    it('offers the model to download when none is on this computer', async () => {
      renderDialog()
      const row = await screen.findByRole('option', { name: /^Download Gemma 4 E4B/ })
      expect(row.textContent).toContain(`${(GEMMA_MODEL.size / 1e9).toFixed(1)} GB`)
      expect(screen.getByRole('listbox', { name: 'Models' }).contains(row)).toBe(true)
      expect(dialog().textContent).not.toMatch(/None yet|when you send/)

      await userEvent.click(row)
      expect(assistant.download).toHaveBeenCalledTimes(1)
    })

    // Picked as a palette row is: the keys in the rows highlight the first, Enter takes it.
    it('takes the highlighted row on Enter', async () => {
      renderDialog('dark')
      const list = await screen.findByRole('listbox', { name: 'Models' })
      const row = option(/^Download Gemma 4 E4B/)
      expect(row.getAttribute('aria-selected')).toBe('false')
      await userEvent.tab()
      expect(document.activeElement).toBe(list)
      expect(row.getAttribute('aria-selected')).toBe('true')
      expect(list.getAttribute('aria-activedescendant')).toBe(row.id)
      await userEvent.keyboard('{Enter}')
      expect(assistant.download).toHaveBeenCalledTimes(1)
    })

    it('washes the row the pointer is on, and lets it go as the pointer leaves', async () => {
      renderDialog()
      const row = await screen.findByRole('option', { name: /^Download Gemma 4 E4B/ })
      await userEvent.hover(row)
      expect(row.getAttribute('data-selected')).toBe('true')
      await userEvent.unhover(screen.getByRole('listbox', { name: 'Models' }))
      expect(row.getAttribute('data-selected')).toBe('false')
    })

    it('shows the download coming in, and cancels it', async () => {
      status = { state: 'downloading', receivedBytes: 2.2e9, totalBytes: GEMMA_MODEL.size }
      renderDialog()
      const row = await screen.findByRole('option', { name: /^Cancel download/ })
      expect(row.textContent).toContain('2.2 of 5.2 GB')
      expect(
        screen.getByRole('progressbar', { name: 'Model download' }).getAttribute('aria-valuenow')
      ).toBe(String(Math.floor((2.2e9 / GEMMA_MODEL.size) * 100)))
      expect(screen.queryByRole('option', { name: /^Download/ })).toBeNull()

      await userEvent.click(row)
      expect(assistant.cancelDownload).toHaveBeenCalledTimes(1)

      emitStatus({ state: 'missing' })
      await screen.findByRole('option', { name: /^Download Gemma 4 E4B/ })
      expect(screen.queryByRole('progressbar')).toBeNull()
    })

    it('says why the download failed, and offers it again', async () => {
      status = { state: 'error', message: 'Not enough disk space.' }
      renderDialog()
      expect((await screen.findByRole('alert')).textContent).toBe('Not enough disk space.')
      expect(option(/^Download Gemma 4 E4B/)).toBeTruthy()
    })

    it('lists each copy on this computer with its size and where it is', async () => {
      copies = [ours, ollama]
      status = { state: 'ready', path: ours.path, source: 'huggingface' }
      renderDialog()
      const deletable = await screen.findByRole('option', { name: /^Delete Gemma 4 E4B/ })
      expect(deletable.textContent).toContain('5.2 GB · Hugging Face cache')
      // Ollama's copy is listed, but only Ollama may remove it.
      const kept = screen.getByRole('option', { name: /^Gemma 4 E4B/ })
      expect(kept.getAttribute('aria-disabled')).toBe('true')
      expect(kept.textContent).toContain('9.6 GB · Ollama · Remove it with Ollama')
      expect(screen.queryByRole('option', { name: /^Download/ })).toBeNull()
    })

    it('deletes a copy once confirmed, then offers the download again', async () => {
      copies = [ours]
      status = { state: 'ready', path: ours.path, source: 'huggingface' }
      const props = renderDialog()
      await userEvent.click(await screen.findByRole('option', { name: /^Delete Gemma 4 E4B/ }))
      const confirm = await screen.findByRole('dialog', { name: 'Delete Model' })
      expect(assistant.deleteModel).not.toHaveBeenCalled()
      await userEvent.click(within(confirm).getByRole('option', { name: /Delete/ }))

      expect(assistant.deleteModel).toHaveBeenCalledWith('/hf/gemma.gguf')
      // Settings stays open behind the question, to show what is left.
      expect(props.onClose).not.toHaveBeenCalled()
      emitStatus({ state: 'missing' })
      await screen.findByRole('option', { name: /^Download Gemma 4 E4B/ })
    })

    it('says why a copy could not be deleted', async () => {
      copies = [ours]
      status = { state: 'ready', path: ours.path, source: 'huggingface' }
      assistant.deleteModel.mockRejectedValueOnce(new Error('Wait for Gemma to finish answering.'))
      renderDialog()
      await userEvent.click(await screen.findByRole('option', { name: /^Delete Gemma 4 E4B/ }))
      const confirm = await screen.findByRole('dialog', { name: 'Delete Model' })
      await userEvent.click(within(confirm).getByRole('option', { name: /Delete/ }))
      expect((await screen.findByRole('alert')).textContent).toBe(
        'Wait for Gemma to finish answering.'
      )
    })
  })
})
