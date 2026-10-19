interface Props {
  open: boolean;
  title: string;
  body?: string;
  confirmText?: string;
  cancelText?: string;
  variant?: 'danger' | 'primary';
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  open,
  title,
  body,
  confirmText = 'Подтвердить',
  cancelText = 'Отмена',
  variant = 'danger',
  busy = false,
  onConfirm,
  onCancel,
}: Props) {
  if (!open) return null;

  return (
    <div className="modal d-block" tabIndex={-1} style={{ background: 'rgba(0,0,0,.5)' }}>
      <div className="modal-dialog">
        <div className="modal-content">
          <div className="modal-header">
            <h5 className="modal-title">{title}</h5>
            <button type="button" className="btn-close" onClick={onCancel} />
          </div>
          {body && <div className="modal-body">{body}</div>}
          <div className="modal-footer">
            <button className="btn btn-secondary" onClick={onCancel} disabled={busy}>
              {cancelText}
            </button>
            <button
              className={`btn btn-${variant}`}
              onClick={onConfirm}
              disabled={busy}
            >
              {busy ? '…' : confirmText}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}