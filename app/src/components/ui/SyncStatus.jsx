/**
 * Dot and label that show whether a diagram is synced with disk
 *
 * A diagram with changes to review isn't written until the review is closed, which the label says
 * instead.
 *
 * @param {Object} props
 * @param {boolean} props.isSyncedWithDisk Whether the diagram matches its file on disk
 * @param {boolean} [props.isUnderReview] Whether the diagram has changes to review
 * @returns {JSX.Element}
 */
export function SyncStatus({ isSyncedWithDisk, isUnderReview = false }) {
  if (isUnderReview) {
    return (
      <>
        <span className="statusbar-dot statusbar-review"></span>
        <span>Changes to review</span>
      </>
    );
  }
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
