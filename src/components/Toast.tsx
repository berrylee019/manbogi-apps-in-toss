interface ToastProps {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  onClose: () => void;
}

/** 화면 아래에 잠깐 뜨는 알림. '되돌리기' 같은 한 번의 동작을 붙일 수 있어요. */
export function Toast({ message, actionLabel, onAction, onClose }: ToastProps) {
  return (
    <div className="toast" role="status" aria-live="polite">
      <span className="toast-message">{message}</span>
      {actionLabel && onAction && (
        <button
          className="toast-action"
          onClick={() => {
            onAction();
            onClose();
          }}
        >
          {actionLabel}
        </button>
      )}
      <button className="toast-close" onClick={onClose} aria-label="알림 닫기">
        ✕
      </button>
    </div>
  );
}
