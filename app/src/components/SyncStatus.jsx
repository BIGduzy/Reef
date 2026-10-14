export function SyncStatus({ synced }) {
  return (
    <>
      <span className={synced ? 'statusbar-dot statusbar-ok' : 'statusbar-dot statusbar-warn'}></span>
      <span>{synced ? 'Synced with disk' : 'Out of sync'}</span>
    </>
  )
}
