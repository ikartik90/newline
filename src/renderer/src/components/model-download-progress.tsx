// How far the model's download has come, as the Gemma rail and Settings both show it.
const track = 'h-1 rounded-full bg-bg-field-default overflow-hidden'

export function ModelDownloadProgress({
  receivedBytes,
  totalBytes
}: {
  receivedBytes: number
  totalBytes: number
}) {
  const percent = Math.floor((receivedBytes / totalBytes) * 100)
  return (
    <div
      role="progressbar"
      aria-label="Model download"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className={track}
    >
      <div
        className="h-full bg-border-progress transition-[width]"
        style={{ width: `${percent}%` }}
      />
    </div>
  )
}
