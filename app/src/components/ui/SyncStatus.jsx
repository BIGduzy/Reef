/**
 * Dot and label that show whether a diagram is synced with disk
 *
 * @param {Object} props
 * @param {boolean} props.isSyncedWithDisk Whether the diagram matches its file on disk
 * @returns {JSX.Element}
 */
export function SyncStatus({ isSyncedWithDisk }) {
  return (
    <>
      <span
        className={
          isSyncedWithDisk
            ? "statusbar-dot statusbar-ok"
            : "statusbar-dot statusbar-warn"
        }
      ></span>
      <span>{isSyncedWithDisk ? "Synced with disk" : "Out of sync"}</span>
    </>
  );
}
