import React from 'react';
import { Maximize2, Sliders } from 'lucide-react';

const PRESETS = {
  hero: [
    { label: 'Compact (400px)', desktopHeight: 400, mobileHeight: 300, targetWidth: 1920, targetHeight: 650, containerMode: 'full', maxWidth: 1320, borderRadius: 0 },
    { label: 'Standard (520px)', desktopHeight: 520, mobileHeight: 360, targetWidth: 1920, targetHeight: 800, containerMode: 'full', maxWidth: 1320, borderRadius: 0 },
    { label: 'Grand (640px)', desktopHeight: 640, mobileHeight: 440, targetWidth: 1920, targetHeight: 960, containerMode: 'full', maxWidth: 1320, borderRadius: 0 },
    { label: 'Boxed Poster (480px)', desktopHeight: 480, mobileHeight: 340, targetWidth: 1600, targetHeight: 720, containerMode: 'boxed', maxWidth: 1240, borderRadius: 20 },
  ],
  poster: [
    { label: 'Compact (4:3)', posterMaxWidth: 960, mediaHeight: 260, aspectRatio: '4 / 3', targetWidth: 1200, targetHeight: 900, borderRadius: 16 },
    { label: 'Square (1:1)', posterMaxWidth: 1080, mediaHeight: 320, aspectRatio: '1 / 1', targetWidth: 1000, targetHeight: 1000, borderRadius: 18 },
    { label: 'Tall Portrait (3:4)', posterMaxWidth: 980, mediaHeight: 400, aspectRatio: '3 / 4', targetWidth: 900, targetHeight: 1200, borderRadius: 18 },
    { label: 'Wide Cinema (16:9)', posterMaxWidth: 1220, mediaHeight: 340, aspectRatio: '16 / 9', targetWidth: 1600, targetHeight: 900, borderRadius: 20 },
  ],
  strip: [
    { label: 'Slim Ribbon (220px)', stripHeight: 220, targetWidth: 1920, targetHeight: 360, containerMode: 'contained', maxWidth: 1320, borderRadius: 14 },
    { label: 'Standard Strip (320px)', stripHeight: 320, targetWidth: 1920, targetHeight: 450, containerMode: 'contained', maxWidth: 1320, borderRadius: 18 },
    { label: 'Bold Banner (420px)', stripHeight: 420, targetWidth: 1920, targetHeight: 620, containerMode: 'contained', maxWidth: 1320, borderRadius: 20 },
    { label: 'Full Bleed (340px)', stripHeight: 340, targetWidth: 1920, targetHeight: 500, containerMode: 'full', maxWidth: 1600, borderRadius: 0 },
  ],
};

function NumberControl({ label, value, min, max, step = 10, unit = 'px', onChange }) {
  return (
    <div>
      <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
        {label} ({unit})
      </label>
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => {
          const parsed = Number(e.target.value);
          if (!Number.isNaN(parsed)) onChange(parsed);
        }}
        style={{
          width: '100%',
          padding: '7px 10px',
          borderRadius: '6px',
          border: '1px solid #D6D3D1',
          backgroundColor: '#FFF',
          fontSize: '0.82rem',
          fontWeight: 600,
        }}
      />
    </div>
  );
}

export default function BannerSizeControls({ variant = 'hero', value = {}, onChange, onBatchChange }) {
  const presets = PRESETS[variant] || PRESETS.hero;

  const applyPreset = (preset) => {
    const { label, ...fields } = preset;
    if (typeof onBatchChange === 'function') {
      onBatchChange(fields);
    } else {
      Object.entries(fields).forEach(([k, v]) => onChange(k, v));
    }
  };

  return (
    <div
      style={{
        backgroundColor: '#FAF7F2',
        border: '1px solid #E8DAC5',
        borderRadius: '10px',
        padding: '14px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', fontWeight: 700, color: '#9B3828' }}>
          <Maximize2 size={14} color="#C8822A" />
          Customize Banner &amp; Poster Dimensions
        </span>
        <span style={{ fontSize: '0.72rem', color: '#78716C', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
          <Sliders size={12} /> Live responsive scaling
        </span>
      </div>

      {/* Quick Presets */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '12px' }}>
        {presets.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => applyPreset(p)}
            style={{
              padding: '4px 10px',
              borderRadius: '999px',
              border: '1px solid #DFD2BE',
              backgroundColor: '#FFF',
              color: '#44403C',
              fontSize: '0.73rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Variant-Specific Dimensions Grid */}
      {variant === 'hero' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))', gap: '10px' }}>
          <NumberControl
            label="Desktop Height"
            value={value.desktopHeight ?? 520}
            min={240}
            max={900}
            onChange={(v) => onChange('desktopHeight', v)}
          />
          <NumberControl
            label="Mobile Height"
            value={value.mobileHeight ?? 360}
            min={200}
            max={650}
            onChange={(v) => onChange('mobileHeight', v)}
          />
          <div>
            <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
              Layout Width Mode
            </label>
            <select
              value={value.containerMode || 'full'}
              onChange={(e) => onChange('containerMode', e.target.value)}
              style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #D6D3D1', backgroundColor: '#FFF', fontSize: '0.82rem' }}
            >
              <option value="full">Full Bleed Width</option>
              <option value="boxed">Boxed Container</option>
            </select>
          </div>
          {value.containerMode === 'boxed' && (
            <NumberControl
              label="Box Max Width"
              value={value.maxWidth ?? 1240}
              min={800}
              max={1600}
              onChange={(v) => onChange('maxWidth', v)}
            />
          )}
          <NumberControl
            label="Corner Radius"
            value={value.borderRadius ?? 0}
            min={0}
            max={40}
            step={2}
            onChange={(v) => onChange('borderRadius', v)}
          />
        </div>
      )}

      {variant === 'poster' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))', gap: '10px' }}>
          <NumberControl
            label="Poster Card Width"
            value={value.posterMaxWidth ?? 1080}
            min={640}
            max={1400}
            onChange={(v) => onChange('posterMaxWidth', v)}
          />
          <NumberControl
            label="Media Min Height"
            value={value.mediaHeight ?? 280}
            min={200}
            max={650}
            onChange={(v) => onChange('mediaHeight', v)}
          />
          <div>
            <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
              Poster Aspect Ratio
            </label>
            <select
              value={value.aspectRatio || 'auto'}
              onChange={(e) => onChange('aspectRatio', e.target.value)}
              style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #D6D3D1', backgroundColor: '#FFF', fontSize: '0.82rem' }}
            >
              <option value="auto">Auto (Balanced Split)</option>
              <option value="1 / 1">1:1 Square</option>
              <option value="4 / 3">4:3 Landscape</option>
              <option value="16 / 9">16:9 Widescreen</option>
              <option value="3 / 4">3:4 Portrait Poster</option>
            </select>
          </div>
          <NumberControl
            label="Corner Radius"
            value={value.borderRadius ?? 18}
            min={0}
            max={40}
            step={2}
            onChange={(v) => onChange('borderRadius', v)}
          />
        </div>
      )}

      {variant === 'strip' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))', gap: '10px' }}>
          <NumberControl
            label="Strip Height"
            value={value.stripHeight ?? 320}
            min={160}
            max={620}
            onChange={(v) => onChange('stripHeight', v)}
          />
          <div>
            <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
              Strip Width Mode
            </label>
            <select
              value={value.containerMode || 'contained'}
              onChange={(e) => onChange('containerMode', e.target.value)}
              style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #D6D3D1', backgroundColor: '#FFF', fontSize: '0.82rem' }}
            >
              <option value="contained">Contained Width</option>
              <option value="full">Full Screen Bleed</option>
            </select>
          </div>
          {value.containerMode !== 'full' && (
            <NumberControl
              label="Max Width"
              value={value.maxWidth ?? 1320}
              min={720}
              max={1600}
              onChange={(v) => onChange('maxWidth', v)}
            />
          )}
          <NumberControl
            label="Corner Radius"
            value={value.borderRadius ?? 18}
            min={0}
            max={40}
            step={2}
            onChange={(v) => onChange('borderRadius', v)}
          />
        </div>
      )}

      {/* Common Image Fit, Focal Alignment & Target Upload Resolution */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))', gap: '10px', marginTop: '10px', paddingTop: '10px', borderTop: '1px dashed #DFD2BE' }}>
        <div>
          <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
            Image Fit Mode
          </label>
          <select
            value={value.objectFit || 'cover'}
            onChange={(e) => onChange('objectFit', e.target.value)}
            style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #D6D3D1', backgroundColor: '#FFF', fontSize: '0.82rem' }}
          >
            <option value="cover">Cover (Fill Frame)</option>
            <option value="contain">Contain (No Cropping)</option>
          </select>
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: '#44403C', marginBottom: '4px' }}>
            Focal Point
          </label>
          <select
            value={value.objectPosition || 'center'}
            onChange={(e) => onChange('objectPosition', e.target.value)}
            style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #D6D3D1', backgroundColor: '#FFF', fontSize: '0.82rem' }}
          >
            <option value="center">Center</option>
            <option value="top">Top</option>
            <option value="bottom">Bottom</option>
            <option value="left">Left</option>
            <option value="right">Right</option>
          </select>
        </div>

        <NumberControl
          label="Upload Target W"
          value={value.targetWidth ?? (variant === 'poster' ? 1000 : 1920)}
          min={300}
          max={3840}
          step={20}
          onChange={(v) => onChange('targetWidth', v)}
        />
        <NumberControl
          label="Upload Target H"
          value={value.targetHeight ?? (variant === 'poster' ? 1000 : variant === 'strip' ? 450 : 800)}
          min={200}
          max={2400}
          step={20}
          onChange={(v) => onChange('targetHeight', v)}
        />
      </div>
    </div>
  );
}
