import { useEffect, useRef } from "react";

// 종료·나가기 확인 창. 광고 배너는 가리지 않는다(App.css의 .dialog-dim 참고).
// 바깥을 누르거나 '계속하기'를 누르면 닫힌다. 확인 버튼은 둘 중 하나일 뿐 강요하지 않는다.
function ConfirmDialog({
  title,
  body,
  cancelLabel,
  confirmLabel,
  onCancel,
  onConfirm,
}: {
  title: string;
  body: string;
  cancelLabel: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => cancelRef.current?.focus(), []);

  return (
    <div className="dialog-dim" onClick={onCancel} data-testid="confirm-dialog">
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialog-title"
        aria-describedby="dialog-body"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="dialog-title" id="dialog-title">
          {title}
        </h2>
        <p className="dialog-body" id="dialog-body">
          {body}
        </p>
        <button ref={cancelRef} type="button" className="btn btn-primary" onClick={onCancel}>
          {cancelLabel}
        </button>
        <button type="button" className="btn btn-secondary" onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </div>
  );
}

export default ConfirmDialog;
