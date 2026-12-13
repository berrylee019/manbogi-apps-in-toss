import { useEffect, useState } from "react";
import { Sheet } from "./Sheet";
import { formatNumber, parseDigits } from "../lib/format";

interface NumberSheetProps {
  open: boolean;
  title: string;
  description?: string;
  /** 입력 단위 (보, cm, kg) */
  unit: string;
  min: number;
  max: number;
  value: number;
  /** 빠른 선택 값 */
  presets?: number[];
  /** 저장 전에 보여 주는 안내 (범위를 벗어나면 경고를 보여 줘요) */
  hint?: (value: number) => string;
  onClose: () => void;
  onSave: (value: number) => void;
  saveLabel: (value: number) => string;
}

/** 숫자 하나를 고르는 바텀시트 — 목표 걸음수·보폭·체중에 함께 써요 */
export function NumberSheet({
  open,
  title,
  description,
  unit,
  min,
  max,
  value,
  presets,
  hint,
  onClose,
  onSave,
  saveLabel,
}: NumberSheetProps) {
  const [text, setText] = useState("");

  useEffect(() => {
    if (open) setText(String(value));
  }, [open, value]);

  const parsed = parseDigits(text, 999_999);
  const outOfRange = parsed < min || parsed > max;
  const valid = parsed >= min && parsed <= max;

  return (
    <Sheet
      open={open}
      title={title}
      description={description}
      onClose={onClose}
      footer={
        <button
          type="button"
          className="btn btn-primary btn-block"
          disabled={!valid}
          onClick={() => onSave(parsed)}
        >
          {valid ? saveLabel(parsed) : `${formatNumber(min)} ~ ${formatNumber(max)}${unit} 사이로 입력해 주세요`}
        </button>
      }
    >
      <label className="field-group">
        <span className="amount-input">
          <input
            inputMode="numeric"
            autoComplete="off"
            value={text}
            aria-label={title}
            onChange={(event) => setText(event.target.value)}
          />
          <span className="amount-unit">{unit}</span>
        </span>
        {hint && (
          <span className={`field-hint ${outOfRange ? "is-warn" : ""}`}>
            {outOfRange ? `${formatNumber(min)} ~ ${formatNumber(max)}${unit} 사이로 정해 주세요` : hint(parsed)}
          </span>
        )}
      </label>

      {presets && presets.length > 0 && (
        <div className="field-group">
          <span className="field-label">빠른 선택</span>
          <div className="chip-row">
            {presets.map((preset) => (
              <button
                key={preset}
                type="button"
                className={`chip ${parsed === preset ? "is-selected" : ""}`}
                onClick={() => setText(String(preset))}
              >
                {formatNumber(preset)}
                {unit}
              </button>
            ))}
          </div>
        </div>
      )}
    </Sheet>
  );
}
