import React from 'react';
import { OrbGallery } from "@designcodeio/threeui";
import "@designcodeio/threeui/style.css";

export function Scene({ background = false, className = "", style }) {
  return (
    <div className={`shader-frame ${background ? 'shader-frame-background' : ''} ${className}`} style={style}>
      <OrbGallery background={background} />
    </div>
  );
}

export default Scene;

