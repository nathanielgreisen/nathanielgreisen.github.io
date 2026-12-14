import { PALETTE } from '../palette';
import type { Color } from '../palette';
import ColorPicker from './ColorPicker';

export default function Palette({ color, onChange }: {
  color: Color; onChange: (color: Color) => void;
}) {
  return <>
    <div role="group" aria-label="Preset colors" className="palette">
      {PALETTE.map(value => <button type="button" key={value}
        aria-label={`Choose ${value}`} aria-pressed={value === color}
        onClick={() => onChange(value)} style={{ backgroundColor: value }} />)}
    </div>
    <ColorPicker color={color} onChange={onChange} />
  </>;
}
