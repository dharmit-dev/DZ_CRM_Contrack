import React, { useEffect, useRef } from 'react';
import useCanvasCursor from '../../hooks/useCanvasCursor';

const CanvasCursor = () => {
  const canvasRef = useRef(null);
  const initCursor = useCanvasCursor();

  useEffect(() => {
    if (!canvasRef.current) return undefined;
    return initCursor(canvasRef.current);
  }, [initCursor]);

  return (
    <canvas
      ref={canvasRef}
      className="canvas-cursor pointer-events-none fixed inset-0"
      aria-hidden="true"
    />
  );
};

export default CanvasCursor;
