import { useState } from 'react';
import type { FormEvent, KeyboardEvent, PointerEvent } from 'react';
import { parseColor } from '../palette';
import type { Color } from '../palette';

interface Hsv {
  hue: number;
  saturation: number;
  brightness: number;
}

function toHsv(color: Color): Hsv {
  const red = parseInt(color.slice(1, 3), 16) / 255;
  const green = parseInt(color.slice(3, 5), 16) / 255;
  const blue = parseInt(color.slice(5, 7), 16) / 255;
  const brightness = Math.max(red, green, blue);
  const chroma = brightness - Math.min(red, green, blue);
  if (chroma === 0) return { hue: 0, saturation: 0, brightness };

  const sector = brightness === red ? (green - blue) / chroma :
    brightness === green ? (blue - red) / chroma + 2 : (red - green) / chroma + 4;
  return { hue: (sector * 60 + 360) % 360, saturation: chroma / brightness, brightness };
}

function toColor({ hue, saturation, brightness }: Hsv): Color {
  const chroma = brightness * saturation;
  const sector = hue / 60;
  const secondary = chroma * (1 - Math.abs(sector % 2 - 1));
  const channels = [
    [chroma, secondary, 0], [secondary, chroma, 0], [0, chroma, secondary],
    [0, secondary, chroma], [secondary, 0, chroma], [chroma, 0, secondary],
  ][Math.floor(sector) % 6];
  const offset = brightness - chroma;
  const hex = channels.map(channel => Math.round((channel + offset) * 255).toString(16).padStart(2, '0'));
  return `#${hex.join('').toUpperCase()}`;
}

const clamp = (value: number) => Math.max(0, Math.min(1, value));

export default function ColorPicker({ color, onChange }: {
  color: Color; onChange: (color: Color) => void;
}) {
  const [selection, setSelection] = useState<{ color: Color; hsv: Hsv } | null>(null);
  const [hexDraft, setHexDraft] = useState<{ color: Color; text: string } | null>(null);
  const hsv = selection?.color === color ? selection.hsv : toHsv(color);
  if (hexDraft && hexDraft.color !== color) setHexDraft(null);
  const hex = hexDraft?.text ?? color;

  function selectHsv(next: Hsv) {
    const value = toColor(next);
    setSelection({ color: value, hsv: next });
    setHexDraft(null);
    onChange(value);
  }

  function selectAtPointer(event: PointerEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    selectHsv({ ...hsv,
      saturation: clamp((event.clientX - bounds.left) / bounds.width),
      brightness: clamp(1 - (event.clientY - bounds.top) / bounds.height),
    });
  }

  function adjustWithKeys(event: KeyboardEvent<HTMLDivElement>) {
    let { saturation, brightness } = hsv;
    switch (event.key) {
      case 'ArrowLeft': saturation -= 0.01; break;
      case 'ArrowRight': saturation += 0.01; break;
      case 'ArrowDown': brightness -= 0.01; break;
      case 'ArrowUp': brightness += 0.01; break;
      case 'Home': saturation = 0; break;
      case 'End': saturation = 1; break;
      default: return;
    }
    event.preventDefault();
    selectHsv({ ...hsv, saturation: clamp(saturation), brightness: clamp(brightness) });
  }

  function submitHex(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = parseColor(hex.startsWith('#') ? hex : `#${hex}`);
    if (!value) return;
    setHexDraft(null);
    setSelection(null);
    onChange(value);
  }

  const saturation = Math.round(hsv.saturation * 100);
  const brightness = Math.round(hsv.brightness * 100);

  return <div className="custom-color" role="group" aria-label="Custom color">
    <div className="color-square" tabIndex={0} role="slider" aria-label="Saturation and brightness"
      aria-description="Left and right change saturation. Up and down change brightness."
      aria-valuemin={0} aria-valuemax={100} aria-valuenow={saturation}
      aria-valuetext={`${saturation}% saturation, ${brightness}% brightness`}
      style={{ backgroundColor: `hsl(${hsv.hue} 100% 50%)` }}
      onPointerDown={event => {
        if (event.button !== 0 || !event.isPrimary) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        selectAtPointer(event);
      }}
      onPointerMove={event => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) selectAtPointer(event);
      }}
      onKeyDown={adjustWithKeys}>
      <span aria-hidden="true" className="color-marker" style={{
        left: `${hsv.saturation * 100}%`, top: `${(1 - hsv.brightness) * 100}%`, backgroundColor: color,
      }} />
    </div>
    <div className="custom-color-controls">
      <label>Hue
        <input className="hue-slider" type="range" min={0} max={360} value={Math.round(hsv.hue)}
          onChange={event => selectHsv({ ...hsv, hue: event.target.valueAsNumber })} />
      </label>
      <form className="hex-color-form" onSubmit={submitHex}>
        <label>Hex color
          <input type="text" value={hex} required pattern="#?[0-9A-Fa-f]{6}"
            title="Enter six hexadecimal digits, with or without #." autoComplete="off" spellCheck={false}
            onChange={event => setHexDraft({ color, text: event.target.value })} />
        </label>
        <button type="submit">Set color</button>
      </form>
      <output className="selected-color">
        <span aria-hidden="true" style={{ backgroundColor: color }} />
        Selected: {color}
      </output>
    </div>
  </div>;
}
