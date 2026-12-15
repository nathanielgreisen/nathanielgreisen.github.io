import type { Color } from '../palette';
import ColorPicker from './ColorPicker';

export default function Palette({ color, recentColors, onChange }: {
  color: Color; recentColors: Color[]; onChange: (color: Color) => void;
}) {
  return <>
    <h4 className="recent-colors-title">Recent colors</h4>
    <div role="group" aria-label="Recent colors" className="palette">
      {recentColors.map(value => <button type="button" key={value}
        aria-label={`Choose ${value}`} aria-pressed={value === color}
        onClick={() => onChange(value)} style={{ backgroundColor: value }} />)}
    </div>
    <ColorPicker color={color} onChange={onChange} />
  </>;
}
